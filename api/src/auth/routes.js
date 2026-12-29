import express from 'express'
import { accountFor, signInWithOf, signOutEverywhere } from '../accounts.js'
import { UserError } from '../errors.js'
import { allow, forgive } from '../store.js'
import * as identity from './identity.js'
import { finishOauth, oauthProviders, startOauth } from './oauth.js'
import { endSession, refreshSession, requireOurPage, startSession } from './session.js'

// Everything under /api/auth: sign up, confirm email, log in, forgot password, Google and Facebook, log out.
export const auth = express.Router()
auth.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
auth.use(requireOurPage)

const text = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')
const MINUTE = 60

function readEmail(body) {
  const email = text(body?.email).toLowerCase()
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError(400, 'Please add a valid email address.')
  return email
}
// Their name, and their business if they have one.
export function readNames(body) {
  const names = { firstName: text(body?.firstName), lastName: text(body?.lastName), business: text(body?.business) }
  if (!names.firstName || names.firstName.length > 50) throw new UserError(400, 'Please add your first name.')
  if (!names.lastName || names.lastName.length > 50) throw new UserError(400, 'Please add your last name.')
  if (names.business.length > 120) throw new UserError(400, 'That business name is too long (120 characters).')
  return names
}
function readPassword(body) {
  const password = body?.password
  if (typeof password !== 'string' || password.length < 8) throw new UserError(400, 'Use at least 8 characters for your password.')
  if (password.length > 128) throw new UserError(400, 'That password is too long (128 characters).')
  return password
}
function readCode(body) {
  const code = text(body?.code).replace(/\s/g, '')
  if (!/^\d{6}$/.test(code)) throw new UserError(400, 'Enter the 6-digit code from the email.', 'BAD_CODE')
  return code
}
async function limit(name, times, minutes) {
  if (!(await allow(name, times, minutes * MINUTE))) {
    throw new UserError(429, `Too many tries. Wait ${minutes} minutes, then try again.`)
  }
}

async function logIn(res, email, password) {
  await limit(`login:${email}`, 10, 15)
  const person = await identity.signIn(email, password)
  await forgive(`login:${email}`)
  await startSession(res, await accountFor(person))
}

// Signing up and in stay shut on AWS until CUSTOMER_PORTAL is on.
export function requireOpen(req, res, next) {
  if (!identity.accountsOpen()) throw new UserError(503, 'Customer accounts aren’t open yet.')
  next()
}

auth.get('/options', (req, res) => res.json({ open: identity.accountsOpen(), providers: oauthProviders() }))

auth.use(requireOpen)

// An address that was used before needs its password. With the right one, a finished account is logged in, and an
// unfinished sign-up either gets its saved details back (to check them) or, with `again`, a new code.
auth.post('/signup', async (req, res) => {
  const email = readEmail(req.body)
  const password = readPassword(req.body)
  const names = readNames(req.body)
  const again = req.body.again === true
  await limit(`signup:${email}`, 10, 60)
  const ways = await signInWithOf(email)
  if (ways && !ways.includes('Email')) throw identity.registered(ways.join(' and '))
  const earlier = await identity.find(email)
  if (earlier) {
    try {
      await logIn(res, email, password)
      return res.json({ next: 'portal' })
    } catch (err) {
      if (err.code === 'WRONG_LOGIN') throw identity.registered()
      if (err.code !== 'UNVERIFIED') throw err
      if (!again) return res.json({ next: 'finish', details: { ...earlier, email } })
    }
  }
  await limit(`code:${email}`, 5, 60)
  await identity.signUp({ email, password, ...names, again })
  res.status(202).json({ next: 'verify' })
})

// The page sends the password again, so confirming the code also logs them in.
auth.post('/verify', async (req, res) => {
  const email = readEmail(req.body)
  const code = readCode(req.body)
  await limit(`verify:${email}`, 10, 15)
  await identity.verify(email, code)
  if (typeof req.body.password !== 'string') return res.json({ next: 'login' })
  await logIn(res, email, req.body.password)
  res.json({ next: 'portal' })
})

auth.post('/resend', async (req, res) => {
  const email = readEmail(req.body)
  await limit(`code:${email}`, 5, 60)
  await identity.resend(email)
  res.json({ ok: true })
})

auth.post('/login', async (req, res) => {
  const email = readEmail(req.body)
  if (typeof req.body.password !== 'string' || !req.body.password || req.body.password.length > 128) {
    throw new UserError(401, 'Wrong email or password.', 'WRONG_LOGIN')
  }
  await logIn(res, email, req.body.password)
  res.json({ next: 'portal' })
})

auth.post('/forgot', async (req, res) => {
  const email = readEmail(req.body)
  await limit(`code:${email}`, 5, 60)
  await identity.forgot(email)
  res.json({ next: 'reset' })
})

auth.post('/reset', async (req, res) => {
  const email = readEmail(req.body)
  const code = readCode(req.body)
  const password = readPassword(req.body)
  await limit(`verify:${email}`, 10, 15)
  await identity.reset(email, code, password)
  await signOutEverywhere(email)
  await forgive(`login:${email}`)
  await logIn(res, email, password)
  res.json({ next: 'portal' })
})

auth.post('/refresh', async (req, res) => {
  if (!(await refreshSession(req, res))) return res.status(401).json({ error: 'Please log in.', code: 'LOGGED_OUT' })
  res.json({ ok: true })
})

auth.post('/logout', async (req, res) => {
  await endSession(req, res)
  res.json({ ok: true })
})

// Google and Facebook. These are page visits rather than API calls, so problems go back to the login page.
auth.get('/oauth/:provider', startOauth)
auth.get('/callback', async (req, res) => {
  try {
    await startSession(res, await accountFor(await finishOauth(req, res)))
    res.redirect('/portal')
  } catch (err) {
    if (!err.userMessage) console.error(err)
    res.redirect(`/login?error=${encodeURIComponent(err.userMessage || 'Something went wrong. Please try again.')}`)
  }
})
