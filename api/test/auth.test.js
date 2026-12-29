import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PLANS, browser, signUp, startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
const portal = async (b) => (await b.call('GET', '/api/portal')).status
const PASSWORD = 'a fine password'

test('sign up, confirm the emailed code, and you are logged in and on the Clients page', async () => {
  const b = browser(api.base)
  const names = { firstName: 'Ana', lastName: 'Diaz', business: 'Taco Spot' }
  assert.equal((await b.call('POST', '/api/auth/signup', { email: 'Ana@Example.com', password: PASSWORD, ...names })).status, 202)
  assert.equal(await portal(b), 401)
  assert.equal((await b.call('POST', '/api/auth/login', { email: 'ana@example.com', password: PASSWORD })).body.code, 'UNVERIFIED')
  assert.equal((await b.call('POST', '/api/auth/verify', { email: 'ana@example.com', password: PASSWORD, code: api.code('ana@example.com') })).status, 200)
  assert.equal(await portal(b), 200)
  const [lead] = (await api.admin('GET', '/leads')).body.leads
  assert.deepEqual([lead.name, lead.business, lead.status, lead.plan], ['Ana Diaz', 'Taco Spot', 'signup', ''])
  for (const c of b.jar.values()) assert.match(c.raw, /HttpOnly/)
  const stored = await readFile(process.env.ACCOUNTS_FILE, 'utf8')
  assert.ok(!stored.includes(PASSWORD) && !stored.includes(b.jar.get('tabli_refresh').value.split('.')[1]))
})

test('signing up again with a used address needs its password, and then just logs in', async () => {
  const again = (password, more) => {
    const b = browser(api.base)
    return b.call('POST', '/api/auth/signup', { email: 'ana@example.com', password, firstName: 'X', lastName: 'Y', ...more }).then((res) => ({ b, res }))
  }
  for (const more of [{}, { again: true }]) {
    const { b, res } = await again('someone elses', more)
    assert.deepEqual([res.status, res.body.code], [409, 'REGISTERED'])
    assert.equal(await portal(b), 401)
  }
  const { b, res } = await again(PASSWORD)
  assert.deepEqual([res.status, res.body], [200, { next: 'portal' }])
  assert.equal((await b.call('GET', '/api/portal')).body.account.firstName, 'Ana')
})

test('an unfinished sign-up gives its details back only for the right password', async () => {
  const b = browser(api.base)
  const signup = (more) => b.call('POST', '/api/auth/signup', { email: 'half@example.com', password: PASSWORD, firstName: 'New', lastName: 'Name', ...more })
  await signup({ firstName: 'Hal', lastName: 'Fway', business: 'Half Co' })
  const sent = api.outbox.length
  const wrong = await signup({ password: 'not the password' })
  assert.deepEqual([wrong.status, wrong.body.code, Object.keys(wrong.body).sort()], [409, 'REGISTERED', ['code', 'error']])
  assert.equal((await signup({ password: 'not the password', again: true })).status, 409)
  assert.deepEqual((await signup()).body, { next: 'finish', details: { firstName: 'Hal', lastName: 'Fway', business: 'Half Co', email: 'half@example.com' } })
  assert.equal(api.outbox.length, sent)
  assert.equal((await signup({ again: true })).status, 202)
  await b.call('POST', '/api/auth/verify', { email: 'half@example.com', password: PASSWORD, code: api.code('half@example.com') })
  assert.equal((await b.call('GET', '/api/portal')).body.account.firstName, 'New')
})

test('the owner of an address someone else signed up with gets it back with "Forgot password?"', async () => {
  const b = browser(api.base)
  const names = { firstName: 'A', lastName: 'B' }
  await b.call('POST', '/api/auth/signup', { email: 'victim@example.com', password: 'attacker password', ...names })
  await b.call('POST', '/api/auth/forgot', { email: 'victim@example.com' })
  assert.equal((await b.call('POST', '/api/auth/reset', { email: 'victim@example.com', password: PASSWORD, code: api.code('victim@example.com') })).status, 200)
  assert.equal(await portal(b), 200)
  assert.equal((await b.call('POST', '/api/auth/login', { email: 'victim@example.com', password: 'attacker password' })).status, 401)
})

