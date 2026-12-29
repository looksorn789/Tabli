import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { signUp, startApi } from './helpers.js'

const api = await startApi()
after(api.stop)
let ana, bo, anaId
const lead = async (email) => (await api.admin('GET', '/leads')).body.leads.find((l) => l.email === email)
before(async () => {
  ana = await signUp(api, 'ana@example.com')
  bo = await signUp(api, 'bo@example.com', undefined, { firstName: 'Bo', lastName: 'Li', business: 'Bikes' })
  anaId = (await lead('ana@example.com')).id
})
const put = (url, body, type = 'image/png') => fetch(api.base + url, { method: 'PUT', body, headers: { 'content-type': type } })
const start = (b, name, size) => b.call('POST', '/api/portal/files', { name, size })

test('only active clients can upload or send changes', async () => {
  assert.equal((await start(ana, 'logo.png', 5)).status, 403)
  assert.equal((await ana.call('POST', '/api/portal/edits', { text: 'hi' })).status, 403)
  for (const e of ['ana@example.com', 'bo@example.com']) await api.admin('PATCH', `/leads/${(await lead(e)).id}`, { status: 'won', plan: 'Basic', monthlyFee: 30, buildFee: 300 })
})

test('files are checked before and after uploading', async () => {
  for (const [name, size] of [['page.html', 5], ['run.exe', 5], ['noextension', 5], ['x.constructor', 5], ['a.png', 0], ['a.png', 26 * 1024 * 1024], ['a.png', '5']]) {
    assert.equal((await start(ana, name, size)).status, 400, name)
  }
  const { file, upload } = (await start(ana, '../../my "logo".png', 5)).body
  assert.equal(file.name, '....my "logo".png')
  assert.equal((await ana.call('POST', `/api/portal/files/${file.id}/done`)).status, 409) // not uploaded yet
  assert.equal((await put(upload.url, 'too long')).status, 400)
  assert.equal((await put(upload.url, '12345')).status, 404) // each link works once
  assert.deepEqual((await ana.call('GET', '/api/portal')).body.files, [])
})

let logo
test('an uploaded file can be downloaded by them and you, but nobody else', async () => {
  const { file, upload } = (await start(ana, 'logo.png', 5)).body
  assert.equal((await put(upload.url, '12345')).status, 200)
  assert.equal((await bo.call('POST', `/api/portal/files/${file.id}/done`)).status, 404)
  logo = (await ana.call('POST', `/api/portal/files/${file.id}/done`)).body.file
  assert.equal((await ana.call('POST', `/api/portal/files/${file.id}/done`)).status, 200) // asking twice is fine
  for (const { url } of [(await ana.call('GET', `/api/portal/files/${logo.id}/link`)).body, (await api.admin('GET', `/leads/${anaId}/files/${logo.id}/link`)).body]) {
    const res = await fetch(api.base + url)
    assert.equal(await res.text(), '12345')
    assert.match(res.headers.get('content-disposition'), /^attachment/)
  }
  assert.equal((await bo.call('GET', `/api/portal/files/${logo.id}/link`)).status, 404)
  assert.equal((await bo.call('DELETE', `/api/portal/files/${logo.id}`)).status, 404)
  assert.equal((await bo.call('POST', '/api/portal/edits', { files: [logo.id] })).status, 404)
})

test('a change becomes a ticket with its files; before launch it doesn’t use up an update', async () => {
  assert.equal((await ana.call('POST', '/api/portal/edits', { page: 'Home' })).status, 400)
  const first = (await ana.call('POST', '/api/portal/edits', { page: 'Home', files: [logo.id] })).body.tickets[0]
  assert.deepEqual([first.kind, first.subject, first.messages[0].files[0].name], ['content', 'Content for Home', 'logo.png'])
  assert.match(api.outbox.at(-1).text, /logo\.png, 1 KB/)
  await api.admin('POST', `/leads/${anaId}/progress`, { stage: 'live' })
  const second = (await ana.call('POST', '/api/portal/edits', { page: 'Menu', text: 'Tacos are $4 now' })).body.tickets[0]
  assert.deepEqual([second.kind, second.subject], ['update', 'Change to Menu'])
})

test('chat reaches both sides, tracks what’s read, and emails you once while you’re away', async () => {
  const mails = () => api.outbox.filter((m) => m.subject.startsWith('[Chat]')).length
  assert.equal((await ana.call('POST', '/api/portal/chat', { text: ' ' })).status, 400)
  await ana.call('POST', '/api/portal/chat', { text: 'Hello?' })
  await ana.call('POST', '/api/portal/chat', { text: 'Anyone there?' })
  assert.equal(mails(), 1)
  assert.equal((await api.admin('GET', '/chats')).body.chats[0].unread, true)
  const seen = (await api.admin('GET', `/leads/${anaId}/chat`)).body
  assert.deepEqual(seen.messages.map((m) => m.text), ['Hello?', 'Anyone there?'])
  assert.equal((await api.admin('GET', '/chats')).body.chats[0].unread, false)
  await ana.call('POST', '/api/portal/chat', { text: 'Oh hi' }) // you have it open now
  assert.equal(mails(), 1)
  await api.admin('POST', `/leads/${anaId}/chat`, { text: 'Hi Ana!' })
  assert.equal((await ana.call('GET', '/api/portal')).body.chatUnread, true)
  const news = (await ana.call('GET', `/api/portal/chat?after=${encodeURIComponent(new Date().toISOString())}`)).body
  assert.equal(news.messages.at(-1).text, 'Hi Ana!')
  assert.ok(news.readAt)
  assert.equal((await ana.call('GET', '/api/portal')).body.chatUnread, false)
  assert.deepEqual((await bo.call('GET', '/api/portal/chat')).body.messages, [])
  assert.equal((await ana.call('GET', '/api/portal/chat?after=nonsense')).status, 400)
})

test('older chat messages come a page at a time', async () => {
  const id = (await lead('bo@example.com')).id
  const rows = JSON.parse(await readFile(process.env.PORTAL_FILE, 'utf8'))
  for (let i = 0; i < 120; i++) {
    const at = new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString()
    rows.push({ pk: `chat#${id}`, sk: `${at}#aaaaaaaa`, at, from: 'team', text: `m${i}` })
  }
  await writeFile(process.env.PORTAL_FILE, JSON.stringify(rows))
  const all = []
  let more = true
  while (more) {
    const page = (await bo.call('GET', `/api/portal/chat${all.length ? `?before=${encodeURIComponent(all[0].id)}` : ''}`)).body
    all.unshift(...page.messages)
    more = page.more
  }
  assert.deepEqual(all.map((m) => m.text), Array.from({ length: 120 }, (_, i) => `m${i}`))
})

test('deleting a client deletes their files and chat', async () => {
  const files = async () => (await readdir(process.env.FILES_DIR, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).length
  assert.equal(await files(), 1)
  await api.admin('DELETE', `/leads/${anaId}`)
  assert.equal(await files(), 0)
  assert.ok(!(await readFile(process.env.PORTAL_FILE, 'utf8')).includes(anaId))
})
