import { createHash, randomBytes } from 'node:crypto'
import { escape } from '../email.js'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { UserError } from '../errors.js'
import { fromClaims } from './identity.js'
import { readCookie, readToken, signToken } from './session.js'

// "Continue with Google / Facebook": OAuth 2.0 authorization code flow with PKCE, through Cognito, which talks to
// Google and Facebook for us. Buttons only show for the ones listed in OAUTH_PROVIDERS (set by template.yaml).

//
// On your computer there are no Google or Facebook keys, so the buttons lead to a practice page where you type who
// "Google" says you are. It can never run on AWS: practising() is false there.

const PROVIDERS = ['Google', 'Facebook']
const practising = () => !process.env.AWS_LAMBDA_FUNCTION_NAME && !process.env.COGNITO_CLIENT_ID
export const oauthProviders = () => {
  if (practising()) return ['Google'] // Facebook is left out until Meta has verified the business
  return process.env.COGNITO_DOMAIN ? (process.env.OAUTH_PROVIDERS || '').split(',').filter((p) => PROVIDERS.includes(p)) : []
}

const random = () => randomBytes(32).toString('base64url')
const redirectUri = () => `${process.env.SITE_URL || 'http://localhost:5173'}/api/auth/callback`
const issuer = () => {
  const pool = process.env.COGNITO_POOL_ID
  return process.env.COGNITO_ISSUER || `https://cognito-idp.${pool.split('_')[0]}.amazonaws.com/${pool}`
}
const trip = { httpOnly: true, secure: Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME), sameSite: 'lax', path: '/api/auth' }

// Sends the browser off to sign in. What we need to check on the way back travels in a signed cookie.
export async function startOauth(req, res) {
  const provider = oauthProviders().find((p) => p.toLowerCase() === req.params.provider)
  if (!provider) throw new UserError(404, 'That way of signing in isn’t available.')
  const [state, nonce, verifier] = [random(), random(), random()]
  res.cookie('tabli_oauth', await signToken({ state, nonce, verifier, provider }, 'oauth', 600), { ...trip, maxAge: 600_000 })
  if (practising()) return res.send(practicePage(provider, state))
  const url = new URL('/oauth2/authorize', process.env.COGNITO_DOMAIN)
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.COGNITO_CLIENT_ID,
    redirect_uri: redirectUri(),
    identity_provider: provider,
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  })
  res.redirect(url.href)
}

const practicePage = (provider, state) => `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Practice sign-in</title>
<body style="font:16px/1.5 system-ui;max-width:24rem;margin:12vh auto;padding:0 1rem">
<h1 style="font-size:1.4rem">Practice ${escape(provider)} sign-in</h1>
<p>Only on this computer. The live site sends people to the real ${escape(provider)} once its keys are set.</p>
<form action="/api/auth/callback" style="display:grid;gap:.8rem">
<input type="hidden" name="state" value="${escape(state)}"><input type="hidden" name="code" value="practice">
<label>First name<br><input name="first" required value="Test" style="font:inherit;width:100%;padding:.5rem;box-sizing:border-box"></label>
<label>Last name<br><input name="last" required value="Customer" style="font:inherit;width:100%;padding:.5rem;box-sizing:border-box"></label>
<label>Email<br><input name="email" type="email" required value="test@example.com" style="font:inherit;width:100%;padding:.5rem;box-sizing:border-box"></label>
<button style="font:inherit;padding:.6rem">Continue</button></form></body></html>`
function practicePerson(provider, { first, last, email }) {
  if (![first, last, email].every((v) => typeof v === 'string' && v.length <= 200) || !/^[^\s@]+@[^\s@]+$/.test(email)) throw new UserError(400, 'Fill in every box.')
  const address = email.toLowerCase()
  // Like the real ones: Google vouches for the address, Facebook doesn't.
  return { subject: `practice:${provider}:${address}`, email: address, emailVerified: provider === 'Google', firstName: first, lastName: last, business: '' }
}

let keys
// Checks everything about the way back, and returns who signed in (same shape as identity.js signIn).
export async function finishOauth(req, res) {
  const saved = await readToken(readCookie(req, 'tabli_oauth'), 'oauth')
  res.clearCookie('tabli_oauth', trip)
  if (!saved || typeof req.query.state !== 'string' || req.query.state !== saved.state) {
    throw new UserError(400, 'That sign-in expired. Please try again.')
  }
  if (typeof req.query.code !== 'string') throw new UserError(400, 'Sign-in was cancelled.')

  if (practising()) return { ...practicePerson(saved.provider, req.query), method: saved.provider }

  const id = process.env.COGNITO_CLIENT_ID
  const answer = await fetch(new URL('/oauth2/token', process.env.COGNITO_DOMAIN), {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: `Basic ${Buffer.from(`${id}:${process.env.COGNITO_CLIENT_SECRET}`).toString('base64')}`,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: id,
      code: req.query.code,
      redirect_uri: redirectUri(),
      code_verifier: saved.verifier,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!answer.ok) {
    console.error('OAuth token exchange failed', answer.status)
    throw new UserError(400, 'That sign-in didn’t work. Please try again.')
  }
  const { id_token: idToken } = await answer.json()
  keys ??= createRemoteJWKSet(new URL(`${issuer()}/.well-known/jwks.json`))
  let claims
  try {
    claims = (await jwtVerify(idToken, keys, { issuer: issuer(), audience: id, algorithms: ['RS256'] })).payload
  } catch (err) {
    console.error('OAuth ID token rejected', err.code)
  }
  if (!claims || claims.token_use !== 'id' || claims.nonce !== saved.nonce) {
    throw new UserError(400, 'That sign-in didn’t work. Please try again.')
  }
  return { ...fromClaims(claims), method: saved.provider }
}