test('codes and passwords can only be guessed a few times', async () => {
  const b = browser(api.base)
  await b.call('POST', '/api/auth/signup', { email: 'g@example.com', password: PASSWORD, firstName: 'A', lastName: 'B', business: 'C' })
  const right = api.code('g@example.com')
  const wrong = right === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) assert.equal((await b.call('POST', '/api/auth/verify', { email: 'g@example.com', code: wrong })).status, 400)
  assert.equal((await b.call('POST', '/api/auth/verify', { email: 'g@example.com', code: right })).status, 400)
  const tries = []
  for (let i = 0; i < 11; i++) tries.push((await b.call('POST', '/api/auth/login', { email: 'nobody@example.com', password: 'x' })).status)
  assert.deepEqual([tries[0], tries.at(-1)], [401, 429])
})

test('refreshing swaps the token; using an old one again ends the session', async () => {
  const b = await signUp(api, 'r@example.com')
  const stolen = new Map(b.jar)
  b.jar.delete('tabli_access')
  assert.equal(await portal(b), 401)
  assert.equal((await b.call('POST', '/api/auth/refresh')).status, 200)
  assert.equal(await portal(b), 200)
  assert.notEqual(b.jar.get('tabli_refresh').value, stolen.get('tabli_refresh').value)
  await b.call('POST', '/api/auth/refresh') // now the stolen token is two swaps old
  const thief = browser(api.base)
  thief.jar.set('tabli_refresh', stolen.get('tabli_refresh'))
  assert.equal((await thief.call('POST', '/api/auth/refresh')).status, 401)
  assert.equal((await b.call('POST', '/api/auth/refresh')).status, 401)
})

test('two tabs refreshing together both stay logged in', async () => {
  const b = await signUp(api, 'tabs@example.com')
  const other = browser(api.base)
  for (const [k, v] of b.jar) other.jar.set(k, v)
  assert.equal((await b.call('POST', '/api/auth/refresh')).status, 200)
  assert.equal((await other.call('POST', '/api/auth/refresh')).status, 200)
})

test('forged tokens, and requests from other websites, are refused', async () => {
  const b = await signUp(api, 'f@example.com')
  assert.equal((await b.call('POST', '/api/portal/tickets', { subject: 'x', text: 'y' }, {})).status, 403)
  const [head, body] = b.jar.get('tabli_access').value.split('.')
  const none = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')
  for (const value of [`${none}.${body}.`, `${head}.${body}.AAAA`]) {
    b.jar.set('tabli_access', { value, path: '/api' })
    assert.equal(await portal(b), 401)
  }
})

test('resetting the password logs out every other browser at once', async () => {
  const b = await signUp(api, 'p@example.com')
  const other = browser(api.base)
  await other.call('POST', '/api/auth/forgot', { email: 'p@example.com' })
  assert.equal((await other.call('POST', '/api/auth/reset', { email: 'p@example.com', code: api.code('p@example.com'), password: 'a newer password' })).status, 200)
  assert.equal(await portal(other), 200)
  assert.equal(await portal(b), 401)
  assert.equal((await b.call('POST', '/api/auth/refresh')).status, 401)
})

test('logging out ends the session', async () => {
  const b = await signUp(api, 'o@example.com')
  const copy = browser(api.base)
  copy.jar.set('tabli_refresh', b.jar.get('tabli_refresh'))
  await b.call('POST', '/api/auth/logout')
  assert.equal(b.jar.size, 0)
  assert.equal((await copy.call('POST', '/api/auth/refresh')).status, 401)
})

