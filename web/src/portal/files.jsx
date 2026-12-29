import { useState } from 'react'
import { Paperclip, X } from 'lucide-react'
import { FILE_TYPES, MAX_FILE, MAX_FILES, fileSize, typeOf } from '../../../api/src/limits.js'
import { portal } from './api.js'

// Sends a file straight to storage, reporting how far it is (0 to 1).
function put({ url, headers }, file, onProgress) {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error('Upload failed. Check your connection and try again.'))
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => (xhr.status < 300 ? resolve() : failed())
    xhr.onerror = failed
    xhr.send(file)
  })
}

// Files being added to a message. They upload as soon as they're picked.
export function useUploads() {
  const [items, setItems] = useState([]) // { key, name, size, progress, id?, error? }
  const patch = (key, change) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...change } : i)))

  async function start(file) {
    const key = crypto.randomUUID()
    const wrong = !typeOf(file.name) ? 'This type of file can’t be uploaded.' : file.size > MAX_FILE ? `Bigger than ${fileSize(MAX_FILE)}.` : !file.size ? 'This file is empty.' : ''
    setItems((all) => [...all, { key, name: file.name, size: file.size, progress: 0, error: wrong }])
    if (wrong) return
    try {
      const { file: saved, upload } = await portal('/files', 'POST', { name: file.name, size: file.size })
      await put(upload, file, (progress) => patch(key, { progress }))
      await portal(`/files/${saved.id}/done`, 'POST')
      patch(key, { id: saved.id, progress: 1 })
    } catch (err) {
      patch(key, { error: err.message })
    }
  }

  return {
    items,
    ids: items.filter((i) => i.id).map((i) => i.id),
    busy: items.some((i) => !i.id && !i.error),
    async add(files) {
      const room = MAX_FILES - items.filter((i) => !i.error).length
      // One after another, so big files don't fight over a slow connection.
      for (const file of [...files].slice(0, room)) await start(file)
    },
    remove(item) {
      setItems((all) => all.filter((i) => i.key !== item.key))
      if (item.id) portal(`/files/${item.id}`, 'DELETE').catch(() => {})
    },
    clear: () => setItems([]),
  }
}

const accept = Object.keys(FILE_TYPES).map((t) => `.${t}`).join(',')

export function FilePicker({ uploads }) {
  const [over, setOver] = useState(false)
  return (
    <div>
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
        className={`flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-dashed p-5 text-center text-[15px] transition hover:border-accent has-focus-visible:ring-2 has-focus-visible:ring-accent ${over ? 'border-accent bg-accent/10' : 'border-line'}`}
      >
        <Paperclip className="size-5 shrink-0 text-muted" />
        <span>
          <span className="font-medium">Add files</span>
          <span className="block text-sm text-muted">Photos, videos, PDFs or documents, up to {fileSize(MAX_FILE).replace('.0', '')} each</span>
        </span>
        <input
          type="file"
          multiple
          accept={accept}
          className="sr-only"
          onChange={(e) => {
            uploads.add(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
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
