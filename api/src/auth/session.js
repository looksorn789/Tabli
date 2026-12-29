import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SignJWT, jwtVerify } from 'jose'
import { clientOf, getAccount } from '../accounts.js'
import { UserError } from '../errors.js'
import * as store from '../store.js'

// Staying logged in, with two cookies that page scripts can't read:
//   tabli_access   a signed JWT saying who this is, valid for 10 minutes and sent with every API request
//   tabli_refresh  a random one-time token, sent only to /api/auth, that is swapped for a new pair
// Only a hash of the refresh token is stored. If an old one is used again, it was probably copied, so that
// session ends for everyone holding it.

const ACCESS_SECONDS = 10 * 60
const SESSION_SECONDS = 30 * 24 * 60 * 60 // then log in again
const GRACE_MS = 30_000 // two tabs refreshing at the same moment is normal

const onAws = () => Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
const cookie = (path, seconds) => ({ httpOnly: true, secure: onAws(), sameSite: 'lax', path, maxAge: seconds * 1000 })
const hash = (s) => createHash('sha256').update(s).digest('hex')
const same = (a, b) => Boolean(a && b) && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export function readCookie(req, name) {
  for (const part of (req.get('cookie') || '').split(';')) {
    const at = part.indexOf('=')
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim()
  }
  return ''
}

// The key that signs our JWTs. On AWS, deploy.ps1 makes one and keeps it encrypted in SSM Parameter Store.
// On your computer, one is made the first time and kept in api/.data.
let signingKey
function getKey() {
  signingKey ??= loadKey().catch((err) => {
    signingKey = undefined
    throw err
  })
  return signingKey
}
async function loadKey() {
  if (process.env.SESSION_SECRET_PARAM) {
    const { SSMClient, GetParameterCommand } = await import('@aws-sdk/client-ssm')
    const res = await new SSMClient({}).send(new GetParameterCommand({ Name: process.env.SESSION_SECRET_PARAM, WithDecryption: true }))
    return Buffer.from(res.Parameter.Value)
  }
  if (onAws()) throw new Error('SESSION_SECRET_PARAM is not set')
  const file = process.env.SESSION_SECRET_FILE || fileURLToPath(new URL('../../.data/session-secret', import.meta.url))
  try {
    return Buffer.from(await readFile(file, 'utf8'))
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
    const secret = randomBytes(48).toString('base64url')
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, secret, { mode: 0o600 })
    await chmod(file, 0o600).catch(() => {})
    return Buffer.from(secret)
  }
}

// `audience` keeps one kind of token from being used as another.
export async function signToken(claims, audience, seconds) {
  return new SignJWT(claims).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuer('tabli').setAudience(audience)
    .setIssuedAt().setExpirationTime(`${seconds}s`).sign(await getKey())
}
export async function readToken(token, audience) {
  const key = await getKey()
  try {
    return (await jwtVerify(token, key, { algorithms: ['HS256'], issuer: 'tabli', audience })).payload
  } catch {
    return null
  }
}

async function setAccess(res, account, sid) {
  const token = await signToken({ sub: account.accountId, sid, ver: account.version }, 'portal', ACCESS_SECONDS)
  res.cookie('tabli_access', token, cookie('/api', ACCESS_SECONDS))
}

export async function startSession(res, account) {
  const sid = randomUUID()
  const secret = randomBytes(32).toString('base64url')
  await store.change(`session#${sid}`, () => ({
    accountId: account.accountId,
    version: account.version,
    hash: hash(secret),
    createdAt: new Date().toISOString(),
    expires: store.inSeconds(SESSION_SECONDS),
  }))
  await setAccess(res, account, sid)
  res.cookie('tabli_refresh', `${sid}.${secret}`, cookie('/api/auth', SESSION_SECONDS))
}

function clearCookies(res) {
  const { maxAge: _a, ...access } = cookie('/api', 0)
  const { maxAge: _r, ...refresh } = cookie('/api/auth', 0)
  res.clearCookie('tabli_access', access)
  res.clearCookie('tabli_refresh', refresh)
}

// Swaps the refresh token for a new one. Returns false (and logs them out) if it isn't valid.
export async function refreshSession(req, res) {
  const [sid, secret] = readCookie(req, 'tabli_refresh').split('.')
  const session = sid && secret ? await store.get(`session#${sid}`) : null
  const account = session && (await getAccount(session.accountId))
  let next = null
  let outcome = 'invalid'
  if (account && account.version === session.version) {
    const given = hash(secret)
    await store.change(`session#${sid}`, (s) => {
      next = null
      outcome = 'invalid'
      if (!s) return undefined
      if (same(s.hash, given)) {
        outcome = 'swapped'
        next = randomBytes(32).toString('base64url')
        return { ...s, hash: hash(next), previous: s.hash, swappedAt: Date.now() }
      }
      if (same(s.previous, given) && Date.now() - s.swappedAt < GRACE_MS) {
        outcome = 'recent' // another tab just swapped it, and this browser already has the new cookie
        return undefined
      }
      return null // an old token of this session: someone is using a copy, so end it
    })
  }
  if (outcome === 'invalid') {
    clearCookies(res)
    return false
  }
  await setAccess(res, account, sid)
  if (next) {
    const left = session.expires - Math.floor(Date.now() / 1000)
    res.cookie('tabli_refresh', `${sid}.${next}`, cookie('/api/auth', left))
  }
  return true
}

export async function endSession(req, res) {
  const [sid, secret] = readCookie(req, 'tabli_refresh').split('.')
  if (sid && secret) await store.change(`session#${sid}`, (s) => (same(s?.hash, hash(secret)) ? null : undefined))
  clearCookies(res)
}

// Other websites can make a browser send a form here with its cookies, but they can't add this header.
export function requireOurPage(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.get('x-tabli') === '1') return next()
  res.status(403).json({ error: 'Please use the Tabli website.' })
}

// Sets req.account and req.client (their record on the admin Clients page).
export async function requireCustomer(req, res, next) {
  res.set('Cache-Control', 'no-store')
  const claims = await readToken(readCookie(req, 'tabli_access'), 'portal')
  const account = claims && (await getAccount(claims.sub))
  // Checking the version means a password change locks out other browsers straight away.
  const client = account && account.version === claims.ver ? await clientOf(account) : null
  if (!client) throw new UserError(401, 'Please log in.', 'LOGGED_OUT')
  req.account = account
  req.client = client
  next()
}
