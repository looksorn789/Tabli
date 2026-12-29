import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { UserError } from './errors.js'
import { COVER_TYPES, MAX_COVER, MAX_FILE, MAX_FILES, MAX_STORED, MAX_TOTAL, fileSize, typeOf } from './limits.js'
import { getRow, listRows, putRow, removeRow } from './rows.js'

// Files customers upload. The browser sends each one straight to private storage with a link that works once for
// that file, then tells us it's done. Until then it waits in incoming/, which empties itself after a day.
// On AWS that's FILES_BUCKET in S3; on your computer, api/.data/uploads.

const LINK_SECONDS = 5 * 60
const bucket = () => process.env.FILES_BUCKET
const group = (leadId) => `files#${leadId}`
const incoming = (leadId, id) => `incoming/${leadId}/${id}`
const kept = (leadId, id) => `files/${leadId}/${id}`
// `siteId` is the website it's for. Files from before websites had their own have none: they count as the first one's.
// `folder` is the path of the folder it's in (see folders.js).
export const viewFile = ({ sk, name, size, type, at, siteId, folder }) => ({ id: sk, name, size, type, at, siteId, folder })
// Without characters that could break a name, or make it look like another one.
// eslint-disable-next-line no-control-regex
export const cleanName = (name) => (typeof name === 'string' ? name.normalize('NFC').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069/\\]/g, '').trim() : '')
// Their files, also ones still uploading, but not pictures of websites.
export const fileRows = async (leadId) => (await listRows(group(leadId))).filter((f) => f.name && !f.cover)

// ---- storage: S3, or a folder on your computer ----

let s3
async function cloud() {
  const [lib, { getSignedUrl }] = await Promise.all([import('@aws-sdk/client-s3'), import('@aws-sdk/s3-request-presigner')])
  // Without WHEN_REQUIRED, upload links carry the checksum of an empty file and S3 refuses the real one.
  s3 ??= new lib.S3Client({ requestChecksumCalculation: 'WHEN_REQUIRED' })
  return { ...lib, getSignedUrl }
}

const localDir = () => process.env.FILES_DIR || fileURLToPath(new URL('../.data/uploads', import.meta.url))
const localPath = (key) => join(localDir(), ...key.split('/'))
const links = new Map() // on your computer: random token -> what it allows
function localLink(allow) {
  for (const [t, l] of links) if (l.until < Date.now()) links.delete(t)
  const token = randomUUID()
  links.set(token, { ...allow, until: Date.now() + LINK_SECONDS * 1000 })
  return `/api/local-files/${token}`
}

async function uploadLink(key, { type, size }) {
  if (!bucket()) return localLink({ method: 'PUT', key, size })
  const { PutObjectCommand, getSignedUrl } = await cloud()
  // The type and exact size are part of the signature, so the link can't be used for anything else.
  return getSignedUrl(s3, new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: type, ContentLength: size }), {
    expiresIn: LINK_SECONDS,
    signableHeaders: new Set(['host', 'content-type', 'content-length']),
  })
}

// Always a download, never a page that opens on our site.
const disposition = (name) => `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`
async function downloadLink(key, { name, type }) {
  if (!bucket()) return localLink({ method: 'GET', key, name, type })
  const { GetObjectCommand, getSignedUrl } = await cloud()
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: disposition(name) }), { expiresIn: LINK_SECONDS })
}

// Moves a finished upload out of incoming/. Returns its size, or null if it never arrived.
async function keep(from, to) {
  if (!bucket()) {
    const size = await stat(localPath(from)).then((s) => s.size, () => null)
    if (size === null) return null
    await mkdir(join(localPath(to), '..'), { recursive: true })
    await rename(localPath(from), localPath(to))
    return size
  }
  const { HeadObjectCommand, CopyObjectCommand } = await cloud()
  try {
    const { ContentLength } = await s3.send(new HeadObjectCommand({ Bucket: bucket(), Key: from }))
    await s3.send(new CopyObjectCommand({ Bucket: bucket(), Key: to, CopySource: `${bucket()}/${from}` }))
    await erase(from)
    return ContentLength
  } catch (err) {
    if ([403, 404].includes(err.$metadata?.httpStatusCode)) return null // S3 says 403 for a missing file, as we can't list it
    throw err
  }
}
async function erase(key) {
  if (!bucket()) return rm(localPath(key), { force: true })
  const { DeleteObjectCommand } = await cloud()
  await s3.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }))
}

// Where local links lead. On AWS these addresses don't exist.
export const localFiles = express.Router()
const claim = (method) => (req, res, next) => {
  const link = !bucket() && links.get(req.params.token)
  if (!link || link.method !== method || link.until < Date.now()) return res.status(404).json({ error: 'This link has expired.' })
  if (method === 'PUT') links.delete(req.params.token)
  req.link = link
  next()
}
localFiles.put('/:token', claim('PUT'), express.raw({ type: () => true, limit: MAX_FILE }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length !== req.link.size) return res.status(400).json({ error: 'Not the file that was expected.' })
  await mkdir(join(localPath(req.link.key), '..'), { recursive: true })
  await writeFile(localPath(req.link.key), req.body)
  res.json({ ok: true })
})
localFiles.get('/:token', claim('GET'), async (req, res) => {
  const { key, name, type } = req.link
  res.set({ 'Content-Type': type, 'Content-Disposition': disposition(name), 'X-Content-Type-Options': 'nosniff' }).send(await readFile(localPath(key)))
})

