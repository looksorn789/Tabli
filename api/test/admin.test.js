import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'admin-'))
process.env.LEADS_FILE = join(dir, 'leads.jsonl')
process.env.ACCOUNTS_FILE = join(dir, 'accounts.json')
process.env.PORTAL_FILE = join(dir, 'portal.json')
process.env.FILES_DIR = join(dir, 'uploads')
process.env.ADMIN_PASSWORD = 'correct horse battery staple'
delete process.env.LEADS_TABLE
const { app } = await import('../src/app.js')

let server
let base
before(
  () =>
    new Promise((resolve) => {
      server = app.listen(0, () => {
        base = `http://127.0.0.1:${server.address().port}`
        resolve()
      })
    }),
)
after(async () => {
  server.close()
  await rm(dir, { recursive: true, force: true })
})

const admin = (path, { key = process.env.ADMIN_PASSWORD, ...opts } = {}) =>
  fetch(`${base}/api/admin${path}`, {
    ...opts,
    headers: { 'content-type': 'application/json', 'x-admin-key': key },
  })
const submit = (business) =>
  fetch(`${base}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Ana', business, phone: '(323) 555-0142', email: 'ana@example.com', message: 'Hi' }),
  })

test('the leads list needs the right password', async () => {
  assert.equal((await admin('/leads', { key: '' })).status, 401)
  assert.equal((await admin('/leads', { key: 'guess' })).status, 401)
  const res = await admin('/leads')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
})

test('a submitted form appears on the admin page, newest first, as New', async () => {
  await submit('First Cafe')
  await new Promise((r) => setTimeout(r, 5))
  await submit('Second Cafe')
  const { leads } = await (await admin('/leads')).json()
  assert.deepEqual(
    leads.map((l) => l.business),
    ['Second Cafe', 'First Cafe'],
  )
  assert.ok(leads.every((l) => l.status === 'new'))
})

test('a lead can be moved to another status', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[1].id
  const res = await admin(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'contacted' }) })
  assert.equal(res.status, 200)
  const after = (await (await admin('/leads')).json()).leads
  assert.equal(after.find((l) => l.id === id).status, 'contacted')
  assert.equal(after.length, 2)
})

test('winning a client records the date and fees; cancelling keeps the win date', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const patch = (body) => admin(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  const get = async () => (await (await admin('/leads')).json()).leads.find((l) => l.id === id)

  assert.equal((await patch({ status: 'won', plan: 'Standard', buildFee: 500, monthlyFee: 40 })).status, 200)
  const won = await get()
  assert.equal(won.status, 'won')
  assert.equal(won.plan, 'Standard')
  assert.equal(won.buildFee, 500)
  assert.equal(won.monthlyFee, 40)
  assert.ok(won.wonAt)

  await patch({ status: 'cancelled' })
  const cancelled = await get()
  assert.ok(cancelled.cancelledAt)
  assert.equal(cancelled.wonAt, won.wonAt)

  await patch({ status: 'won' })
  const back = await get()
  assert.equal(back.wonAt, won.wonAt)
  assert.equal(back.cancelledAt, undefined)
})

test('fee and plan changes are checked', async () => {
  const { leads } = await (await admin('/leads')).json()
  const patch = (body) => admin(`/leads/${leads[0].id}`, { method: 'PATCH', body: JSON.stringify(body) })
  assert.equal((await patch({ buildFee: -1 })).status, 400)
  assert.equal((await patch({ monthlyFee: 12.5 })).status, 400)
  assert.equal((await patch({ monthlyFee: '40' })).status, 400)
  assert.equal((await patch({ plan: 'x'.repeat(41) })).status, 400)
  assert.equal((await patch({})).status, 400)
})

test('a follow-up date can be set and cleared', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const patch = (body) => admin(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  const get = async () => (await (await admin('/leads')).json()).leads.find((l) => l.id === id)
  assert.equal((await patch({ followUpOn: '2027-01-15' })).status, 200)
  assert.equal((await get()).followUpOn, '2027-01-15')
  assert.equal((await patch({ followUpOn: '' })).status, 200)
  assert.equal((await get()).followUpOn, undefined)
  assert.equal((await patch({ followUpOn: 'next tuesday' })).status, 400)
})

test('live status moves are kept in order, newest last', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const move = (body) => admin(`/leads/${id}/progress`, { method: 'POST', body: JSON.stringify(body) })
  assert.equal((await move({ stage: 'building' })).status, 201)
  assert.equal((await move({ stage: 'review', note: 'Have a look at the preview link' })).status, 201)
  const lead = (await (await admin('/leads')).json()).leads.find((l) => l.id === id)
  assert.deepEqual(
    lead.progress.map((p) => p.stage),
    ['building', 'review'],
  )
  assert.equal(lead.progress[1].note, 'Have a look at the preview link')
  // The stage it's already at isn't a new step; only its note changes.
  const [, before] = lead.progress
  assert.equal((await move({ stage: 'review' })).status, 201)
  assert.equal((await move({ stage: 'review', note: 'The new link works' })).status, 201)
  const { progress } = (await (await admin('/leads')).json()).leads.find((l) => l.id === id)
  assert.deepEqual(progress.slice(1), [{ ...before, note: 'The new link works' }])
  assert.equal((await move({ stage: 'partying' })).status, 400)
  assert.equal((await move({ stage: 'live', note: 'x'.repeat(1001) })).status, 400)
  assert.equal((await admin('/leads/nope/progress', { method: 'POST', body: JSON.stringify({ stage: 'live' }) })).status, 404)
})

test('website status can be set and cleared', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const patch = (body) => admin(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  assert.equal((await patch({ siteStatus: 'live' })).status, 200)
  assert.equal((await (await admin('/leads')).json()).leads.find((l) => l.id === id).siteStatus, 'live')
  assert.equal((await patch({ siteStatus: '' })).status, 200)
  assert.equal((await (await admin('/leads')).json()).leads.find((l) => l.id === id).siteStatus, undefined)
  assert.equal((await patch({ siteStatus: 'on fire' })).status, 400)
})

test('contact details, domain and launch date can be edited, and are checked', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const patch = (body) => admin(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  const ok = await patch({ name: 'Ana B', business: 'New Cafe', phone: '(323) 555-0199', email: 'NEW@Example.com', domain: 'NewCafe.com', launchedOn: '2027-02-01' })
  assert.equal(ok.status, 200)
  const lead = (await (await admin('/leads')).json()).leads.find((l) => l.id === id)
  assert.equal(lead.business, 'New Cafe')
  assert.equal(lead.email, 'new@example.com')
  assert.equal(lead.domain, 'newcafe.com')
  assert.equal(lead.launchedOn, '2027-02-01')
  assert.equal((await patch({ email: 'nope' })).status, 400)
  assert.equal((await patch({ phone: '12' })).status, 400)
  assert.equal((await patch({ business: 'x'.repeat(121) })).status, 400)
  assert.equal((await patch({ launchedOn: 'soon' })).status, 400)
})

test('the client-since date can be corrected, also together with a status change', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const patch = (body) => admin(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(body) })
  const get = async () => (await (await admin('/leads')).json()).leads.find((l) => l.id === id)
  assert.equal((await patch({ status: 'won', wonOn: '2026-06-15' })).status, 200)
  assert.equal((await get()).wonAt, '2026-06-15T12:00:00.000Z')
  assert.equal((await patch({ status: 'cancelled', cancelledOn: '2026-11-30' })).status, 200)
  assert.equal((await get()).cancelledAt, '2026-11-30T12:00:00.000Z')
  assert.equal((await patch({ wonOn: 'june' })).status, 400)
})

test('invoices can be marked paid, voided and reopened', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const put = (inv, body) => admin(`/leads/${id}/invoices/${inv}`, { method: 'PUT', body: JSON.stringify(body) })
  const payments = async () => (await (await admin('/leads')).json()).leads.find((l) => l.id === id).payments

  assert.equal((await put('build', { status: 'paid', paidOn: '2027-01-03', ref: 'Zelle 123' })).status, 200)
  assert.equal((await put('2027-02', { status: 'void', ref: 'Free month' })).status, 200)
  let p = await payments()
  assert.deepEqual(p.build, { status: 'paid', paidOn: '2027-01-03', ref: 'Zelle 123' })
  assert.equal(p['2027-02'].status, 'void')

  assert.equal((await put('build', { status: 'open' })).status, 200)
  p = await payments()
  assert.equal(p.build, undefined)

  assert.equal((await put('2027-13', { status: 'void' })).status, 400)
  assert.equal((await put('build', { status: 'paid' })).status, 400)
  assert.equal((await put('build', { status: 'maybe' })).status, 400)
  assert.equal((await admin('/leads/nope/invoices/build', { method: 'PUT', body: JSON.stringify({ status: 'void' }) })).status, 404)
})

test('notes can be added and removed; leads can be deleted', async () => {
  const { leads } = await (await admin('/leads')).json()
  const id = leads[0].id
  const added = await admin(`/leads/${id}/notes`, { method: 'POST', body: JSON.stringify({ text: 'Called, wants a call back Friday' }) })
  assert.equal(added.status, 201)
  const { note } = await added.json()
  assert.equal((await admin(`/leads/${id}/notes`, { method: 'POST', body: JSON.stringify({ text: '' }) })).status, 400)
  assert.equal((await admin(`/leads/${id}/notes/${note.id}`, { method: 'DELETE' })).status, 200)
  assert.equal((await admin(`/leads/${id}/notes/${note.id}`, { method: 'DELETE' })).status, 404)

  const before = (await (await admin('/leads')).json()).leads.length
  await submit('Spam Co')
  const spam = (await (await admin('/leads')).json()).leads.find((l) => l.business === 'Spam Co')
  assert.equal((await admin(`/leads/${spam.id}`, { method: 'DELETE' })).status, 200)
  assert.equal((await (await admin('/leads')).json()).leads.length, before)
  assert.equal((await admin(`/leads/${spam.id}`, { method: 'DELETE' })).status, 404)
})

test('status changes are checked', async () => {
  const { leads } = await (await admin('/leads')).json()
  const bad = await admin(`/leads/${leads[0].id}`, { method: 'PATCH', body: JSON.stringify({ status: 'maybe' }) })
  assert.equal(bad.status, 400)
  const missing = await admin('/leads/no-such-id', { method: 'PATCH', body: JSON.stringify({ status: 'won' }) })
  assert.equal(missing.status, 404)
  const noKey = await admin(`/leads/${leads[0].id}`, { key: '', method: 'PATCH', body: JSON.stringify({ status: 'won' }) })
  assert.equal(noKey.status, 401)
})
