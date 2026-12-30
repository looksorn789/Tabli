import { useEffect, useState } from 'react'
import { Download, Paperclip, Trash2 } from 'lucide-react'
import { fileSize } from '../../../api/src/limits.js'
import { siteName, when } from './shared.js'

const open = async (getUrl, id) => {
  try {
    location.assign(await getUrl(id)) // always a download, so the page stays
  } catch (err) {
    alert(err.message)
  }
}

// Files attached to a ticket message.
export function FileChips({ files, getUrl }) {
  if (!files?.length) return null
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {files.map((f) => (
        <li key={f.id} className="max-w-full">
          <button type="button" onClick={() => open(getUrl, f.id)} className="inline-flex max-w-full items-center gap-2 rounded-xl bg-bg px-3 py-2 text-sm font-medium hover:text-accent">
            <Paperclip className="size-4 shrink-0 text-muted" />
            <span className="truncate">{f.name}</span>
            <span className="shrink-0 text-muted">{fileSize(f.size)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

// The Files tab on a client's page.
export default function Files({ name, sites, hasPortal, actions }) {
  const [files, setFiles] = useState(null)
  const [error, setError] = useState('')
  const load = () => actions.files().then(setFiles, (err) => setError(err.message))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the tab opens
  }, [])
  return (
    <section className="rounded-3xl border border-line bg-surface p-6">
      <h2 className="font-semibold">Files from {name}</h2>
      {error && <p role="alert" className="mt-3 text-red-400">{error}</p>}
      {!files && !error && <p className="mt-3 text-muted">Loading…</p>}
      {files?.length === 0 && (
        <p className="mt-3 text-muted">{hasPortal ? 'Nothing yet. They can upload files on their website’s page in their portal.' : 'They need a portal account to upload files.'}</p>
      )}
      <ul className="mt-2">
        {files?.map((f) => (
          <li key={f.id} className="flex items-center gap-2 border-b border-line py-3 last:border-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{f.name}</span>
              <span className="text-sm text-muted">
                {sites.length > 1 && `${siteName(sites.find((s) => s.id === f.siteId) ?? sites[0])} · `}
                {f.folder && `${f.folder.replaceAll('/', ' / ')} · `}
                {fileSize(f.size)} · {when.format(new Date(f.at))}
              </span>
            </span>
            <button type="button" onClick={() => open(actions.fileUrl, f.id)} aria-label={`Download ${f.name}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
              <Download className="size-[18px]" />
            </button>
            <button
              type="button"
              onClick={async () => confirm(`Delete ${f.name}? The client loses it too.`) && (await actions.deleteFile(f.id)) && load()}
              aria-label={`Delete ${f.name}`}
              className="grid size-10 place-items-center rounded-lg text-muted hover:bg-red-400/10 hover:text-red-400"
            >
              <Trash2 className="size-[18px]" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
