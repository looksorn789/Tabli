import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { UserError } from '../errors.js'
import { codeEmail } from '../email.js'
import { sendEmail } from '../notify.js'
import * as store from '../store.js'

// Checks who someone is: emails, passwords and emailed codes.
// On AWS, Amazon Cognito does it and passwords never reach our database. On your computer there is a small
// stand-in that prints the codes in the terminal. Both have the same functions; signIn returns
//   { subject, email, emailVerified, firstName, lastName, business }

const onAws = () => Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
const WRONG = () => new UserError(401, 'Wrong email or password.', 'WRONG_LOGIN')
const UNVERIFIED = () => new UserError(403, 'Confirm your email address first.', 'UNVERIFIED')
const BAD_CODE = () => new UserError(400, 'That code is wrong or has expired. Check it, or ask for a new one.', 'BAD_CODE')

export const accountsOpen = () => Boolean(process.env.COGNITO_CLIENT_ID) || !onAws()
const provider = () => {
  if (!accountsOpen()) throw new UserError(503, 'Customer accounts aren’t open yet.')
  return process.env.COGNITO_CLIENT_ID ? cognito : local
}

export const registered = (how) =>
  new UserError(409, `That email has already been registered${how ? ` with ${how}` : ''}.`, 'REGISTERED')

// ---- On your computer ----

