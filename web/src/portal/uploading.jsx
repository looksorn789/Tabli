import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, CircleAlert, X } from 'lucide-react'
import { put } from '../upload.js'
import { portal } from './api.js'
import { problemWith } from './files.jsx'

// Uploading files and whole folders to a website's Files. It carries on while they look at other tabs, with a small
// window in the corner that shows how it's going.

const AT_ONCE = 3
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function patiently(ask) {
  for (let i = 0; ; i++) {
    try {
      return await ask()
    } catch (err) {
      if (!err.busy || i === 5) throw err
      await wait(1000 * 2 ** i * (0.5 + Math.random()))
    }
  }
}

// `onSaved` gets each file once it's there.
export function useUploader(onSaved) {
  const [items, setItems] = useState([]) // { key, name, folder, siteId, state: waiting | sending | done | failed, progress, error }
  const queue = useRef([])
  const running = useRef(0)
  const patch = (key, change) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...change } : i)))

  async function send({ key, file, folder, siteId }) {
    patch(key, { state: 'sending' })
    try {
      const { file: saved, upload } = await patiently(() => portal(`/files?website=${siteId}`, 'POST', { name: file.name, size: file.size, folder }))
      await put(upload, file, (progress) => patch(key, { progress }))
      onSaved((await patiently(() => portal(`/files/${saved.id}/done`, 'POST'))).file)
      patch(key, { state: 'done' })
    } catch (err) {
      patch(key, { state: 'failed', error: err.message })
    }
  }
  async function work() {
    if (running.current >= AT_ONCE) return
    running.current++
    while (queue.current.length) await send(queue.current.shift())
    running.current--
  }

  const busy = items.some((i) => i.state === 'waiting' || i.state === 'sending')
  useEffect(() => {
    if (!busy) return
    const warn = (e) => e.preventDefault() // "Leave site?"
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  return {
    items,
    busy,
    // `list` is [{ file, folder }], where `folder` is the path it goes in.
    add(siteId, list) {
      const added = list.map(({ file, folder }) => {
        const error = problemWith(file)
        return { key: crypto.randomUUID(), file, folder, siteId, name: file.name, progress: 0, state: error ? 'failed' : 'waiting', error }
      })
      setItems((all) => [...(busy ? all : []), ...added.map(({ file, ...item }) => item)])
      queue.current.push(...added.filter((i) => !i.error))
      for (let i = 0; i < AT_ONCE; i++) work()
    },
    clear: () => setItems([]),
  }
}

export function UploadWindow({ uploader }) {
  const { items, busy } = uploader
  const [small, setSmall] = useState(false)
  if (!items.length) return null
  const count = (state) => items.filter((i) => i.state === state).length
  const done = count('done')
  const failed = count('failed')
  const n = (x) => `${x} file${x === 1 ? '' : 's'}`
  const share = items.reduce((sum, i) => sum + (i.state === 'done' || i.state === 'failed' ? 1 : i.progress), 0) / items.length
  // Problems first, then what's happening now. Only so many, as a folder can have hundreds.
  const order = { failed: 0, sending: 1, waiting: 2, done: 3 }
  const shown = items.toSorted((a, b) => order[a.state] - order[b.state]).slice(0, 100)
  return (
    <section aria-label="Uploads" className="fixed right-4 bottom-4 z-40 w-[min(calc(100vw-2rem),23rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
      <div className="flex items-center gap-1 py-2 pr-2 pl-4">
        <p role="status" className="flex-1 text-[15px] font-semibold">
          {busy ? `Uploading ${done + failed + 1} of ${items.length}` : failed ? (done ? `${n(done)} uploaded, ${failed} not` : `${n(failed)} not uploaded`) : `${n(done)} uploaded`}
        </p>
        <button type="button" onClick={() => setSmall(!small)} aria-expanded={!small} aria-label="Show the files" className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg">
          <ChevronDown className={`size-5 transition ${small ? 'rotate-180' : ''}`} />
        </button>
        {!busy && (
          <button type="button" onClick={uploader.clear} aria-label="Close" className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
          </button>
        )}
      </div>
      {busy && (
        <span aria-hidden="true" className="block h-1 bg-fg/10">
          <span className="block h-full bg-accent transition-[width]" style={{ width: `${share * 100}%` }} />
        </span>
      )}
      {!small && (
        <ul className="max-h-64 overflow-y-auto border-t border-line py-1">
          {shown.map((i) => (
            <li key={i.key} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{i.name}</span>
                {(i.error || i.folder) && <span className={`block truncate ${i.error ? 'text-red-400' : 'text-muted'}`}>{i.error || i.folder.replaceAll('/', ' / ')}</span>}
              </span>
              {i.state === 'done' ? (
                <Check className="size-5 shrink-0 text-emerald-500" aria-label="Uploaded" />
              ) : i.state === 'failed' ? (
                <CircleAlert className="size-5 shrink-0 text-red-400" aria-label="Not uploaded" />
              ) : (
                <span className="shrink-0 text-muted tabular-nums">{i.state === 'waiting' ? 'Waiting' : `${Math.round(i.progress * 100)}%`}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// ---- what they picked or dropped, as [{ file, folder }] ----

// Files computers make by themselves, like .DS_Store.
const isJunk = (name) => name.startsWith('.') || /^(thumbs\.db|desktop\.ini)$/i.test(name)
const join = (...parts) => parts.filter(Boolean).join('/')

// From a file or folder button. A folder's files say where they were in it.
export const picked = (files, into) =>
  [...files]
    .map((file) => ({ file, folder: join(into, file.webkitRelativePath.split('/').slice(0, -1).join('/')) }))
    .filter(({ file }) => !isJunk(file.name))

// From a drop, which can mix files and folders. The browser forgets them soon, so take them all before waiting.
export async function dropped(transfer, into) {
  const entries = [...transfer.items].filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry() ?? i.getAsFile())
  const list = []
  async function read(entry, folder) {
    if (!entry || isJunk(entry.name)) return
    if (entry instanceof File) return list.push({ file: entry, folder })
    if (entry.isFile) return list.push({ file: await new Promise((yes, no) => entry.file(yes, no)), folder })
    const reader = entry.createReader()
    for (;;) {
      const some = await new Promise((yes, no) => reader.readEntries(yes, no)) // up to 100 at a time
      if (!some.length) return
      for (const e of some) await read(e, join(folder, entry.name))
    }
  }
  for (const e of entries) await read(e, into)
  return list
}
