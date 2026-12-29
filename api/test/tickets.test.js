import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'tickets-'))
process.env.LEADS_FILE = join(dir, 'leads.jsonl')
process.env.ACCOUNTS_FILE = join(dir, 'accounts.json')
process.env.PORTAL_FILE = join(dir, 'portal.json')
process.env.FILES_DIR = join(dir, 'uploads')
process.env.TICKETS_FILE = join(dir, 'tickets.jsonl')
process.env.ADMIN_PASSWORD = 'correct horse battery staple'
delete process.env.LEADS_TABLE
delete process.env.TICKETS_TABLE
const { app } = await import('../src/app.js')

let server
let base
let leadId
// Start the server, then add one client for the tickets to belong to.
before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`
      resolve()
    })
  })
  await fetch(`${base}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Ana', business: 'Taco Spot', phone: '(323) 555-0142', email: 'ana@example.com', message: 'Hi' }),
  })
  leadId = (await (await admin('/leads')).json()).leads[0].id
})
after(async () => {
  server.close()
  await rm(dir, { recursive: true, force: true })
})

const admin = (path, { key = process.env.ADMIN_PASSWORD, body, ...opts } = {}) =>
  fetch(`${base}/api/admin${path}`, {
    ...opts,
    headers: { 'content-type': 'application/json', 'x-admin-key': key },
    body: body && JSON.stringify(body),
  })
const tickets = async () => (await (await admin('/tickets')).json()).tickets

test('tickets need the admin password', async () => {
  assert.equal((await admin('/tickets', { key: 'nope' })).status, 401)
  assert.equal((await admin('/tickets', { key: 'nope', method: 'POST', body: { leadId, subject: 'x' } })).status, 401)
})

test('a ticket is opened with the client’s first message', async () => {
  const res = await admin('/tickets', { method: 'POST', body: { leadId, kind: 'update', subject: 'New hours', text: 'We close at 9 now' } })
  assert.equal(res.status, 201)
  const { ticket } = await res.json()
  assert.equal(ticket.status, 'open')
  assert.equal(ticket.messages.length, 1)
  assert.equal(ticket.messages[0].from, 'client')
})

test('your reply waits on the client; their reply reopens it', async () => {
  const [t] = await tickets()
  const reply = await admin(`/tickets/${t.id}/messages`, { method: 'POST', body: { text: 'Done, take a look!' } })
  assert.equal(reply.status, 201)
  assert.equal((await reply.json()).ticket.status, 'waiting')

  const theirs = await admin(`/tickets/${t.id}/messages`, { method: 'POST', body: { from: 'client', text: 'One more tweak' } })
  const after = (await theirs.json()).ticket
  assert.equal(after.status, 'open')
  assert.deepEqual(
    after.messages.map((m) => m.from),
    ['client', 'team', 'client'],
  )
})

test('closing records when; reopening clears it', async () => {
  const [t] = await tickets()
  const closed = (await (await admin(`/tickets/${t.id}`, { method: 'PATCH', body: { status: 'closed' } })).json()).ticket
  assert.equal(closed.status, 'closed')
  assert.ok(closed.closedAt)
  const reopened = (await (await admin(`/tickets/${t.id}`, { method: 'PATCH', body: { status: 'open' } })).json()).ticket
  assert.equal(reopened.closedAt, undefined)
})

test('bad input is refused with a message', async () => {
  const [t] = await tickets()
  for (const [path, opts] of [
    ['/tickets', { method: 'POST', body: { leadId, subject: '' } }],
    ['/tickets', { method: 'POST', body: { leadId, subject: 'x', kind: 'party' } }],
    ['/tickets', { method: 'POST', body: { subject: 'x' } }],
    [`/tickets/${t.id}`, { method: 'PATCH', body: { status: 'maybe' } }],
    [`/tickets/${t.id}`, { method: 'PATCH', body: {} }],
    [`/tickets/${t.id}/messages`, { method: 'POST', body: { text: ' ' } }],
    [`/tickets/${t.id}/messages`, { method: 'POST', body: { text: 'hi', from: 'robot' } }],
  ]) {
    const res = await admin(path, opts)
    assert.equal(res.status, 400, `${opts.method} ${path} ${JSON.stringify(opts.body)}`)
  }
  assert.equal((await admin('/tickets', { method: 'POST', body: { leadId: 'nope', subject: 'x' } })).status, 404)
  assert.equal((await admin('/tickets/nope', { method: 'PATCH', body: { status: 'closed' } })).status, 404)
})

test('deleting a client deletes their tickets', async () => {
  assert.equal((await tickets()).length, 1)
  assert.equal((await admin(`/leads/${leadId}`, { method: 'DELETE' })).status, 200)
  assert.equal((await tickets()).length, 0)
})
