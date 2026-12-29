import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'settings-'))
process.env.LEADS_FILE = join(dir, 'leads.jsonl')
process.env.ACCOUNTS_FILE = join(dir, 'accounts.json')
process.env.PORTAL_FILE = join(dir, 'portal.json')
process.env.FILES_DIR = join(dir, 'uploads')
process.env.SETTINGS_FILE = join(dir, 'settings.json')
process.env.ADMIN_PASSWORD = 'correct horse battery staple'
delete process.env.LEADS_TABLE
delete process.env.SETTINGS_TABLE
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

const valid = {
  plans: [
    { name: 'Basic', for: 'Get online', build: { was: 500, now: 300 }, monthly: { now: 30 }, updatesPerMonth: 1, features: ['5 pages', ' ', 'Hosting'] },
    { name: 'Pro', for: 'Everything', build: { now: 650 }, monthly: { was: 80, now: 50 }, updatesPerMonth: 2, featured: 'Most popular', features: [] },
  ],
  pricingPromo: 'Founding pricing',
  pricingNote: 'No contracts',
  payment: { zelle: '(323) 703-9533', zelleName: '' },
}
const put = (body, key = process.env.ADMIN_PASSWORD) =>
  fetch(`${base}/api/admin/settings`, { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-key': key }, body: JSON.stringify(body) })
const read = async () => (await (await fetch(`${base}/api/settings`)).json()).settings

test('before anything is saved, the website gets null and uses its defaults', async () => {
  assert.equal(await read(), null)
})

test('saving needs the admin password', async () => {
  assert.equal((await put(valid, 'wrong')).status, 401)
  assert.equal(await read(), null)
})

test('saved settings are what the website reads, tidied up', async () => {
  assert.equal((await put(valid)).status, 200)
  const s = await read()
  assert.deepEqual(s.plans[0].features, ['5 pages', 'Hosting'])
  assert.deepEqual(s.plans[0].monthly, { now: 30 })
  assert.equal(s.plans[1].featured, 'Most popular')
  assert.equal(s.plans[0].featured, undefined)
  assert.equal(s.payment.zelleName, null)
})

test('bad settings are refused with a message, and nothing changes', async () => {
  const before = await read()
  for (const body of [
    { ...valid, plans: [] },
    { ...valid, plans: [{ ...valid.plans[0], name: '' }] },
    { ...valid, plans: [valid.plans[0], { ...valid.plans[1], name: 'basic' }] },
    { ...valid, plans: [{ ...valid.plans[0], build: { now: 12.5 } }] },
    { ...valid, plans: [{ ...valid.plans[0], monthly: { now: -1 } }] },
    { ...valid, plans: [{ ...valid.plans[0], updatesPerMonth: 'two' }] },
    { ...valid, plans: [{ ...valid.plans[0], features: Array(13).fill('x') }] },
    { ...valid, payment: { zelle: '' } },
    { ...valid, payment: { zelle: 'pay@tabli.website' } },
  ]) {
    const res = await put(body)
    assert.equal(res.status, 400)
    assert.ok((await res.json()).error)
  }
  assert.deepEqual(await read(), before)
})
