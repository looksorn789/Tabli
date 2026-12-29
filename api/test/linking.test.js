import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { signUp, startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
const all = async () => (await api.admin('GET', '/leads')).body.leads
const find = async (email) => (await all()).find((l) => l.email === email)

// A client you signed by phone: a plan and payments, but no account.
async function offlineClient(email, name = 'Maria Lopez') {
  await fetch(`${api.base}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, business: 'Casa Lopez', phone: '(323) 555-0142', email, message: 'Hi', plan: 'Standard' }),
  })
  const { id } = await find(email)
  await api.admin('PATCH', `/leads/${id}`, { status: 'won', plan: 'Standard', buildFee: 500, monthlyFee: 40, domain: 'casa.example' })
  await api.admin('PUT', `/leads/${id}/invoices/build`, { status: 'paid', paidOn: '2026-12-01' })
  return id
}
const seen = async (b) => (await b.call('GET', '/api/portal')).body

test('linking gives the account the plan, and keeps its tickets and chat', async () => {
  const plan = await offlineClient('casa@example.com')
  const b = await signUp(api, 'maria.home@example.com')
  await b.call('POST', '/api/portal/tickets', { kind: 'question', subject: 'Where is my plan?', text: 'Hello' })
  await b.call('POST', '/api/portal/chat', { text: 'Anyone there?' })
  const before = (await seen(b)).tickets[0].updatedAt
  const account = await find('maria.home@example.com')
  assert.equal((await api.admin('POST', `/leads/${plan}/link`, { account: account.id })).status, 201)

  const mine = await seen(b)
  assert.deepEqual([mine.client.plan, mine.client.domain, mine.client.payments.build.status], ['Standard', 'casa.example', 'paid'])
  assert.deepEqual([mine.tickets.length, mine.tickets[0].updatedAt], [1, before])
  assert.equal((await b.call('GET', '/api/portal/chat')).body.messages[0].text, 'Anyone there?')
  assert.equal(await find('maria.home@example.com'), undefined)
  const lead = await find('casa@example.com')
  assert.deepEqual([lead.status, lead.accountEmail, lead.accountId], ['won', 'maria.home@example.com', account.accountId])
  const { chats } = (await api.admin('GET', '/chats')).body
  assert.deepEqual(chats.map((c) => [c.leadId, c.unread]), [[plan, true]])

  // Undone: they no longer see it, can be linked again, and deleting the plan leaves nothing behind.
  assert.equal((await api.admin('DELETE', `/leads/${plan}/link`)).status, 200)
  assert.deepEqual([(await seen(b)).client.plan, (await seen(b)).client.payments], ['', {}])
  assert.equal((await api.admin('DELETE', `/leads/${plan}/link`)).status, 409)
  const again = await find('maria.home@example.com')
  assert.equal((await api.admin('POST', `/leads/${plan}/link`, { account: again.id })).status, 201)
  assert.equal((await seen(b)).client.plan, 'Standard')
  await api.admin('DELETE', `/leads/${plan}`)
  assert.equal((await b.call('GET', '/api/portal')).status, 401)
})

test('a plan can only be linked once, and never to itself', async () => {
  const one = await offlineClient('one@example.com')
  const two = await offlineClient('two@example.com')
  const b = await signUp(api, 'three@example.com')
  await signUp(api, 'four@example.com')
  const [three, four] = [await find('three@example.com'), await find('four@example.com')]
  const link = async (plan, account) => (await api.admin('POST', `/leads/${plan}/link`, { account })).status
  assert.equal((await b.call('POST', `/api/admin/leads/${one}/link`, { account: three.id })).status, 401)
  assert.deepEqual([await link(one, undefined), await link(one, one), await link(one, 'nope'), await link(one, two)], [400, 400, 404, 409])
  assert.equal(await link(one, three.id), 201)
  assert.equal(await link(one, four.id), 409) // it has an account now
  assert.equal((await find('four@example.com')).status, 'signup')
})

test('an enquiry can be linked too, and doesn’t become a paying client', async () => {
  await fetch(`${api.base}/api/leads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Eli', phone: '(323) 555-0142', email: 'eli@work.example', message: 'Hi' }) })
  await signUp(api, 'eli@home.example')
  const enquiry = await find('eli@work.example')
  assert.equal((await api.admin('POST', `/leads/${enquiry.id}/link`, { account: (await find('eli@home.example')).id })).status, 201)
  assert.equal((await find('eli@work.example')).status, 'signup')
})
