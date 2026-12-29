import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'leads-'))
process.env.LEADS_FILE = join(dir, 'leads.jsonl')
process.env.ACCOUNTS_FILE = join(dir, 'accounts.json')
process.env.PORTAL_FILE = join(dir, 'portal.json')
process.env.FILES_DIR = join(dir, 'uploads')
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

const post = (body) =>
  fetch(`${base}/api/leads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
const saved = async () =>
  (await readFile(process.env.LEADS_FILE, 'utf8').catch(() => ''))
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))

const valid = {
  plan: 'Standard',
  name: 'Ana',
  business: 'Taco Spot',
  phone: '(323) 555-0142',
  email: 'ana@example.com',
  message: 'A new site',
}

test('bot submissions are accepted but not saved', async () => {
  const res = await post({ ...valid, nickname: 'x' })
  assert.equal(res.status, 201)
  assert.equal((await saved()).length, 0)
})

test('a valid request is saved, trimmed, with an id and date', async () => {
  const res = await post({ ...valid, name: ' Ana ', business: ' Taco\n Spot ', email: 'Ana@Example.com', website: '' })
  assert.equal(res.status, 201)
  const [lead] = await saved()
  assert.equal(lead.name, 'Ana')
  assert.equal(lead.business, 'Taco Spot')
  assert.equal(lead.plan, 'Standard')
  assert.equal(lead.phone, '(323) 555-0142')
  assert.equal(lead.email, 'ana@example.com')
  assert.ok(lead.id && lead.createdAt)
})

test('no plan chosen is fine', async () => {
  const res = await post({ ...valid, plan: '' })
  assert.equal(res.status, 201)
})

test('missing or invalid fields get a message the form can show', async () => {
  for (const body of [
    { ...valid, name: '' },
    { ...valid, business: 'x'.repeat(121) },
    { ...valid, phone: '' },
    { ...valid, phone: 'call me' },
    { ...valid, phone: '12-34' },
    { ...valid, email: 'not-an-email' },
    { ...valid, message: '' },
    { ...valid, message: 'x'.repeat(2001) },
    { ...valid, plan: 'x'.repeat(41) },
  ]) {
    const res = await post(body)
    assert.equal(res.status, 400)
    assert.ok((await res.json()).error)
  }
})

test('broken JSON and unknown routes answer in JSON', async () => {
  const bad = await post('{not json')
  assert.equal(bad.status, 400)
  assert.equal((await bad.json()).error, 'Invalid request.')

  const missing = await fetch(`${base}/api/nope`)
  assert.equal(missing.status, 404)
  assert.ok((await missing.json()).error)
})

test('an enquiry without a business name is fine', async () => {
  assert.equal((await post({ ...valid, business: '' })).status, 201)
})

test('each enquiry emails you every detail', async () => {
  const { outbox } = await import('../src/notify.js')
  await post({ ...valid, name: 'Maria <b>Lopez</b>', business: '', email: 'maria@casa.example', message: 'READY TO START\n\nI need a menu & photos.' })
  const mail = outbox.at(-1)
  assert.match(mail.subject, /^Ready to start: /)
  assert.equal(mail.replyTo, 'maria@casa.example')
  for (const part of ['I need a menu & photos.', '(323) 555-0142', 'maria@casa.example', 'Not given', 'this is the first time', '/admin#leads/all/']) assert.ok(mail.text.includes(part), part)
  assert.ok(!mail.html.includes('<b>Lopez'), 'what they typed is never HTML')

  await post({ ...valid, email: 'maria@casa.example' })
  assert.match(outbox.at(-1).subject, /^New enquiry: Taco Spot \(Standard\)/)
  assert.match(outbox.at(-1).text, /Yes, once/)
})
