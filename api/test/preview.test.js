import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { startApi } from './helpers.js'
import { allowsFraming, canPreview, siteUrl } from '../src/preview.js'

const api = await startApi()
after(api.stop)

test('a website that forbids being shown in other pages has no preview', () => {
  const ok = (h) => allowsFraming(new Headers(h), 'https://tabli.website')
  assert.equal(ok({}), true)
  assert.equal(ok({ 'x-frame-options': 'SAMEORIGIN' }), false)
  assert.equal(ok({ 'content-security-policy': "default-src 'self'; frame-ancestors 'self'" }), false)
  assert.equal(ok({ 'content-security-policy': "frame-ancestors 'self' https://tabli.website", 'x-frame-options': 'DENY' }), true)
})

test('only ordinary public addresses are looked at, also after a redirect', async () => {
  for (const bad of ['', '127.0.0.1', '[::1]', 'localhost', 'x.internal', 'a.com:8080', 'me@a.com', '0x7f.1', 'not a site']) assert.equal(siteUrl(bad), null, bad)
  assert.equal(siteUrl('http://a.com/menu').href, 'https://a.com/menu')
  const seen = []
  const site = (answers) => async (url) => (seen.push(url.href), answers[url.href] ?? new Response('', { status: 404 }))
  const to = (location) => new Response(null, { status: 301, headers: { location } })
  assert.equal(await canPreview('a.com', site({ 'https://a.com/': to('https://www.a.com/'), 'https://www.a.com/': new Response('hi') })), true)
  assert.equal(await canPreview('a.com', site({ 'https://a.com/': to('http://127.0.0.1/') })), false)
  assert.equal(await canPreview('a.com', site({ 'https://a.com/': to('/') })), false)
  assert.equal(await canPreview('gone.com', site({})), false)
  assert.equal(await canPreview('down.com', async () => { throw new Error('no such address') }), false)
  assert.ok(!seen.includes('http://127.0.0.1/'))
})

test('the preview check is for the admin only', async () => {
  const { body } = await api.admin('POST', '/leads', { name: 'Corner Bakery' })
  assert.deepEqual((await api.admin('GET', `/leads/${body.id}/preview`)).body, { ok: false })
  assert.equal((await api.admin('GET', '/leads/nobody/preview')).status, 404)
  assert.equal((await fetch(`${api.base}/api/admin/leads/${body.id}/preview`)).status, 401)
})
