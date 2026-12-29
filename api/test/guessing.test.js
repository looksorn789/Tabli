import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
const enter = async (key) => (await fetch(`${api.base}/api/admin/leads`, { headers: { 'x-admin-key': key } })).status

test('too many wrong admin passwords lock the admin for a while', async () => {
  for (let i = 0; i < 29; i++) assert.equal(await enter(`guess ${i}`), 401)
  assert.equal(await enter(''), 401) // not a guess, so it doesn't count
  assert.equal(await enter(process.env.ADMIN_PASSWORD), 200)
  assert.equal(await enter('one more'), 401)
  assert.equal(await enter(process.env.ADMIN_PASSWORD), 429)
})
