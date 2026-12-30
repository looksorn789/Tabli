import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { PLANS, signUp, startApi } from './helpers.js'
import { fakeWave } from './fakeWave.js'

const api = await startApi()
const { state: wave, url, stop } = await fakeWave()
process.env.WAVE_API = url
after(() => (stop(), api.stop()))
const post = (path, body = {}) => api.admin('POST', path, body)
const record = async (id) => (await api.admin('GET', '/leads')).body.leads.find((l) => l.id === id)
const BUILD = { label: 'Build fee', amount: 500, due: '2026-12-20' }

async function client(form = {}) {
  const { body } = await post('/leads', { name: 'Maria Lopez Diaz', business: 'Casa Lopez', email: 'maria@casa.example', plan: 'Standard', ...form })
  await api.admin('PATCH', `/leads/${body.id}`, { status: 'won', buildFee: 500, monthlyFee: 40 })
  return body.id
}

test('without a token it says how to connect, and a bad one is explained', async () => {
  const id = await client()
  assert.deepEqual((await api.admin('GET', '/wave')).body, { connected: false })
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 409)
  process.env.WAVE_TOKEN = 'bad'
  assert.match((await api.admin('GET', '/wave')).body.error, /token/)
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 502) // not 401, which would sign you out
  process.env.WAVE_TOKEN = 'good'
  assert.equal((await api.admin('GET', '/wave')).body.businessId, 'B1')
  assert.equal((await fetch(`${api.base}/api/admin/wave`)).status, 401)
  assert.equal((await record(id)).waveInvoices.build, undefined)
})

test('an invoice is made once, for the person, and can be emailed', async () => {
  const id = (await api.admin('GET', '/leads')).body.leads[0].id
  const both = await Promise.all([post(`/leads/${id}/wave/build`, BUILD), post(`/leads/${id}/wave/build`, BUILD)])
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409])
  assert.equal(wave.invoices.length, 1)
  assert.deepEqual([wave.customers[0].name, wave.customers[0].firstName, wave.customers[0].lastName], ['Maria Lopez Diaz', 'Maria', 'Lopez Diaz'])
  const [made] = wave.invoices
  assert.deepEqual([made.items[0].unitPrice, made.items[0].description, made.dueDate, made.invoiceDate, made.status], ['500', 'Casa Lopez: Build fee', '2026-12-20', '2026-12-20', 'SAVED'])
  assert.equal(wave.products[0].incomeAccountId, 'A1')
  assert.deepEqual([made.title, made.subhead], ['Invoice 1', 'Zelle memo: Invoice 1'])
  assert.match(made.memo, /^>>> WRITE THIS IN YOUR ZELLE MEMO: Invoice 1 <<</)
  assert.match(made.memo, /Reference: \S+\/build$/)
  assert.match(made.memo, /Terms of Service \(.+ 20\d\d\): https:\/\/tabli\.website\/terms/)
  assert.match(made.memo, /Tabli owns the website’s design and code/)
  assert.doesNotMatch(made.memo, /does not include/)

  assert.equal((await post(`/leads/${id}/wave/2027-01/send`)).status, 404)
  assert.equal((await post(`/leads/${id}/wave/build/send`)).status, 200)
  // It's our own email, with the invoice's link and how to pay, and Wave is told it went out.
  const mail = api.outbox.at(-1)
  assert.deepEqual([mail.to, mail.subject], ['maria@casa.example', 'Invoice 1 from Tabli: $500, due December 20, 2026'])
  for (const part of ['https://next.waveapps.com/1', 'https://tabli.website/pay', 'Write “Invoice 1” in the Zelle memo', 'Hi Maria', 'Casa Lopez', 'Build fee', 'non-refundable']) assert.ok(mail.text.includes(part), part)
  assert.match(mail.html, /<h1[^>]*>Invoice 1</)
  assert.deepEqual(wave.sent, [{ invoiceId: 'I1', sendMethod: 'SHARED_LINK' }])
  const { waveInvoices } = await record(id)
  assert.equal(waveInvoices.build.url, 'https://next.waveapps.com/1')
  assert.ok(waveInvoices.build.sentAt)

  // The next one uses the same Wave customer and product.
  assert.equal((await post(`/leads/${id}/wave/2027-01`, { label: 'Monthly', amount: 40, due: '2027-01-01' })).status, 201)
  assert.deepEqual([wave.customers.length, wave.products.length, wave.invoices.length], [1, 1, 2])
})