const scryptAsync = promisify(scrypt)
const hashPassword = (password, salt) => scryptAsync(password.normalize('NFKC'), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
const hashCode = (code) => createHash('sha256').update(code).digest('hex')
const userKey = (email) => `user#${email}`

function newCode(email, why) {
  const code = String(randomInt(1_000_000)).padStart(6, '0')
  sendEmail({ to: email, subject: `${code} is your Tabli code`, ...codeEmail(code, `Use this code to ${why}. It works for 15 minutes.`) }).catch(console.error)
  return { hash: hashCode(code), until: store.inSeconds(15 * 60), tries: 0 }
}

// Uses up a code. A wrong guess counts, and five wrong guesses end the code.
async function useCode(email, field, code, onCorrect) {
  let correct = false
  await store.change(userKey(email), (user) => {
    const saved = user?.[field]
    if (!saved || saved.until < Date.now() / 1000 || saved.tries >= 5) return undefined
    correct = timingSafeEqual(Buffer.from(saved.hash), Buffer.from(hashCode(code)))
    return correct ? { ...user, ...onCorrect, [field]: undefined } : { ...user, [field]: { ...saved, tries: saved.tries + 1 } }
  })
  if (!correct) throw BAD_CODE()
}

const local = {
  async find(email) {
    const user = await store.get(userKey(email))
    return user && { firstName: user.firstName, lastName: user.lastName, business: user.business ?? '' }
  },
  async signUp({ email, password, again, ...names }) {
    const salt = randomBytes(16).toString('hex')
    const hash = (await hashPassword(password, salt)).toString('hex')
    await store.change(userKey(email), (user) => {
      if (user?.verified || (user && !again)) throw registered()
      // Only the newest code works.
      return { subject: `local:${randomBytes(12).toString('hex')}`, email, ...names, salt, hash, verified: false, signUpCode: newCode(email, 'confirm your email') }
    })
  },
  verify: (email, code) => useCode(email, 'signUpCode', code, { verified: true }),
  async resend(email) {
    await store.change(userKey(email), (user) =>
      user && !user.verified ? { ...user, signUpCode: newCode(email, 'confirm your email') } : undefined,
    )
  },
  async signIn(email, password) {
    const user = await store.get(userKey(email))
    // Does the same slow work when there's no such user, so timing doesn't reveal who has an account.
    const hash = await hashPassword(password, user?.salt ?? 'nobody')
    if (!user || !timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) throw WRONG()
    if (!user.verified) throw UNVERIFIED()
    const { subject, firstName, lastName, business } = user
    return { subject, email, emailVerified: true, firstName, lastName, business }
  },
  async forgot(email) {
    await store.change(userKey(email), (user) =>
      user ? { ...user, resetCode: newCode(email, 'choose a new password') } : undefined,
    )
  },
  async reset(email, code, password) {
    const salt = randomBytes(16).toString('hex')
    const hash = (await hashPassword(password, salt)).toString('hex')
    await useCode(email, 'resetCode', code, { salt, hash, verified: true, signUpCode: undefined }) // the code proves the address too
  },
  async remove({ email }) {
    if (email) await store.remove(userKey(email))
  },
}

// ---- On AWS ----

let client
async function send(name, input) {
  const lib = await import('@aws-sdk/client-cognito-identity-provider')
  client ??= new lib.CognitoIdentityProviderClient({})
  try {
    return await client.send(new lib[`${name}Command`](input))
  } catch (err) {
    if (['LimitExceededException', 'TooManyRequestsException', 'TooManyFailedAttemptsException'].includes(err.name)) {
      throw new UserError(429, 'Too many tries. Wait a few minutes, then try again.')
    }
    if (err.name === 'InvalidPasswordException') throw new UserError(400, 'Choose a stronger password.')
    if (['CodeMismatchException', 'ExpiredCodeException'].includes(err.name)) throw BAD_CODE()
    throw err
  }
}
const pool = () => process.env.COGNITO_POOL_ID
const app = (email) => ({
  ClientId: process.env.COGNITO_CLIENT_ID,
  SecretHash: createHmac('sha256', process.env.COGNITO_CLIENT_SECRET).update(email + process.env.COGNITO_CLIENT_ID).digest('base64'),
})
// Runs a Cognito call whose "no such user" kind of failures must not be shown.
async function quietly(promise) {
  try {
    await promise
  } catch (err) {
    if (!['UserNotFoundException', 'InvalidParameterException', 'NotAuthorizedException'].includes(err.name)) throw err
  }
}

async function getUser(email) {
  try {
    return await send('AdminGetUser', { UserPoolId: pool(), Username: email })
  } catch (err) {
    if (err.name !== 'UserNotFoundException') throw err
  }
}

const cognito = {
  async find(email) {
    const user = await getUser(email)
    const value = (name) => user.UserAttributes?.find((a) => a.Name === name)?.Value ?? ''
    return user && { firstName: value('given_name'), lastName: value('family_name'), business: value('custom:business') }
  },
  async signUp({ email, password, again, firstName, lastName, business }) {
    const input = {
      ...app(email),
      Username: email,
      Password: password,
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'given_name', Value: firstName },
        { Name: 'family_name', Value: lastName },
        ...(business ? [{ Name: 'custom:business', Value: business }] : []),
      ],
    }
    try {
      await send('SignUp', input)
    } catch (err) {
      if (err.name !== 'UsernameExistsException') throw err
      const user = await send('AdminGetUser', { UserPoolId: pool(), Username: email })
      if (user.UserStatus !== 'UNCONFIRMED' || !again) throw registered()
      // Never confirmed, and they know its password: replace it with the details they just checked.
      await send('AdminDeleteUser', { UserPoolId: pool(), Username: email })
      await send('SignUp', input)
    }
  },
  async verify(email, code) {
    try {
      await send('ConfirmSignUp', { ...app(email), Username: email, ConfirmationCode: code })
    } catch (err) {
      throw ['UserNotFoundException', 'NotAuthorizedException'].includes(err.name) ? BAD_CODE() : err
    }
  },
  resend: (email) => quietly(send('ResendConfirmationCode', { ...app(email), Username: email })),
  async signIn(email, password) {
    const { ClientId, SecretHash } = app(email)
    let result
    try {
      result = await send('AdminInitiateAuth', {
        UserPoolId: pool(),
        ClientId,
        AuthFlow: 'ADMIN_USER_PASSWORD_AUTH',
        AuthParameters: { USERNAME: email, PASSWORD: password, SECRET_HASH: SecretHash },
      })
    } catch (err) {
      if (['NotAuthorizedException', 'UserNotFoundException'].includes(err.name)) throw WRONG()
      if (err.name === 'UserNotConfirmedException') throw UNVERIFIED()
      if (err.name === 'PasswordResetRequiredException') throw new UserError(403, 'Choose a new password with "Forgot password?".')
      throw err
    }
    if (!result.AuthenticationResult) throw new Error(`Unexpected Cognito challenge ${result.ChallengeName}`)
    const { decodeJwt } = await import('jose')
    return fromClaims(decodeJwt(result.AuthenticationResult.IdToken)) // straight from Cognito, so already trusted
  },
  // Someone who never confirmed their address gets a new sign-up code instead: Cognito won't reset their password.
  async forgot(email) {
    const unconfirmed = (await getUser(email))?.UserStatus === 'UNCONFIRMED'
    await quietly(send(unconfirmed ? 'ResendConfirmationCode' : 'ForgotPassword', { ...app(email), Username: email }))
  },
  async reset(email, code, password) {
    if ((await getUser(email))?.UserStatus === 'UNCONFIRMED') {
      await this.verify(email, code)
      await send('AdminSetUserPassword', { UserPoolId: pool(), Username: email, Password: password, Permanent: true })
      return
    }
    try {
      await send('ConfirmForgotPassword', { ...app(email), Username: email, ConfirmationCode: code, Password: password })
    } catch (err) {
      throw ['UserNotFoundException', 'NotAuthorizedException'].includes(err.name) ? BAD_CODE() : err
    }
  },
  async remove({ username }) {
    try {
      await send('AdminDeleteUser', { UserPoolId: pool(), Username: username })
    } catch (err) {
      if (err.name !== 'UserNotFoundException') throw err
    }
  },
}

// Turns a Cognito ID token's contents into the shape signIn returns (also used for Google and Facebook).
export const fromClaims = (c) => ({
  subject: `cognito:${c.sub}`,
  username: c['cognito:username'],
  email: c.email?.toLowerCase(),
  emailVerified: c.email_verified === true || c.email_verified === 'true',
  firstName: c.given_name ?? '',
  lastName: c.family_name ?? '',
  business: c['custom:business'] ?? '',
})

// Their name and business, or undefined if nobody signed up with this address.
export const find = async (email) => provider().find(email)
// `again` replaces an earlier sign-up that was never confirmed. Check its password first.
export const signUp = async (details) => provider().signUp(details)
export const verify = async (email, code) => provider().verify(email, code)
export const resend = async (email) => provider().resend(email)
export const signIn = async (email, password) => provider().signIn(email, password)
export const forgot = async (email) => provider().forgot(email)
export const reset = async (email, code, password) => provider().reset(email, code, password)
export const removeIdentity = async (identity) => provider().remove(identity)
