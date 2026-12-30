import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { signUp, startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
let ana, bo, anaId, secondId
const call = (method, path, body, website = anaId, who = ana) => who.call(method, `/api/portal${path}?website=${website}`, body)
async function upload(name, folder, website) {
  const started = await call('POST', '/files', { name, size: 2, folder }, website)
  if (started.status !== 201) return started
  await fetch(api.base + started.body.upload.url, { method: 'PUT', body: 'hi' })
  return ana.call('POST', `/api/portal/files/${started.body.file.id}/done`)
}
const now = async (website = anaId) => {
  const { files, folders } = (await ana.call('GET', '/api/portal')).body
  return {
    files: files.filter((f) => f.siteId === website).map((f) => `${f.folder ? `${f.folder}/` : ''}${f.name}`).sort(),
    folders: folders.filter((f) => f.siteId === website).map((f) => f.path).sort(),
  }
}
before(async () => {
  ana = await signUp(api, 'ana@example.com')
  bo = await signUp(api, 'bo@example.com', undefined, { firstName: 'Bo', lastName: 'Li', business: 'Bikes' })
  anaId = (await api.admin('GET', '/leads')).body.leads.find((l) => l.email === 'ana@example.com').id
})

test('folders need a plan, a proper name, and to be new', async () => {
  assert.equal((await call('POST', '/folders', { path: 'Photos' })).status, 403)
  await api.admin('PATCH', `/leads/${anaId}`, { status: 'won', plan: 'Basic', monthlyFee: 30, buildFee: 300 })
  secondId = (await api.admin('POST', `/leads/${anaId}/websites`, { plan: 'Pro', buildFee: 650, monthlyFee: 50, siteName: 'Truck' })).body.id
  assert.equal((await call('POST', '/folders', { path: 'Photos' })).status, 201)
  assert.equal((await call('POST', '/folders', { path: 'photos' })).status, 409)
  for (const path of [undefined, '', ' ', 'a//b', '/a', 7, 'x'.repeat(101), Array(11).fill('a').join('/')]) assert.equal((await call('POST', '/folders', { path })).status, 400, String(path))
  assert.equal((await call('POST', '/folders', { path: 'Photos' }, secondId)).status, 201) // each website has its own
})

test('uploading a folder keeps its folders', async () => {
  await upload('a.jpg', 'Photos/Summer')
  await upload('b.jpg', 'Photos')
  await upload('c.pdf')
  await upload('truck.jpg', 'Photos', secondId)
  assert.equal((await upload('d.jpg', 'a//b')).status, 400)
  assert.deepEqual(await now(), { files: ['Photos/Summer/a.jpg', 'Photos/b.jpg', 'c.pdf'], folders: ['Photos'] })
})

test('renaming or moving a folder takes everything in it, and leaves other websites alone', async () => {
  await call('POST', '/folders', { path: 'Photographs' }) // starts with the same letters, but isn't inside Photo...
  assert.equal((await call('PATCH', '/folders', { path: 'Photos', to: 'Photographs' })).status, 409)
  assert.equal((await call('PATCH', '/folders', { path: 'Photos', to: 'Photos/In itself' })).status, 400)
  assert.equal((await call('PATCH', '/folders', { path: 'Nope', to: 'Yes' })).status, 404)
  assert.equal((await call('PATCH', '/folders', { path: 'Photos', to: 'photos' })).status, 200) // only its capitals
  assert.equal((await call('PATCH', '/folders', { path: 'photos', to: 'Brand/Pictures' })).status, 200)
  assert.deepEqual(await now(), { files: ['Brand/Pictures/Summer/a.jpg', 'Brand/Pictures/b.jpg', 'c.pdf'], folders: ['Brand/Pictures', 'Photographs'] })
  assert.deepEqual(await now(secondId), { files: ['Photos/truck.jpg'], folders: ['Photos'] })
})

test('a file can be renamed and moved, only by its owner, and keeps its type', async () => {
  const { id } = (await ana.call('GET', '/api/portal')).body.files.find((f) => f.name === 'c.pdf')
  assert.equal((await call('PATCH', `/files/${id}`, { name: 'c.jpg' })).status, 400)
  assert.equal((await call('PATCH', `/files/${id}`, { name: ' ' })).status, 400)
  const boId = (await bo.call('GET', '/api/portal')).body.client.id
  assert.equal((await call('PATCH', `/files/${id}`, { name: 'x.pdf' }, boId, bo)).status, 404)
  assert.equal((await call('PATCH', '/folders', { path: 'Brand', to: 'Mine' }, anaId, bo)).status, 404)
  assert.equal((await call('PATCH', `/files/${id}`, { name: 'Menu.pdf', folder: 'Brand' })).status, 200)
  assert.ok((await now()).files.includes('Brand/Menu.pdf'))
  await call('PATCH', `/files/${id}`, { folder: '' })
  assert.ok((await now()).files.includes('Menu.pdf'))
})

test('deleting a folder deletes what’s in it, and nothing else', async () => {
  assert.equal((await call('POST', '/folders/delete', { path: '' })).status, 400)
  assert.equal((await call('POST', '/folders/delete', { path: 'Brand' })).status, 200)
  assert.deepEqual(await now(), { files: ['Menu.pdf'], folders: ['Photographs'] })
  assert.deepEqual(await now(secondId), { files: ['Photos/truck.jpg'], folders: ['Photos'] })
})

test('many uploads at once are all kept', async () => {
  const names = Array.from({ length: 25 }, (_, i) => `together ${i}.txt`)
  const sent = await Promise.all(names.flatMap((name) => [upload(name, 'Together'), ana.call('GET', '/api/portal')]))
  assert.ok(sent.every((r) => r.status === 200), JSON.stringify(sent.filter((r) => r.status !== 200).map((r) => r.body)))
  assert.equal((await now()).files.filter((f) => f.startsWith('Together/')).length, 25)
})
