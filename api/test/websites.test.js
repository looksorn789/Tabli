import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { PLANS, signUp, startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
await api.admin('PUT', '/settings', { plans: PLANS, pricingPromo: '', pricingNote: '', payment: { zelle: '(323) 555-0100', zelleName: 'Tabli' } })
const all = async () => (await api.admin('GET', '/leads')).body.leads
const byEmail = async (email) => (await all()).find((l) => l.email === email && !l.clientId)
const byId = async (id) => (await all()).find((l) => l.id === id)
const seen = async (b) => (await b.call('GET', '/api/portal')).body

async function client(email) {
  const b = await signUp(api, email)
  const { id } = await byEmail(email)
  await api.admin('PATCH', `/leads/${id}`, { status: 'won', plan: 'Basic', buildFee: 300, monthlyFee: 30, domain: 'first.example' })
  return { b, id }
}
const SECOND = { plan: 'Standard', buildFee: 500, monthlyFee: 40, domain: 'second.example' }

test('each website has its own plan, invoices and cancellation', async () => {
  const { b, id } = await client('two@example.com')
  const added = await api.admin('POST', `/leads/${id}/websites`, SECOND)
  assert.equal(added.status, 201)
  const second = added.body.id
  await api.admin('PUT', `/leads/${second}/invoices/build`, { status: 'paid', paidOn: '2026-12-01' })

  let { websites } = await seen(b)
  assert.deepEqual(websites.map((w) => [w.id, w.plan, w.monthlyFee, w.domain, Object.keys(w.payments)]), [
    [id, 'Basic', 30, 'first.example', []],
    [second, 'Standard', 40, 'second.example', ['build']],
  ])
  const row = await byId(second)
  assert.deepEqual([row.name, row.email, row.clientId], ['Ana Diaz', 'two@example.com', id])

  // Cancelling one leaves the other alone, and the email opens the right one.
  assert.equal((await b.call('POST', `/api/portal/cancellation?website=${second}`, {})).status, 201)
  websites = (await seen(b)).websites
  assert.deepEqual(websites.map((w) => Boolean(w.cancelRequest)), [false, true])
  assert.ok(api.outbox.at(-1).text.includes(`#clients/all/${id}/${second}`))
  assert.match(api.outbox.at(-1).text, /second\.example/)

  // A change asked for on one website says which.
  assert.equal((await b.call('POST', `/api/portal/edits?website=${second}`, { text: 'New hours' })).status, 201)
  assert.equal((await seen(b)).tickets[0].siteId, second)

  await api.admin('DELETE', `/leads/${second}`)
  assert.deepEqual((await seen(b)).websites.map((w) => w.id), [id])
})

test('an upgrade changes only the website it was ordered for', async () => {
  const { b, id } = await client('up@example.com')
  const second = (await api.admin('POST', `/leads/${id}/websites`, { ...SECOND, plan: 'Basic', buildFee: 300, monthlyFee: 30 })).body.id
  await api.admin('PUT', `/leads/${second}/invoices/build`, { status: 'paid', paidOn: '2026-12-01' })
  const order = { plan: 'Standard', oneTime: 200, monthly: 40, agree: true }
  assert.equal((await b.call('POST', `/api/portal/orders?website=${second}`, order)).status, 201)
  const o = (await byId(second)).orders[0]
  await api.admin('POST', `/leads/${second}/orders/${o.id}/invoice`, { invoiceNumber: 'INV-1' })
  assert.equal((await api.admin('POST', `/leads/${second}/orders/${o.id}/pay`, { paidOn: '2026-12-20' })).status, 200)
  assert.deepEqual((await seen(b)).websites.map((w) => w.plan), ['Basic', 'Standard'])
})

test('nobody can reach someone else’s website', async () => {
  const one = await client('one@example.com')
  const other = await client('other@example.com')
  const theirs = (await api.admin('POST', `/leads/${other.id}/websites`, SECOND)).body.id
  for (const id of [theirs, other.id, 'nope', '']) {
    assert.equal((await one.b.call('POST', `/api/portal/cancellation?website=${id}`, {})).status, 404)
    assert.equal((await one.b.call('POST', `/api/portal/edits?website=${id}`, { text: 'x' })).status, 404)
  }
  assert.ok(!JSON.stringify(await seen(one.b)).includes(theirs))
  assert.equal((await one.b.call('POST', `/api/admin/leads/${one.id}/websites`, SECOND)).status, 401)
})

test('a website needs a plan and a client, and goes when the client does', async () => {
  const { b, id } = await client('gone@example.com')
  assert.equal((await api.admin('POST', `/leads/${id}/websites`, { domain: 'x.example' })).status, 400)
  assert.equal((await api.admin('POST', '/leads/nope/websites', SECOND)).status, 404)
  const second = (await api.admin('POST', `/leads/${id}/websites`, SECOND)).body.id
  assert.equal((await api.admin('POST', `/leads/${second}/websites`, SECOND)).status, 404)
  // The first website of someone with only an account goes on their own record, and makes them a client.
  await signUp(api, 'free@example.com')
  const free = (await byEmail('free@example.com')).id
  const first = await api.admin('POST', `/leads/${free}/websites`, SECOND)
  assert.deepEqual([first.status, first.body.id], [201, free])
  const now = await byId(free)
  assert.deepEqual([now.status, now.plan, now.buildFee, now.monthlyFee, now.domain, now.managed], ['won', 'Standard', 500, 40, 'second.example', true])
  await api.admin('DELETE', `/leads/${id}`)
  assert.equal(await byId(second), undefined)
  assert.equal((await b.call('GET', '/api/portal')).status, 401)
})

test('a leftover plan can become another website of a client who has an account', async () => {
  const { b, id } = await client('has@example.com')
  await fetch(`${api.base}/api/leads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Ana D', business: 'Side Shop', phone: '(323) 555-0142', email: 'shop@example.com', message: 'Hi', plan: 'Standard' }) })
  const shop = (await byEmail('shop@example.com')).id
  assert.equal((await api.admin('POST', `/leads/${shop}/link`, { account: id })).status, 409) // still only an enquiry
  await api.admin('PATCH', `/leads/${shop}`, { status: 'won', plan: 'Standard', buildFee: 500, monthlyFee: 40, domain: 'shop.example' })
  await api.admin('POST', '/tickets', { leadId: shop, kind: 'fix', subject: 'Old one', text: 'x' })
  assert.equal((await api.admin('POST', `/leads/${shop}/link`, { account: id })).status, 201)
  let me = await seen(b)
  assert.deepEqual([me.websites.map((w) => w.domain), me.tickets[0].siteId], [['first.example', 'shop.example'], shop])
  assert.equal((await api.admin('POST', `/leads/${shop}/link`, { account: id })).status, 409)

  // Someone signing up with the shop's address must not get it now.
  await signUp(api, 'shop@example.com')
  assert.notEqual((await byEmail('shop@example.com')).id, shop)

  assert.equal((await api.admin('DELETE', `/leads/${shop}/link`)).status, 200)
  me = await seen(b)
  assert.deepEqual(me.websites.map((w) => w.domain), ['first.example'])
  const back = await byId(shop)
  assert.deepEqual([back.business, back.email, back.status, Boolean(back.clientId)], ['Side Shop', 'shop@example.com', 'won', false])
  assert.equal((await api.admin('DELETE', `/leads/${id}/link`)).status, 409)
})

test('the first website you add for someone makes them a client, once', async () => {
  const b = await signUp(api, 'pat@boot.example', 'a fine password', { firstName: 'Pat', lastName: 'Boot' })
  const find = async () => (await api.admin('GET', '/leads')).body.leads.filter((l) => l.email === 'pat@boot.example')
  const [{ id }] = await find()
  const form = { siteName: 'Boot Cafe', plan: 'Standard', buildFee: 500, monthlyFee: 40 }
  assert.equal((await api.admin('POST', `/leads/${id}/websites`, { ...form, plan: '' })).status, 400)
  const { status, body } = await api.admin('POST', `/leads/${id}/websites`, form)
  assert.deepEqual([status, body.id], [201, id]) // on their own record, not an extra one
  const all = await find()
  assert.equal(all.length, 1)
  assert.deepEqual([all[0].status, all[0].managed, all[0].siteStatus, all[0].siteName, all[0].monthlyFee], ['won', true, 'building', 'Boot Cafe', 40])
  const { websites } = (await b.call('GET', '/api/portal')).body
  assert.deepEqual([websites.length, websites[0].siteName, websites[0].plan], [1, 'Boot Cafe', 'Standard'])
  // The next one is a website of its own.
  assert.notEqual((await api.admin('POST', `/leads/${id}/websites`, { ...form, siteName: 'Second' })).body.id, id)
})
