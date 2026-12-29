import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Trash2, X } from 'lucide-react'
import { MAX_COVERS } from '../../../api/src/limits.js'
import { SiteScreen } from '../components/SitePreview.jsx'
import { siteName } from './shared.js'
import { primary } from './ui.jsx'

// The pictures of a website, in the order they show on its card: one below the other, like one long page.
// The real landing page always comes first by itself, if the website allows being shown.

const icon = 'grid size-10 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg disabled:opacity-30'

export default function Pictures({ site, actions, onClose }) {
  const ref = useRef(null)
  const [list, setList] = useState(null) // [{ id, url }]
  const [landing, setLanding] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    ref.current.showModal()
    actions.pictures().then(setList, (err) => setError(err.message))
    if (site.domain) actions.canPreview().then(setLanding, () => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  }, [])

  async function run(label, work) {
    setBusy(label)
    setError('')
    try {
      await work()
    } catch (err) {
      setError(err.message)
    }
    // Also after a problem, as some may have been saved.
    await actions.pictures().then(setList, (err) => setError(err.message))
    setBusy('')
  }
  const arrange = (next) => {
    setList(next) // show it straight away
    run('Saving…', () => actions.arrangePictures(next.map((p) => p.id)))
  }
  const move = (i, by) => {
    const next = [...list]
    next.splice(i + by, 0, ...next.splice(i, 1))
    arrange(next)
  }
  const room = MAX_COVERS - (list?.length ?? 0)
  function add(files) {
    const some = files.slice(0, room)
    if (!some.length) return
    run('Uploading…', async () => {
      await actions.addPictures(some, (n) => setBusy(`Uploading ${n} of ${some.length}…`))
      if (files.length > some.length) throw new Error(`Only the first ${some.length} were added. A website can have up to ${MAX_COVERS} pictures.`)
    })
  }
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="pictures-title" className="m-auto w-[min(94vw,36rem)] overflow-hidden rounded-3xl border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
      <div className="flex max-h-[90svh] flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pictures-title" className="text-xl font-semibold tracking-tight">
              Pictures of {siteName(site)}
            </h2>
            <p className="mt-1 text-[15px] text-muted">Each one is enlarged to fill the screen, so they all show at the same size. Screenshots from a computer look best.</p>
          </div>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="-mt-1 -mr-1 grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
          </button>
        </div>
        {list && (landing || list.length > 0) && (
          <ol className="min-h-0 overflow-y-auto rounded-2xl border border-line">
            {landing && (
              <li className="flex items-center gap-3 border-b border-line p-3 last:border-0">
                <span className="w-5 shrink-0 text-center text-sm text-muted">1</span>
                <span className="block w-28 shrink-0 overflow-hidden rounded-lg border border-line sm:w-40">
                  <SiteScreen name="" domain={site.domain} check={actions.canPreview} still />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">Landing page</span>
                  <span className="block text-sm text-muted">Added automatically, always up to date</span>
                </span>
              </li>
            )}
            {list.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-line p-3 last:border-0">
                <span className="w-5 shrink-0 text-center text-sm text-muted">{i + 1 + landing}</span>
                <img src={p.url} alt={`Picture ${i + 1}`} className="aspect-[16/10] w-28 shrink-0 rounded-lg border border-line bg-white object-cover object-top sm:w-40" />
                <span className="ml-auto flex">
                  <button type="button" disabled={Boolean(busy) || !i} onClick={() => move(i, -1)} aria-label={`Move picture ${i + 1} up`} title="Move up" className={icon}>
                    <ArrowUp className="size-[18px]" />
                  </button>
                  <button type="button" disabled={Boolean(busy) || i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Move picture ${i + 1} down`} title="Move down" className={icon}>
                    <ArrowDown className="size-[18px]" />
                  </button>
                  <button type="button" disabled={Boolean(busy)} onClick={() => confirm('Remove this picture?') && arrange(list.filter((x) => x.id !== p.id))} aria-label={`Remove picture ${i + 1}`} title="Remove" className={`${icon} hover:text-red-400`}>
                    <Trash2 className="size-[18px]" />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
        {list?.length === 0 && !landing && !busy && <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">No pictures yet. This website’s landing page can’t be shown by itself, so add a screenshot of it first.</p>}
        {!list && !error && <p className="text-muted">Loading…</p>}
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <label className={`${primary} has-focus-visible:ring-2 has-focus-visible:ring-accent ${busy || !list || room < 1 ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}>
            <ImagePlus className="size-4" /> {busy || 'Add pictures'}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={Boolean(busy) || !list || room < 1}
              className="sr-only"
              onChange={(e) => {
                add([...e.target.files])
                e.target.value = ''
              }}
            />
          </label>
          <span className="text-sm text-muted">
            {list?.length ?? 0} of {MAX_COVERS}
          </span>
        </div>
      </div>
    </dialog>
  )
}
