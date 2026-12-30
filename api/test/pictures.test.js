import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { signUp, startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
let ana, bo, anaId, secondId
const lead = async (id) => (await api.admin('GET', '/leads')).body.leads.find((l) => l.id === id || l.email === id)
before(async () => {
  ana = await signUp(api, 'ana@example.com')
  bo = await signUp(api, 'bo@example.com', undefined, { firstName: 'Bo', lastName: 'Li', business: 'Bikes' })
  anaId = (await lead('ana@example.com')).id
})
const put = (url, body) => fetch(api.base + url, { method: 'PUT', body, headers: { 'content-type': 'image/jpeg' } })
const picture = (text) => ({ name: 'page.jpg', size: text.length })
const shown = async (url) => (await fetch(api.base + url)).text()
const kept = (id) => readdir(join(process.env.FILES_DIR, 'files', id)).catch(() => [])
async function add(text, website = anaId) {
  const { file, upload } = (await api.admin('POST', `/leads/${website}/pictures`, picture(text))).body
  await put(upload.url, text)
  assert.equal((await api.admin('POST', `/leads/${website}/pictures/${file.id}/done`)).status, 200)
  return file.id
}
const seen = async (client = ana, query = '') => Promise.all((await client.call('GET', `/api/portal/pictures${query}`)).body.pictures.map((p) => shown(p.url)))
const arrange = (ids, website = anaId) => api.admin('PUT', `/leads/${website}/pictures`, { ids })
let one, two

test('only you can add them, and only ordinary pictures', async () => {
  await api.admin('PATCH', `/leads/${anaId}`, { status: 'won', plan: 'Basic', monthlyFee: 30, buildFee: 300 })
  for (const bad of [{ name: 'a.svg', size: 5 }, { name: 'a.pdf', size: 5 }, { name: 'a.jpg', size: 6 * 1024 * 1024 }]) {
    assert.equal((await api.admin('POST', `/leads/${anaId}/pictures`, bad)).status, 400, bad.name)
  }
  for (const method of ['POST', 'PUT']) assert.equal((await ana.call(method, '/api/portal/pictures', picture('one'))).status, 404)
  assert.equal((await api.admin('POST', '/leads/nobody/pictures', picture('one'))).status, 404)
  assert.equal((await arrange([], 'nobody')).status, 404)
})

test('they show for the client and you, in order, and aren’t listed with their files', async () => {
  one = await add('one')
  const { file, upload } = (await api.admin('POST', `/leads/${anaId}/pictures`, picture('two'))).body
  two = file.id
  assert.equal((await api.admin('POST', `/leads/${anaId}/pictures/${two}/done`)).status, 409) // not uploaded yet
  assert.deepEqual(await seen(), ['one'])
  await put(upload.url, 'two')
  for (let i = 0; i < 2; i++) assert.equal((await api.admin('POST', `/leads/${anaId}/pictures/${two}/done`)).status, 200) // asking twice adds it once
  const { websites, files } = (await ana.call('GET', '/api/portal')).body
  assert.deepEqual(websites[0].pictures, [one, two])
  assert.deepEqual(files, [])
  assert.deepEqual(await seen(), ['one', 'two'])
  assert.deepEqual((await api.admin('GET', `/leads/${anaId}/pictures`)).body.pictures.map((p) => p.id), [one, two])
})

test('you can change their order, and the ones you leave out are deleted', async () => {
  assert.equal((await arrange([two, one])).status, 200)
  assert.deepEqual(await seen(), ['two', 'one'])
  for (const [bad, status] of [['x', 400], [undefined, 400], [[one, one], 400], [['nope'], 409]]) assert.equal((await arrange(bad)).status, status)
  assert.equal((await arrange([one])).status, 200)
  assert.deepEqual(await kept(anaId), [one])
  assert.equal((await arrange([])).status, 200)
  assert.deepEqual([await seen(), await kept(anaId)], [[], []])
})

test('a website has up to 10, and one too many isn’t kept', async () => {
  const ids = []
  for (let i = 0; i < 10; i++) ids.push(await add(`p${i}`))
  const { file, upload } = (await api.admin('POST', `/leads/${anaId}/pictures`, picture('more'))).body
  await put(upload.url, 'more')
  assert.equal((await api.admin('POST', `/leads/${anaId}/pictures/${file.id}/done`)).status, 400)
  assert.deepEqual((await kept(anaId)).sort(), ids.toSorted())
  await arrange([])
})

test('each website has its own picture, which nobody else can reach', async () => {
  secondId = (await api.admin('POST', `/leads/${anaId}/websites`, { plan: 'Pro', buildFee: 650, monthlyFee: 50, siteName: 'Truck' })).body.id
  await add('truck', secondId)
  const { websites } = (await ana.call('GET', '/api/portal')).body
  assert.deepEqual(websites.map((w) => w.pictures.length), [0, 1])
  for (const path of ['/pictures', '/preview']) {
    assert.equal((await bo.call('GET', `/api/portal${path}?website=${secondId}`)).status, 404, path)
  }
  assert.equal((await fetch(`${api.base}/api/admin/leads/${secondId}/pictures`)).status, 401)
  assert.deepEqual((await ana.call('GET', `/api/portal/preview?website=${secondId}`)).body, { ok: false }) // no address yet
})

test('one of the client’s ordinary files can’t be used as a picture', async () => {
  const { file, upload } = (await ana.call('POST', '/api/portal/files', { name: 'logo.jpg', size: 4 })).body
  await put(upload.url, 'logo')
  await ana.call('POST', `/api/portal/files/${file.id}/done`)
  assert.equal((await api.admin('POST', `/leads/${anaId}/pictures/${file.id}/done`)).status, 404)
})

test('a file belongs to the website it was uploaded for', async () => {
  const { file, upload } = (await ana.call('POST', `/api/portal/files?website=${secondId}`, { name: 'truck.jpg', size: 5 })).body
  await put(upload.url, 'truck')
  await ana.call('POST', `/api/portal/files/${file.id}/done`)
  const { files } = (await ana.call('GET', '/api/portal')).body
  assert.deepEqual(files.map((f) => [f.name, f.siteId]), [['truck.jpg', secondId], ['logo.jpg', anaId]])
  assert.equal((await bo.call('POST', `/api/portal/files?website=${secondId}`, { name: 'a.jpg', size: 5 })).status, 404)
})

test('deleting a client deletes the pictures of all their websites', async () => {
  assert.equal((await kept(secondId)).length, 1)
  assert.equal((await api.admin('DELETE', `/leads/${anaId}`)).status, 200)
  assert.deepEqual([await kept(anaId), await kept(secondId)], [[], []])
})
