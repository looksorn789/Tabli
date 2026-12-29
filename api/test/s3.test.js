import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { startApi } from './helpers.js'

// A pretend S3, to check what we ask the real one for.
const objects = new Map()
const s3 = createServer(async (req, res) => {
  const key = new URL(req.url, 'http://x').pathname.replace('/uploads-test/', '')
  if (req.method === 'PUT' && req.headers['x-amz-copy-source']) {
    objects.set(key, objects.get(decodeURIComponent(req.headers['x-amz-copy-source']).replace(/^\/?uploads-test\//, '')))
    return res.end('<CopyObjectResult><ETag>"x"</ETag></CopyObjectResult>')
  }
  if (req.method === 'DELETE') return objects.delete(key), res.writeHead(204).end()
  if (!objects.has(key)) return res.writeHead(403).end()
  res.writeHead(200, { 'content-length': objects.get(key).length }).end()
})
await new Promise((r) => s3.listen(0, '127.0.0.1', r))
const api = await startApi()
after(() => (s3.close(), api.stop()))
Object.assign(process.env, {
  FILES_BUCKET: 'uploads-test', AWS_REGION: 'us-west-1', AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test',
  AWS_ENDPOINT_URL_S3: `http://127.0.0.1:${s3.address().port}`,
})
const { fileLink, finishUpload, startUpload } = await import('../src/files.js')

test('S3 links are locked to one file, type and size, and finished files leave incoming/', async () => {
  const { file, upload } = await startUpload('lead1', { name: 'Menü (new).pdf', size: 3 })
  const url = new URL(upload.url)
  assert.equal(url.searchParams.get('X-Amz-SignedHeaders'), 'content-length;content-type;host')
  assert.equal(url.searchParams.get('X-Amz-Expires'), '300')
  assert.ok(![...url.searchParams.keys()].some((k) => /checksum/i.test(k)), upload.url)
  await assert.rejects(finishUpload('lead1', file.id), { status: 409 })
  objects.set(`incoming/lead1/${file.id}`, Buffer.from('abc'))
  await finishUpload('lead1', file.id)
  assert.deepEqual([...objects.keys()], [`files/lead1/${file.id}`])
  const link = new URL(await fileLink('lead1', file.id))
  assert.equal(link.searchParams.get('response-content-disposition'), "attachment; filename*=UTF-8''Men%C3%BC%20%28new%29.pdf")
})
