import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { browser, startApi } from './helpers.js'

// A stand-in for Cognito: its sign-in pages (/oauth2, keys) and the calls the API makes to it.
const { publicKey, privateKey } = await generateKeyPair('RS256')
let person // who "Google" says is signing in
let asked
const calls = []
const token = (claims, issuer) =>
  new SignJWT({ token_use: 'id', ...claims }).setProtectedHeader({ alg: 'RS256', kid: 'k' }).setIssuer(issuer).setAudience('client').setIssuedAt().setExpirationTime('5m').sign(privateKey)
const cognito = createServer(async (req, res) => {
  let text = ''
  for await (const chunk of req) text += chunk
  const json = (body, status = 200) => res.writeHead(status, { 'content-type': 'application/x-amz-json-1.1' }).end(JSON.stringify(body))
  if (req.url.endsWith('jwks.json')) return json({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k', alg: 'RS256' }] })
  if (req.url === '/oauth2/token') {
    const form = new URLSearchParams(text)
    const ok = createHash('sha256').update(form.get('code_verifier')).digest('base64url') === asked.get('code_challenge')
    return ok ? json({ id_token: await token({ nonce: asked.get('nonce'), ...person }, url) }) : json({}, 400)
  }
  const name = req.headers['x-amz-target'].split('.')[1]
  const input = JSON.parse(text)
  calls.push([name, input])
  if (name === 'AdminInitiateAuth') {
    if (input.AuthParameters.USERNAME === 'used@example.com' && input.AuthParameters.PASSWORD === 'whatever1') return json({ __type: 'UserNotConfirmedException' }, 400)
    if (input.AuthParameters.PASSWORD !== 'right password') return json({ __type: 'NotAuthorizedException' }, 400)
    return json({ AuthenticationResult: { IdToken: await token({ sub: 's1', email: 'ana@example.com', email_verified: true, given_name: 'Ana', family_name: 'Diaz', 'custom:business': 'Taco Spot' }, url) } })
  }
  if (name === 'SignUp' && input.Username === 'used@example.com' && !calls.some(([n]) => n === 'AdminDeleteUser')) return json({ __type: 'UsernameExistsException' }, 400)
  if (name === 'AdminGetUser') {
    if (input.Username !== 'used@example.com') return json({ __type: 'UserNotFoundException' }, 400)
    return json({ Username: 'used@example.com', UserStatus: 'UNCONFIRMED', UserAttributes: [{ Name: 'given_name', Value: 'Old' }] })
  }
  json({})
})
await new Promise((resolve) => cognito.listen(0, resolve))
const url = `http://127.0.0.1:${cognito.address().port}`
Object.assign(process.env, {
  COGNITO_CLIENT_ID: 'client', COGNITO_CLIENT_SECRET: 'shh', COGNITO_POOL_ID: 'us-west-1_x', COGNITO_DOMAIN: url, COGNITO_ISSUER: url,
  OAUTH_PROVIDERS: 'Google,Facebook', AWS_ENDPOINT_URL_COGNITO_IDENTITY_PROVIDER: url, AWS_REGION: 'us-west-1',
  AWS_ACCESS_KEY_ID: 'x', AWS_SECRET_ACCESS_KEY: 'x',
})
const api = await startApi()
after(() => (cognito.close(), api.stop()))

async function google(b, as, tamper = (s) => s) {
  person = as
  const start = await b.call('GET', '/api/auth/oauth/google')
  asked = new URL(start.location).searchParams
  return b.call('GET', `/api/auth/callback?code=abc&state=${tamper(asked.get('state'))}`)
}
let b
before(() => (b = browser(api.base)))

test('passwords are checked by Cognito', async () => {
  assert.equal((await b.call('POST', '/api/auth/login', { email: 'ana@example.com', password: 'nope' })).status, 401)
  assert.equal((await b.call('POST', '/api/auth/login', { email: 'ana@example.com', password: 'right password' })).status, 200)
  assert.equal((await b.call('GET', '/api/portal')).body.client.business, 'Taco Spot')
  assert.ok(calls.at(-1)[1].AuthParameters.SECRET_HASH)
})

test('an unconfirmed Cognito user is replaced only by someone who knows its password', async () => {
  const signup = (more) => b.call('POST', '/api/auth/signup', { email: 'used@example.com', password: 'whatever1', firstName: 'A', lastName: 'B', business: 'C', ...more })
  assert.equal((await signup({ password: 'something else', again: true })).body.code, 'REGISTERED')
  assert.deepEqual((await signup()).body, { next: 'finish', details: { firstName: 'Old', lastName: '', business: '', email: 'used@example.com' } })
  assert.ok(!calls.some(([n]) => n === 'AdminDeleteUser' || n === 'SignUp'))
  assert.equal((await signup({ again: true })).status, 202)
  assert.deepEqual(calls.slice(-4).map(([n]) => n), ['SignUp', 'AdminGetUser', 'AdminDeleteUser', 'SignUp'])
  assert.equal((await signup({ email: 'new@example.com' })).status, 202)
})

test('"Forgot password?" also works for an unconfirmed Cognito user', async () => {
  await b.call('POST', '/api/auth/forgot', { email: 'used@example.com' })
  assert.equal(calls.at(-1)[0], 'ResendConfirmationCode')
  const from = calls.length
  await b.call('POST', '/api/auth/reset', { email: 'used@example.com', code: '123456', password: 'whatever2' })
  assert.deepEqual(calls.slice(from).map(([n]) => n).slice(0, 3), ['AdminGetUser', 'ConfirmSignUp', 'AdminSetUserPassword'])
})

test('Google signs into the same account when Google has verified the address', async () => {
  const g = browser(api.base)
  assert.equal((await google(g, { sub: 'g1', email: 'ana@example.com', email_verified: 'true' })).location, '/portal')
  assert.equal((await g.call('GET', '/api/portal')).body.client.business, 'Taco Spot')
  const { leads } = (await api.admin('GET', '/leads')).body
  assert.deepEqual(leads.find((l) => l.email === 'ana@example.com').signInWith, ['Email', 'Google'])
})

test('an unverified address can’t open someone else’s account', async () => {
  const f = browser(api.base)
  assert.match((await google(f, { sub: 'f1', email: 'ana@example.com', email_verified: false })).location, /^\/login\?error=/)
  assert.equal((await f.call('GET', '/api/portal')).status, 401)
})

test('a changed state or nonce is refused', async () => {
  const x = browser(api.base)
  assert.match((await google(x, { sub: 'g1', email: 'ana@example.com', email_verified: true }, (s) => `${s}x`)).location, /error=/)
  assert.match((await google(x, { sub: 'g1', email: 'ana@example.com', email_verified: true, nonce: 'other' })).location, /error=/)
  assert.equal((await x.call('GET', '/api/portal')).status, 401)
})
