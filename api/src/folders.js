import { randomUUID } from 'node:crypto'
import { UserError } from './errors.js'
import { cleanName, deleteFile, fileRows, viewFile } from './files.js'
import { MAX_STORED, typeOf } from './limits.js'
import { listRows, patchRow, putRow, removeRow } from './rows.js'

// Folders for a website's files. A file says which folder it's in as a path, like "Photos/Summer", so a folder exists
// while it has files. The ones a customer makes also have a row of their own, so they can be empty.
//
// `isHere` says whether a file or folder belongs to the website this is about.

const group = (leadId) => `folders#${leadId}`
const DEEPEST = 10

// '' is the top, where files without a folder are.
export function readPath(value) {
  if (value === undefined || value === '') return ''
  const parts = typeof value === 'string' ? value.split('/').map(cleanName) : ['']
  if (parts.some((p) => !p || p.length > 100)) throw new UserError(400, 'A folder’s name is empty or too long.')
  if (parts.length > DEEPEST) throw new UserError(400, `Folders can be up to ${DEEPEST} deep.`)
  return parts.join('/')
}
const readFolder = (value) => {
  const path = readPath(value)
  if (!path) throw new UserError(400, 'A folder’s name is empty or too long.')
  return path
}
const inside = (path, folder) => path === folder || path.startsWith(`${folder}/`)
const same = (a, b) => a.toLowerCase() === b.toLowerCase()
const parents = (path) => path.split('/').map((_, i, all) => all.slice(0, i + 1).join('/'))

export const listFolders = async (leadId) => (await listRows(group(leadId))).map(({ path, siteId }) => ({ path, siteId }))

async function contents(leadId, isHere) {
  const [files, folders] = await Promise.all([fileRows(leadId), listRows(group(leadId))])
  return { files: files.filter(isHere), folders: folders.filter(isHere), count: files.length + folders.length }
}
const isTaken = ({ files, folders }, path) => [...files.map((f) => f.folder ?? ''), ...folders.map((f) => f.path)].some((p) => p && parents(p).some((q) => same(q, path)))
async function inBatches(list, work) {
  for (let i = 0; i < list.length; i += 25) await Promise.all(list.slice(i, i + 25).map(work))
}

export async function makeFolder(leadId, siteId, isHere, body) {
  const path = readFolder(body?.path)
  const all = await contents(leadId, isHere)
  if (isTaken(all, path)) throw new UserError(409, 'There’s already a folder with that name here.')
  if (all.count >= MAX_STORED) throw new UserError(400, `You can keep up to ${MAX_STORED.toLocaleString('en-US')} files and folders.`)
  await putRow({ pk: group(leadId), sk: randomUUID(), siteId, path })
}

// Renames a folder or puts it in another one, with everything in it.
export async function moveFolder(leadId, isHere, body) {
  const from = readFolder(body?.path)
  const to = readFolder(body?.to)
  if (from === to) return
  const all = await contents(leadId, isHere)
  if (!isTaken(all, from)) throw new UserError(404, 'That folder is no longer there.')
  if (inside(to, from)) throw new UserError(400, 'A folder can’t go inside itself.')
  if (!same(from, to) && isTaken(all, to)) throw new UserError(409, 'There’s already a folder with that name here.')
  const moved = (path) => to + path.slice(from.length)
  const deepest = Math.max(...[...all.files.map((f) => f.folder ?? ''), ...all.folders.map((f) => f.path)].filter((p) => inside(p, from)).map((p) => moved(p).split('/').length))
  if (deepest > DEEPEST) throw new UserError(400, `Folders can be up to ${DEEPEST} deep.`)
  await inBatches(all.files.filter((f) => inside(f.folder ?? '', from)), (f) => patchRow(f.pk, f.sk, { folder: moved(f.folder) }))
  await inBatches(all.folders.filter((f) => inside(f.path, from)), (f) => patchRow(f.pk, f.sk, { path: moved(f.path) }))
}

export async function deleteFolder(leadId, isHere, body) {
  const path = readFolder(body?.path)
  const all = await contents(leadId, isHere)
  await inBatches(all.files.filter((f) => inside(f.folder ?? '', path)), (f) => deleteFile(leadId, f.sk))
  await inBatches(all.folders.filter((f) => inside(f.path, path)), (f) => removeRow(f.pk, f.sk))
}

// Renames a file, or moves it to another folder.
export async function changeFile(leadId, id, isHere, body) {
  const row = (await fileRows(leadId)).find((f) => f.sk === id && !f.waiting && isHere(f))
  if (!row) throw new UserError(404, 'That file is no longer there.')
  const change = {}
  if (body?.folder !== undefined) change.folder = readPath(body.folder)
  if (body?.name !== undefined) {
    change.name = cleanName(body.name)
    if (!change.name || change.name.length > 200) throw new UserError(400, 'That file’s name is empty or too long.')
    if (typeOf(change.name) !== row.type) throw new UserError(400, 'Keep the ending of the file’s name, like .jpg or .pdf.')
  }
  if (Object.keys(change).length) await patchRow(row.pk, row.sk, change)
  return viewFile({ ...row, ...change })
}
