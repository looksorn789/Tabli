import { createHash, timingSafeEqual } from 'node:crypto'
import { allow, get } from './store.js'

let stored

// On your computer the password comes from ADMIN_PASSWORD in api/.env. On AWS, deploy.ps1 saves it
// encrypted in SSM Parameter Store and ADMIN_PASSWORD_PARAM names it.
async function adminPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD
  if (!process.env.ADMIN_PASSWORD_PARAM) return null
  if (!stored) {
    const { SSMClient, GetParameterCommand } = await import('@aws-sdk/client-ssm')
    try {
      const res = await new SSMClient({}).send(
        new GetParameterCommand({ Name: process.env.ADMIN_PASSWORD_PARAM, WithDecryption: true }),
      )
      stored = res.Parameter.Value
    } catch (err) {
      if (err.name === 'ParameterNotFound') return null
      throw err
    }
  }
  return stored
}

const digest = (s) => createHash('sha256').update(s).digest()

// After this many wrong passwords in 15 minutes, from anyone, nobody gets in until the 15 minutes are over.
// It's not counted per visitor, because a visitor's address can be faked.
const GUESSES = 30
// The count is kept with customer accounts, which don't exist on AWS while the portal is off.
const counting = () => Boolean(process.env.ACCOUNTS_TABLE) || !process.env.AWS_LAMBDA_FUNCTION_NAME

// The admin page sends the password in an X-Admin-Key header on every request.
export async function requireAdmin(req, res, next) {
  res.set('Cache-Control', 'no-store')
  const password = await adminPassword()
  if (!password) return res.status(503).json({ error: 'The admin password is not set up yet. See README.md.' })
  if (counting() && (await get('throttle#admin'))?.count >= GUESSES) {
    return res.status(429).json({ error: 'Too many wrong passwords. Wait 15 minutes, then try again.' })
  }
  // Comparing hashes in constant time gives away nothing about how close a guess was.
  if (!timingSafeEqual(digest(req.get('x-admin-key') || ''), digest(password))) {
    if (counting() && req.get('x-admin-key')) await allow('admin', GUESSES, 15 * 60)
    return res.status(401).json({ error: 'Wrong password.' })
  }
  next()
}
