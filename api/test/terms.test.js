import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { browser, signUp, startApi } from './helpers.js'
import { TERMS_DATE } from '../src/billing.js'

const api = await startApi()
after(api.stop)
const record = async (id) => (await api.admin('GET', '/leads')).body.leads.find((l) => l.id === id)
const yes = { agree: true, understand: true, termsDate: TERMS_DATE, plan: 'Standard', buildFee: 500, monthlyFee: 40 }

test('a client you convert by hand is asked for each website, and what they accept is kept', async () => {
  const { body } = await api.admin('POST', '/leads', { name: 'Ana Diaz', email: 'ana@taco.example', plan: 'Standard' })
  await api.admin('PATCH', `/leads/${body.id}`, { status: 'won', buildFee: 500, monthlyFee: 40 })
  const b = await signUp(api, 'ana@taco.example')
  const accept = (form, site = body.id) => b.call('POST', `/api/portal/terms?website=${site}`, form)
  assert.equal((await b.call('GET', '/api/portal')).body.websites[0].needsTerms, true)

  for (const bad of [{}, { ...yes, agree: false }, { ...yes, understand: 'yes' }]) assert.equal((await accept(bad)).status, 400)
  // Agreeing to an old version, or to other fees, doesn't count.
  for (const bad of [{ ...yes, termsDate: 'January 1, 2020' }, { ...yes, monthlyFee: 30 }]) assert.equal((await accept(bad)).status, 409)
  assert.equal((await record(body.id)).termsAccepted, undefined)

  const res = await accept(yes)
  assert.equal(res.status, 201)
  assert.equal(res.body.websites[0].needsTerms, false)
  const { termsAccepted } = await record(body.id)
  assert.deepEqual([termsAccepted.date, termsAccepted.email, termsAccepted.monthlyFee], [TERMS_DATE, 'ana@taco.example', 40])
  assert.match(termsAccepted.text, /goes offline.*Tabli owns/)
  // Accepting again changes nothing.
  assert.equal((await accept(yes)).status, 201)
  assert.equal((await record(body.id)).termsAccepted.at, termsAccepted.at)

  const other = (await api.admin('POST', `/leads/${body.id}/websites`, { siteName: 'Bar', plan: 'Basic', buildFee: 300, monthlyFee: 30 })).body.id
  assert.deepEqual((await b.call('GET', '/api/portal')).body.websites.map((w) => w.needsTerms), [false, true])
  assert.equal((await accept({ ...yes, plan: 'Basic', buildFee: 300, monthlyFee: 30 }, other)).status, 201)

  // Nobody else can accept for them.
  assert.equal((await browser(api.base).call('POST', `/api/portal/terms?website=${body.id}`, yes)).status, 401)
  const stranger = await signUp(api, 'someone@else.example')
  assert.equal((await stranger.call('POST', `/api/portal/terms?website=${body.id}`, yes)).status, 404)
})

test('clients on the original terms never agree to give up their website', async () => {
  const { body } = await api.admin('POST', '/leads', { name: 'Old Friend', email: 'old@friend.example', plan: 'Standard' })
  await api.admin('PATCH', `/leads/${body.id}`, { status: 'won', buildFee: 500, monthlyFee: 40 })
  await api.admin('PATCH', `/leads/${body.id}`, { managed: false })
  const b = await signUp(api, 'old@friend.example')
  assert.equal((await b.call('POST', '/api/portal/terms', yes)).status, 201)
  assert.doesNotMatch((await record(body.id)).termsAccepted.text, /Tabli owns/)
})
