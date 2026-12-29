import { useEffect, useRef } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { SiteScreen } from '../components/SitePreview.jsx'
import { screenOf } from './site.jsx'

// Asks which website a quick action is for. Each one is a link to where that action happens.
export default function WhichWebsite({ title, websites, about, hrefOf, onClose }) {
  const ref = useRef(null)
  useEffect(() => ref.current.showModal(), [])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="which-title"
      className="m-auto max-h-[90svh] w-[min(94vw,30rem)] overflow-hidden rounded-3xl border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[90svh] flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-accent">{title}</p>
            <h2 id="which-title" className="text-xl font-semibold tracking-tight">
              Which website?
            </h2>
          </div>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="-mt-1 -mr-1 grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
          </button>
        </div>
        <ul className="-m-1 flex min-h-0 flex-col gap-3 overflow-y-auto p-1 [scrollbar-width:thin]">
          {websites.map((w) => (
            <li key={w.id}>
              <a href={hrefOf(w)} className="group flex items-center gap-4 rounded-2xl border border-line bg-surface-2/50 p-3 outline-none transition hover:border-accent/50 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent">
                <span className="block w-24 shrink-0 overflow-hidden rounded-lg border border-line">
                  <SiteScreen {...screenOf(w)} name="" caption={null} still />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{w.siteName}</span>
                  <span className="block truncate text-sm text-muted">{about(w)}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  )
}