test('if Wave’s answer is lost, trying again finds the invoice instead of making another', async () => {
  const id = await client({ email: 'other@casa.example' })
  wave.lose = true
  const before = wave.invoices.length
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 502)
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 201)
  assert.equal(wave.invoices.length, before + 1)
  assert.equal((await api.admin('DELETE', `/leads/${id}/wave/build`)).status, 200)
  assert.deepEqual((await record(id)).waveInvoices, {})
})

test('what Wave refuses is passed on, and wrong requests never reach it', async () => {
  const id = await client({ email: '' })
  wave.fail = 'Due date is wrong.'
  assert.match((await post(`/leads/${id}/wave/build`, BUILD)).body.error, /Due date is wrong/)
  wave.fail = null
  // An invoice whose number couldn't be put at the top still counts.
  wave.noPatch = true
  assert.equal((await post(`/leads/${id}/wave/2026-12`, { label: 'Monthly', amount: 40, due: '2026-12-01' })).status, 201)
  wave.noPatch = false
  const before = wave.invoices.length
  for (const bad of [{}, { ...BUILD, amount: 0 }, { ...BUILD, amount: 1.5 }, { ...BUILD, due: 'soon' }]) assert.equal((await post(`/leads/${id}/wave/build`, bad)).status, 400)
  assert.equal((await post(`/leads/${id}/wave/nonsense`, BUILD)).status, 404)
  assert.equal((await post(`/leads/${id}/wave/TB-AAAAAA`)).status, 409)
  await api.admin('PUT', `/leads/${id}/invoices/build`, { status: 'paid', paidOn: '2026-12-21' })
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 409)
  assert.equal(wave.invoices.length, before)
  // Without an email address there's still a link to copy.
  assert.equal((await post(`/leads/${id}/wave/2027-01`, { label: 'Monthly', amount: 40, due: '2027-01-01' })).status, 201)
  assert.equal((await post(`/leads/${id}/wave/2027-01/send`)).status, 400)
})

test('emailing an order’s invoice moves the order on, and customers only ever see its number and link', async () => {
  await api.admin('PUT', '/settings', { plans: PLANS, payment: { zelle: '(323) 555-0100', zelleName: 'Tabli' } })
  const b = await signUp(api, 'ana@taco.example')
  const order = await b.call('POST', '/api/portal/orders', { plan: 'Standard', oneTime: 500, monthly: 40, agree: true, agreeOffline: true, design: 'Modern', phone: '(323) 555-0100' })
  assert.equal(order.status, 201)
  const { id, orders } = (await api.admin('GET', '/leads')).body.leads.find((l) => l.email === 'ana@taco.example')
  assert.equal((await post(`/leads/${id}/wave/${orders[0].id}`)).status, 201)
  assert.match(wave.invoices.at(-1).memo, /Zelle to \(323\) 555-0100/)
  assert.equal((await record(id)).orders[0].status, 'awaiting_invoice')
  const seen = async () => (await b.call('GET', '/api/portal')).body
  assert.deepEqual((await seen()).client.waveInvoices, {}) // not sent yet
  assert.equal((await b.call('GET', `/api/portal/invoices/${orders[0].id}/pdf`)).status, 404)
  assert.equal((await post(`/leads/${id}/wave/${orders[0].id}/send`)).status, 200)
  const after = (await record(id)).orders[0]
  assert.match(after.termsDate, /20\d\d$/)
  assert.deepEqual([after.status, after.invoiceNumber], ['awaiting_payment', wave.invoices.at(-1).invoiceNumber])
  const { number, url } = (await record(id)).waveInvoices[orders[0].id]
  const { waveInvoices, ...rest } = (await seen()).client
  assert.deepEqual(waveInvoices, { [orders[0].id]: { key: orders[0].id, number, url } })
  assert.ok(!/wave/i.test(JSON.stringify(rest)))
})