// ---- what the portal and admin use ----

// Step 1: check the file's name and size, and give the browser a link to upload it to.
// `cover` is a picture of a website (see below), not one of the customer's files.
export async function startUpload(leadId, body, { cover = false, siteId, folder } = {}) {
  const name = cleanName(body?.name)
  const type = typeOf(name)
  if (!name || name.length > 200) throw new UserError(400, 'That file’s name is empty or too long.')
  if (!type) throw new UserError(400, 'You can upload photos, videos, PDFs, and Word, Excel or text files.')
  if (cover && !COVER_TYPES.includes(type)) throw new UserError(400, 'Choose a JPG, PNG or WebP picture.')
  const size = body.size
  if (!Number.isInteger(size) || size < 1) throw new UserError(400, 'That file is empty.')
  const most = cover ? MAX_COVER : MAX_FILE
  if (size > most) throw new UserError(400, `Each file can be up to ${fileSize(most)}.`)
  const rows = await listRows(group(leadId))
  if (rows.length >= MAX_STORED) throw new UserError(400, `You can keep up to ${MAX_STORED.toLocaleString('en-US')} files. Delete some you no longer need first.`)
  const used = rows.reduce((sum, f) => sum + (f.cover ? 0 : f.size), 0) // your pictures don't use up their space
  if (!cover && used + size > MAX_TOTAL) throw new UserError(400, `You’ve used your ${fileSize(MAX_TOTAL)} of space. Delete files you no longer need first.`)
  const row = { pk: group(leadId), sk: randomUUID(), name, size, type, at: new Date().toISOString(), waiting: true, ...(cover && { cover }), ...(siteId && { siteId }), ...(folder && { folder }), expires: Math.floor(Date.now() / 1000) + 86_400 }
  const url = await uploadLink(incoming(leadId, row.sk), row)
  await putRow(row)
  return { file: viewFile(row), upload: { url, headers: { 'content-type': type } } }
}

// Step 2: it's uploaded. Check it really arrived, and keep it.
export async function finishUpload(leadId, id) {
  const row = await getRow(group(leadId), id)
  if (!row) throw new UserError(404, 'File not found.')
  if (!row.waiting) return viewFile(row)
  const size = await keep(incoming(leadId, id), kept(leadId, id))
  if (size === null) throw new UserError(409, 'That file didn’t finish uploading. Please try again.')
  const { waiting, expires, ...ready } = row
  return viewFile(await putRow({ ...ready, size }))
}

const readyFile = async (leadId, id) => {
  const row = typeof id === 'string' && (await getRow(group(leadId), id))
  if (!row || row.waiting) throw new UserError(404, 'That file is no longer there.')
  return row
}
export const listFiles = async (leadId) =>
  (await fileRows(leadId)).filter((f) => !f.waiting).sort((a, b) => (a.at < b.at ? 1 : -1)).map(viewFile)
export async function fileLink(leadId, id) {
  const row = await readyFile(leadId, id)
  return downloadLink(kept(leadId, id), row)
}
// The customer's own files with these ids, to attach to a message.
export async function pickFiles(leadId, ids = []) {
  if (!Array.isArray(ids) || ids.length > MAX_FILES) throw new UserError(400, `Attach up to ${MAX_FILES} files.`)
  return Promise.all([...new Set(ids)].map(async (id) => viewFile(await readyFile(leadId, id))))
}
export async function deleteFile(leadId, id) {
  const row = await getRow(group(leadId), id)
  if (!row) throw new UserError(404, 'File not found.')
  await erase(row.waiting ? incoming(leadId, id) : kept(leadId, id))
  await removeRow(row.pk, row.sk)
}
export async function deleteFiles(leadId) {
  for (const row of await listRows(group(leadId))) await deleteFile(leadId, row.sk)
  for (const row of await listRows(`folders#${leadId}`)) await removeRow(row.pk, row.sk)
}

// ---- pictures of a website ----
// Kept with the website's own record (its `pictures` are the files' ids, in order), so they stay when a website moves to
// another client.

export function startPicture(siteId, body) {
  if (process.env.AWS_LAMBDA_FUNCTION_NAME && !bucket()) throw new UserError(503, 'Turn on the customer portal first: pictures are kept in its storage.')
  return startUpload(siteId, body, { cover: true })
}
// Returns the picture's id once it has arrived.
export async function finishPicture(siteId, id) {
  if (!(await getRow(group(siteId), id))?.cover) throw new UserError(404, 'File not found.')
  return (await finishUpload(siteId, id)).id
}
export async function pictureLinks(site) {
  const links = await Promise.all(
    (site.pictures ?? []).map(async (id) => {
      const row = await getRow(group(site.id), id)
      return row && !row.waiting ? { id, url: await downloadLink(kept(site.id, id), row) } : null
    }),
  )
  return links.filter(Boolean)
}
export async function forgetPicture(siteId, id) {
  if (await getRow(group(siteId), id)) await deleteFile(siteId, id)
}
