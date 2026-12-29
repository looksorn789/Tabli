import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { addDays, lastDay, needsTakingDown, today } from '../src/billing.js'
import { PLANS, signUp, startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
let ana
let bo
before(async () => {
  await api.admin('PUT', '/settings', { plans: PLANS, pricingPromo: '', pricingNote: '', payment: { zelle: '(323) 555-0100' } })
  ana = await signUp(api, 'ana@example.com')
  bo = await signUp(api, 'bo@example.com', undefined, { firstName: 'Bo', lastName: 'Li', business: 'Bikes' })
})
const lead = async (email = 'ana@example.com') => (await api.admin('GET', '/leads')).body.leads.find((l) => l.email === email)
const LIMITS = 'The Basic plan does not include shopping carts, checkout or online payment processing.'
const basic = { plan: 'Basic', oneTime: 300, monthly: 30, design: 'Online store', notes: 'Blue please', business: 'Taco Spot', phone: '(323) 555-0142', agree: true, agreeOffline: true, limits: LIMITS }
const order = (b, body) => b.call('POST', '/api/portal/orders', body)
const step = async (name, body, id) => {
  const l = await lead()
  return api.admin('POST', `/leads/${l.id}/orders/${id ?? l.orders.at(-1).id}/${name}`, body ?? {})
}

test('an order is checked, and prices come from your settings', async () => {
  assert.equal((await order(bo, { ...basic, oneTime: 1 })).body.code, 'PRICE_CHANGED')
  assert.equal((await order(bo, { ...basic, agree: false })).status, 400)
  assert.equal((await order(bo, { ...basic, agreeOffline: false })).status, 400)
  assert.equal((await order(bo, { ...basic, plan: 'Free' })).status, 400)
  assert.equal((await order(bo, { ...basic, phone: 'x' })).status, 400)
  assert.equal((await lead('bo@example.com')).orders, undefined)
})

test('they must confirm what a plan leaves out, and you can change it for each plan', async () => {
  const cy = await signUp(api, 'cy@example.com', undefined, { firstName: 'Cy', lastName: 'Ng', business: 'Bakes' })
  // Without it, or with something other than what the plan says now, nothing is ordered.
  for (const limits of [undefined, '', 'Something else']) assert.equal((await order(cy, { ...basic, limits })).body.code, 'PRICE_CHANGED')
  const settings = (plans) => ({ plans, pricingPromo: '', pricingNote: '', payment: { zelle: '(323) 555-0100' } })
  const change = (notIncluded) => api.admin('PUT', '/settings', settings(PLANS.map((p) => (p.name === 'Basic' ? { ...p, notIncluded } : p))))
  assert.equal((await change('x'.repeat(201))).status, 400)
  assert.equal((await change('No blog.')).status, 200)
  assert.equal((await order(cy, basic)).body.code, 'PRICE_CHANGED')
  const placed = await order(cy, { ...basic, limits: 'No blog.' })
  assert.equal(placed.status, 201)
  assert.equal(placed.body.client.orders[0].limits, 'No blog.')
  const saved = (await lead('cy@example.com')).orders[0]
  assert.match(saved.agreement, /always yours\. No blog\.$/)
  assert.match(api.outbox.at(-1).text, /Online store[^]*No blog\./)
  await cy.call('DELETE', `/api/portal/orders/${saved.id}`)
  // Left empty, there's nothing to confirm.
  assert.equal((await change('')).status, 200)
  const free = await order(cy, { ...basic, limits: undefined })
  assert.deepEqual([free.status, free.body.client.orders[1].limits], [201, undefined])
  await cy.call('DELETE', `/api/portal/orders/${free.body.client.orders[1].id}`)
  await api.admin('PUT', '/settings', settings(PLANS))
})

test('a plan with card payments or a business email asks which', async () => {
  const di = await signUp(api, 'di@example.com', undefined, { firstName: 'Di', lastName: 'Ko', business: 'Dresses' })
  const settings = (features) => ({ plans: PLANS.map((p) => (p.name === 'Standard' ? { ...p, features } : p)), pricingPromo: '', pricingNote: '', payment: { zelle: '(323) 555-0100' } })
  const standard = { ...basic, plan: 'Standard', oneTime: 500, monthly: 40, limits: undefined }
  await api.admin('PUT', '/settings', settings(['Stripe *or* domain email']))
  for (const addOn of [undefined, 'both', 'toString']) assert.equal((await order(di, { ...standard, addOn })).status, 400)
  const placed = await order(di, { ...standard, addOn: 'email' })
  assert.equal(placed.body.client.orders[0].addOn, 'email')
  assert.match(api.outbox.at(-1).text, /They chose: +Business email/)
  await di.call('DELETE', `/api/portal/orders/${placed.body.client.orders[0].id}`)
  // A plan with both has nothing to ask.
  await api.admin('PUT', '/settings', settings(['Stripe *and* domain email']))
  const other = await order(di, { ...standard, addOn: 'email' })
  assert.deepEqual([other.status, other.body.client.orders[1].addOn], [201, undefined])
  await api.admin('PUT', '/settings', settings(PLANS[1].features))
})

test('requesting an invoice gives them no plan yet, and emails you', async () => {
  const [a, b] = await Promise.all([order(ana, basic), order(ana, basic)]) // a double click
  assert.deepEqual([a.status, b.status].sort(), [201, 409])
  const l = await lead()
  assert.deepEqual([l.status, l.plan, l.monthlyFee, l.orders.length], ['signup', '', undefined, 1])
  assert.deepEqual([l.orders[0].status, l.orders[0].plan], ['awaiting_invoice', 'Basic'])
  const mail = api.outbox.at(-1)
  assert.match(mail.subject, /Invoice requested: Basic, \$300/)
  assert.match(mail.text, /Blue please/)
  // The customer hears that we have it, once.
  const thanks = api.outbox.filter((m) => m.subject === `We got your order ${l.orders[0].id}`)
  assert.deepEqual(thanks.map((m) => m.to), [l.email])
  assert.match(thanks[0].text, /nothing to pay yet/)
})

test('it can’t be paid before you send the invoice; then paying starts the plan', async () => {
  const paid = { paidOn: '2027-01-15', reference: 'ZL9', estimatedStart: '2027-01-20', estimatedLaunch: '2027-02-10' }
  assert.equal((await step('pay', paid)).status, 409)
  assert.equal((await step('invoice', {})).status, 400)
  assert.equal((await step('invoice', { invoiceNumber: 'INV-1' })).status, 200)
  const id = (await lead()).orders[0].id
  assert.equal((await ana.call('DELETE', `/api/portal/orders/${id}`)).status, 409) // too late to cancel by themselves
  assert.equal((await step('pay', { ...paid, estimatedLaunch: '2027-01-01' })).status, 400)
  assert.equal((await lead()).status, 'signup')
  assert.equal((await step('pay', paid)).status, 200)
  assert.equal((await step('pay', paid)).status, 409)
  const l = await lead()
  assert.deepEqual([l.status, l.plan, l.buildFee, l.monthlyFee, l.payments.build.status, l.siteStatus], ['won', 'Basic', 300, 30, 'paid', 'building'])
  assert.deepEqual([l.estimatedStart, l.estimatedLaunch, l.progress.at(-1).stage], ['2027-01-20', '2027-02-10', 'kickoff'])
  assert.equal(l.managed, true)
  assert.match(l.orders[0].agreement, /goes offline.*Tabli owns/)
  await step('reconcile')
  assert.ok((await lead()).orders[0].reconciledAt)
})

test('an upgrade costs the difference from what they paid, and starts when it’s paid', async () => {
  assert.equal((await order(ana, { plan: 'Basic', oneTime: 0, monthly: 30, agree: true, limits: LIMITS })).status, 400)
  assert.equal((await order(ana, { plan: 'Standard', oneTime: 200, monthly: 40, agree: true })).status, 201)
  assert.equal((await lead()).plan, 'Basic')
  await step('invoice', { invoiceNumber: 'INV-2' })
  await step('pay', { paidOn: '2027-03-20' })
  const l = await lead()
  assert.deepEqual([l.plan, l.monthlyFee, l.buildFee, l.priorFees], ['Standard', 40, 300, [{ until: '2027-03-20', monthlyFee: 30 }]])
  assert.equal(l.payments[l.upgrades[0].id].status, 'paid')
  // The next one counts both payments: 650 - 300 - 200.
  assert.equal((await order(ana, { plan: 'Pro', oneTime: 150, monthly: 50, agree: true })).status, 201)
  const id = (await lead()).orders.at(-1).id
  assert.equal((await ana.call('DELETE', `/api/portal/orders/${id}`)).status, 200)
  assert.equal((await lead()).orders.at(-1).status, 'cancelled')
})

test('they can cancel by themselves, and undo it until it ends', async () => {
  assert.equal((await bo.call('POST', '/api/portal/cancellation', {})).status, 409) // no plan
  assert.equal((await ana.call('POST', '/api/portal/cancellation', { reason: 'Closing shop' })).status, 201)
  assert.match(api.outbox.at(-1).text, /Closing shop/)
  assert.equal((await lead()).status, 'won')
  assert.equal((await order(ana, { plan: 'Pro', oneTime: 150, monthly: 50, agree: true })).status, 409)
  assert.equal((await ana.call('DELETE', '/api/portal/cancellation')).status, 200)
  assert.ok(!(await lead()).cancelRequest)
  assert.match(api.outbox.at(-1).subject, /kept/)
  // Launched today, so the first month runs until just before the same day next month.
  await api.admin('POST', `/leads/${(await lead()).id}/progress`, { stage: 'live' })
  assert.deepEqual([(await lead()).launchedOn, (await lead()).siteStatus], [today(), 'live'])
  // An upgrade that isn't paid for never stops someone cancelling.
  await order(ana, { plan: 'Pro', oneTime: 150, monthly: 50, agree: true })
  await step('invoice', { invoiceNumber: 'INV-3' })
  await ana.call('POST', '/api/portal/cancellation', {})
  assert.match(api.outbox.at(-1).text, /INV-3/)
  let l = await lead()
  assert.deepEqual([l.status, l.orders.at(-1).status, l.cancelRequest.endsOn], ['won', 'cancelled', lastDay(l)])
  assert.ok(l.cancelRequest.endsOn >= addDays(today(), 27))
  // Make the last day yesterday: it's over, with nobody pressing anything, and can't be undone.
  const rows = (await readFile(process.env.LEADS_FILE, 'utf8')).trim().split('\n').map(JSON.parse)
  for (const r of rows) if (r.id === l.id) r.cancelRequest.endsOn = addDays(today(), -1)
  await writeFile(process.env.LEADS_FILE, rows.map((r) => JSON.stringify(r) + '\n').join(''))
  assert.equal((await ana.call('DELETE', '/api/portal/cancellation')).status, 409)
  l = await lead()
  assert.deepEqual([l.status, needsTakingDown(l)], ['cancelled', true])
  await api.admin('PATCH', `/leads/${l.id}`, { siteStatus: 'offline' })
  assert.equal(needsTakingDown(await lead()), false)
})

test('a ticket emails you every detail', async () => {
  const res = await ana.call('POST', '/api/portal/tickets', { kind: 'fix', subject: 'Menu <broken>', text: 'It shows <b>nothing</b>' })
  assert.equal(res.status, 201)
  const mail = api.outbox.at(-1)
  assert.equal(mail.replyTo, 'ana@example.com')
  for (const part of ['Menu <broken>', 'Fix', 'It shows', 'Ana Diaz', 'Taco Spot', '\\(323\\) 555-0142', 'Standard', /Received: .*\d{4}-\d\d-\d\dT/, /admin#support\/all\//]) {
    assert.match(mail.text, part instanceof RegExp ? part : new RegExp(part))
  }
  assert.ok(!mail.html.includes('<b>nothing'))
  const id = res.body.tickets[0].id
  await api.admin('POST', `/tickets/${id}/messages`, { text: 'Fixed!' })
  const reply = await ana.call('POST', `/api/portal/tickets/${id}/messages`, { text: 'Thanks', from: 'team' })
  assert.deepEqual([reply.body.tickets[0].messages.at(-1).from, reply.body.tickets[0].status], ['client', 'open'])
  assert.match(api.outbox.at(-1).text, /Earlier messages/i)
})

test('customers can’t reach each other, or see your private notes', async () => {
  const a = await lead()
  await api.admin('POST', `/leads/${a.id}/notes`, { text: 'secret note' })
  const mine = await ana.call('GET', '/api/portal')
  assert.ok(!JSON.stringify(mine.body).includes('secret note') && !JSON.stringify(mine.body).includes('ZL9'))
  assert.equal((await bo.call('POST', `/api/portal/tickets/${mine.body.tickets[0].id}/messages`, { text: 'hi' })).status, 404)
  assert.equal((await bo.call('DELETE', `/api/portal/orders/${a.orders[0].id}`)).status, 404)
  assert.deepEqual((await bo.call('GET', '/api/portal')).body.tickets, [])
  assert.equal((await bo.call('GET', '/api/admin/leads')).status, 401)
})