test('with several businesses you choose one', async () => {
  wave.businesses.push({ id: 'B2', name: 'Test', isPersonal: false })
  const id = await client({ email: 'third@casa.example' })
  assert.match((await post(`/leads/${id}/wave/build`, BUILD)).body.error, /Choose which/)
  assert.equal((await api.admin('PUT', '/wave', { businessId: 'nope' })).status, 400)
  assert.deepEqual((await api.admin('PUT', '/wave', { businessId: 'B2' })).body.businessId, 'B2')
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 201)
  assert.equal(wave.invoices.at(-1).businessId, 'B2')
  assert.equal((await post(`/leads/${id}/wave/build/send`)).status, 200)
})

test('an invoice for the Basic plan says what it leaves out', async () => {
  const id = await client({ email: 'basic@casa.example', plan: 'Basic' })
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 201)
  assert.match(wave.invoices.at(-1).memo, /- The Basic plan does not include shopping carts, checkout or online payment processing\./)
})

test('clients on the original terms are never told Tabli owns their website', async () => {
  const id = await client({ email: 'first@casa.example' })
  await api.admin('PATCH', `/leads/${id}`, { managed: false })
  assert.equal((await post(`/leads/${id}/wave/build`, BUILD)).status, 201)
  const { memo } = wave.invoices.at(-1)
  assert.match(memo, /\/terms/)
  assert.doesNotMatch(memo, /Tabli owns|goes offline/)
  assert.match(memo, /you agreed to when you became a client still apply/)
})

test('websites have their own names', async () => {
  const id = await client()
  const { body } = await post(`/leads/${id}/websites`, { siteName: ' Lopez  Bar ', plan: 'Basic', buildFee: 300, monthlyFee: 30 })
  assert.equal((await record(body.id)).siteName, 'Lopez Bar')
  assert.equal((await api.admin('PATCH', `/leads/${body.id}`, { siteName: 'x'.repeat(121) })).status, 400)
  assert.equal((await post('/leads', { business: 'Only a Business' })).status, 201)
  assert.equal((await post('/leads', { name: ' ', business: ' ' })).status, 400)
})

test('a client can get the PDF of their own invoices, without seeing how Wave is set up', async () => {
  process.env.WAVE_TOKEN = 'good'
  wave.fail = null
  const ana = await signUp(api, 'pdf@example.com')
  const bo = await signUp(api, 'nosy@example.com')
  const { id } = (await api.admin('GET', '/leads')).body.leads.find((l) => l.email === 'pdf@example.com')
  await api.admin('PATCH', `/leads/${id}`, { status: 'won', plan: 'Standard', buildFee: 500, monthlyFee: 40 })
  assert.equal((await ana.call('GET', '/api/portal/invoices/build/pdf')).status, 404) // not made yet
  const { number, url } = (await post(`/leads/${id}/wave/build`, BUILD)).body
  const { client } = (await ana.call('GET', '/api/portal')).body
  assert.deepEqual(client.waveInvoices, { build: { key: 'build', number, url } })
  const get = (b, key = 'build') => fetch(`${api.base}/api/portal/invoices/${key}/pdf?website=${id}`, { headers: { cookie: [...b.jar].map(([n, c]) => `${n}=${c.value}`).join('; ') } })
  const res = await get(ana)
  assert.equal(res.headers.get('content-type'), 'application/pdf')
  assert.match(await res.text(), /^%PDF-/)
  assert.equal(wave.pdfAuth, undefined) // your token never leaves for the file's address
  assert.equal((await get(bo)).status, 404)
  assert.equal((await get(ana, 'constructor')).status, 404)
  assert.equal((await fetch(`${api.base}/api/portal/invoices/build/pdf`)).status, 401)
  wave.noPdf = true
  const failed = await get(ana)
  assert.equal(failed.status, 502)
  assert.doesNotMatch((await failed.json()).error, /Wave|token|Settings/)
  wave.noPdf = false
})
