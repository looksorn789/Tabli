import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
const put = (sections) => api.admin('PUT', '/sections', { sections })
const SD = { id: 's-aaaa1111', name: 'San Diego' }
const LA = { id: 's-bbbb2222', name: 'Los Angeles' }

test('your sections are saved in order, and only the admin can see them', async () => {
  assert.deepEqual((await api.admin('GET', '/sections')).body, { sections: [] })
  assert.equal((await put([SD, { ...LA, name: '  Los   Angeles ' }])).status, 200)
  assert.deepEqual((await put([LA, SD])).body.sections, [LA, SD])
  assert.deepEqual((await api.admin('GET', '/sections')).body.sections, [LA, SD])
  for (const bad of [null, [{ ...SD, name: ' ' }], [{ ...SD, name: 'x'.repeat(41) }], [{ id: 'all', name: 'X' }], [SD, SD], [SD, { ...LA, name: 'san diego' }]]) {
    assert.equal((await put(bad)).status, 400)
  }
  assert.deepEqual((await api.admin('GET', '/sections')).body.sections, [LA, SD])
  assert.equal((await fetch(`${api.base}/api/admin/sections`)).status, 401)
  assert.ok(!(await (await fetch(`${api.base}/api/settings`)).text()).includes('San Diego'))
})

test('a lead you add needs only a name, and can move between sections', async () => {
  const add = (body) => api.admin('POST', '/leads', body)
  const { status, body } = await add({ name: 'Corner Bakery', sectionId: SD.id })
  assert.equal(status, 201)
  assert.equal(api.outbox.length, 0)
  const lead = async () => (await api.admin('GET', '/leads')).body.leads.find((l) => l.id === body.id)
  const { name, email, phone, sectionId, addedByYou, status: at } = await lead()
  assert.deepEqual([name, email, phone, sectionId, addedByYou, at], ['Corner Bakery', '', '', SD.id, true, 'new'])
  for (const bad of [{}, { name: 'X', email: 'nope' }, { name: 'X', phone: '12' }, { name: 'X', sectionId: 'all' }]) assert.equal((await add(bad)).status, 400)

  assert.equal((await api.admin('PATCH', `/leads/${body.id}`, { sectionId: LA.id })).status, 200)
  assert.equal((await lead()).sectionId, LA.id)
  assert.equal((await api.admin('PATCH', `/leads/${body.id}`, { sectionId: '' })).status, 200)
  assert.equal((await lead()).sectionId, undefined)
  assert.equal((await api.admin('PATCH', `/leads/${body.id}`, { sectionId: 5 })).status, 400)
  assert.equal((await fetch(`${api.base}/api/admin/leads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"X"}' })).status, 401)
})