test('an account joins the enquiry with the same address, and deleting the client deletes the login', async () => {
  await fetch(`${api.base}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Bo', business: 'Bikes', phone: '(323) 555-0142', email: 'bo@example.com', message: 'Hi', plan: 'Pro' }),
  })
  const b = await signUp(api, 'bo@example.com')
  const mine = (await api.admin('GET', '/leads')).body.leads.filter((l) => l.email === 'bo@example.com')
  assert.equal(mine.length, 1)
  assert.deepEqual([mine[0].business, mine[0].status], ['Bikes', 'signup'])
  assert.equal((await api.admin('DELETE', `/leads/${mine[0].id}`)).status, 200)
  assert.equal(await portal(b), 401)
  assert.equal((await b.call('POST', '/api/auth/login', { email: 'bo@example.com', password: PASSWORD })).status, 401)
})

test('Google can be practised on this computer, and the admin shows how they signed up', async () => {
  assert.deepEqual((await browser(api.base).call('GET', '/api/auth/options')).body.providers, ['Google'])
  const social = async (provider, email) => {
    const b = browser(api.base)
    const page = await (await fetch(`${api.base}/api/auth/oauth/${provider}`)).text()
    assert.match(page, /Practice/)
    await b.call('GET', `/api/auth/oauth/${provider}`)
    const { state } = JSON.parse(Buffer.from(b.jar.get('tabli_oauth').value.split('.')[1], 'base64url'))
    const back = (s) => b.call('GET', `/api/auth/callback?code=practice&first=Sue&last=Lo&email=${email}&state=${s}`)
    return { b, back, state }
  }
  const g = await social('google', 'sue@example.com')
  assert.equal((await g.back(g.state)).location, '/portal')
  assert.equal((await g.b.call('GET', '/api/portal')).body.client.needsDetails, true)
  assert.equal((await g.b.call('POST', '/api/portal/details', { firstName: '', lastName: 'Lo' })).status, 400)
  const done = await g.b.call('POST', '/api/portal/details', { firstName: 'Susan', lastName: 'Lo', business: 'Lo Law' })
  assert.deepEqual([done.body.account.firstName, done.body.client.name, done.body.client.business, done.body.client.needsDetails], ['Susan', 'Susan Lo', 'Lo Law', false])
  assert.equal((await g.b.call('POST', '/api/portal/details', { firstName: 'X', lastName: 'Y' })).status, 409)
  assert.equal((await browser(api.base).call('GET', '/api/auth/oauth/facebook')).status, 404)
  const x = await social('google', 'eve@example.com')
  assert.match((await x.back('wrong')).location, /error=/)
  const { leads } = (await api.admin('GET', '/leads')).body
  assert.deepEqual(leads.find((l) => l.email === 'sue@example.com').signInWith, ['Google'])
  const again = await browser(api.base).call('POST', '/api/auth/signup', { email: 'sue@example.com', password: PASSWORD, firstName: 'S', lastName: 'L' })
  assert.deepEqual([again.body.code, /with Google/.test(again.body.error)], ['REGISTERED', true])
})

test('the practice page never runs on AWS', async () => {
  process.env.AWS_LAMBDA_FUNCTION_NAME = 'x'
  try {
    assert.deepEqual((await browser(api.base).call('GET', '/api/auth/options')).body, { open: false, providers: [] })
    assert.equal((await browser(api.base).call('GET', '/api/auth/oauth/google')).status, 503)
  } finally {
    delete process.env.AWS_LAMBDA_FUNCTION_NAME
  }
})

test('a business name is optional, when signing up and when ordering', async () => {
  const b = await signUp(api, 'solo@example.com', PASSWORD, { firstName: 'So', lastName: 'Lo' })
  const { client } = (await b.call('GET', '/api/portal')).body
  assert.deepEqual([client.business, client.needsDetails], ['', false])
  await api.admin('PUT', '/settings', { plans: PLANS, pricingPromo: '', pricingNote: '', payment: { zelle: '(323) 555-0100' } })
  const order = { plan: 'Basic', oneTime: 300, monthly: 30, design: 'Online store', phone: '(323) 555-0142', agree: true, agreeOffline: true, limits: 'The Basic plan does not include shopping carts, checkout or online payment processing.' }
  assert.equal((await b.call('POST', '/api/portal/orders', { ...order, business: '' })).status, 201)
})
