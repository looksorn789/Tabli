import { useState } from 'react'
import { Images, Paperclip, X } from 'lucide-react'
import { FILE_TYPES, MAX_FILE, MAX_FILES, fileSize, typeOf } from '../../../api/src/limits.js'
import { put } from '../upload.js'
import { portal } from './api.js'

export const problemWith = (file) => (!typeOf(file.name) ? 'This type of file can’t be uploaded.' : file.size > MAX_FILE ? `Bigger than ${fileSize(MAX_FILE)}.` : !file.size ? 'This file is empty.' : '')

// Files being added to a message. They upload as soon as they're picked.
export function useUploads(siteId) {
  const [items, setItems] = useState([]) // { key, name, size, progress, id?, error? }
  const [left, setLeft] = useState(0) // how many didn't fit the last time
  const patch = (key, change) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...change } : i)))

  async function send(key, file) {
    try {
      const { file: saved, upload } = await portal(`/files?website=${siteId}`, 'POST', { name: file.name, size: file.size })
      await put(upload, file, (progress) => patch(key, { progress }))
      await portal(`/files/${saved.id}/done`, 'POST')
      patch(key, { id: saved.id, progress: 1 })
    } catch (err) {
      patch(key, { error: err.message })
    }
  }

  return {
    items,
    left,
    ids: items.filter((i) => i.id).map((i) => i.id),
    busy: items.some((i) => !i.id && !i.error),
    async add(files) {
      const room = MAX_FILES - items.filter((i) => !i.error).length
      const added = [...files].slice(0, room).map((file) => ({ key: crypto.randomUUID(), file, error: problemWith(file) }))
      setLeft(files.length - added.length)
      setItems((all) => [...all, ...added.map(({ key, file, error }) => ({ key, name: file.name, size: file.size, progress: 0, error }))])
      // One after another, so big files don't fight over a slow connection.
      for (const { key, file, error } of added) if (!error) await send(key, file)
    },
    remove(item) {
      setLeft(0)
      setItems((all) => all.filter((i) => i.key !== item.key))
      if (item.id) portal(`/files/${item.id}`, 'DELETE').catch(() => {})
    },
    clear: () => (setItems([]), setLeft(0)),
  }
}

export const accept = Object.keys(FILE_TYPES).map((t) => `.${t}`).join(',')
// Asking for only these makes a phone open its photo gallery, where they can choose many at once.
export const acceptPhotos = 'image/*,video/*'

export function FilePicker({ uploads }) {
  const [over, setOver] = useState(false)
  const input = (kinds) => (
    <input
      type="file"
      multiple
      accept={kinds}
      className="sr-only"
      onChange={(e) => {
        uploads.add([...e.target.files])
        e.target.value = ''
      }}
    />
  )
  return (
    <div>
      {/* Phones and tablets: straight to their photos, or to files. */}
      <div className="hidden grid-cols-2 gap-3 pointer-coarse:grid">
        {[
          [Images, 'Add photos', acceptPhotos],
          [Paperclip, 'Add files', accept],
        ].map(([Icon, text, kinds]) => (
          <label key={text} className="relative flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-dashed border-line p-4 text-[15px] font-medium transition has-focus-visible:ring-2 has-focus-visible:ring-accent">
            <Icon className="size-5 shrink-0 text-muted" /> {text}
            {input(kinds)}
          </label>
        ))}
      </div>
      <label
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          uploads.add(e.dataTransfer.files)
        }}
        className={`relative flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-dashed p-5 pointer-coarse:hidden text-center text-[15px] transition hover:border-accent has-focus-visible:ring-2 has-focus-visible:ring-accent ${over ? 'border-accent bg-accent/10' : 'border-line'}`}
      >
        <Paperclip className="size-5 shrink-0 text-muted" />
        <span>
          <span className="font-medium">Add files</span>
          <span className="block text-sm text-muted">Photos, videos, PDFs or documents, up to {fileSize(MAX_FILE).replace('.0', '')} each</span>
        </span>
        {input(accept)}
      </label>
      {uploads.left > 0 && (
        <p role="status" className="mt-3 text-sm text-amber-500">
          {uploads.left === 1 ? '1 file wasn’t' : `${uploads.left} files weren’t`} added: a message can have up to {MAX_FILES}. Upload the rest in your website’s Files tab.
        </p>
      )}
      {uploads.items.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2">
          {uploads.items.map((i) => (
            <li key={i.key} className="flex items-center gap-3 rounded-xl bg-bg px-3.5 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{i.name}</span>
                <span className={i.error ? 'text-red-400' : 'text-muted'}>{i.error || (i.id ? fileSize(i.size) : `Uploading ${Math.round(i.progress * 100)}%`)}</span>
              </span>
              {(i.id || i.error) && (
                <button type="button" onClick={() => uploads.remove(i)} aria-label={`Remove ${i.name}`} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
                  <X className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export async function download(id) {
  try {
    const { url } = await portal(`/files/${id}/link`)
    location.assign(url) // always a download, so the page stays
  } catch (err) {
    alert(err.message)
  }
}

export function FileChips({ files }) {
  if (!files?.length) return null
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {files.map((f) => (
        <li key={f.id} className="max-w-full">
          <button type="button" onClick={() => download(f.id)} className="inline-flex max-w-full items-center gap-2 rounded-xl bg-bg px-3 py-2 text-sm font-medium hover:text-accent">
            <Paperclip className="size-4 shrink-0 text-muted" />
            <span className="truncate">{f.name}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
