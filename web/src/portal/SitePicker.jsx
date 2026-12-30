import { useEffect, useRef } from 'react'
import { SiteScreen } from '../components/SitePreview.jsx'
import { screenOf } from './site.jsx'

// Cards to choose which website the dashboard is about. Only shown when they have several. `about` says something under its name, and `count` how many things wait for them there.
export default function SitePicker({ websites, current, about, count }) {
  const row = useRef(null)
  // Brings the chosen one into view, without moving the page.
  useEffect(() => {
    const card = row.current?.querySelector('[aria-current]')
    if (!card) return
    const outer = row.current.getBoundingClientRect()
    const inner = card.getBoundingClientRect()
    if (inner.left < outer.left || inner.right > outer.right) row.current.scrollLeft += inner.left - outer.left - 16
    if (inner.top < outer.top || inner.bottom > outer.bottom) row.current.scrollTop += inner.top - outer.top - 4
  }, [current.id])
  if (websites.length < 2) return null
  return (
    <nav
      ref={row}
      aria-label="Choose a website"
      className="scroll-row -mx-4 flex shrink-0 snap-x gap-3 overflow-x-auto px-4 py-1 sm:mx-0 sm:grid sm:max-h-52 sm:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] sm:overflow-y-auto sm:px-0.5 sm:[scrollbar-width:thin]"
    >
      {websites.map((w) => {
        const here = w.id === current.id
        const waiting = count?.(w) ?? 0
        return (
          <a
            key={w.id}
            href={`#overview/${w.id}`}
            aria-current={here ? 'true' : undefined}
            className={`flex w-64 shrink-0 snap-start scroll-ml-4 items-center gap-3 rounded-2xl border p-2.5 outline-none transition focus-visible:ring-2 focus-visible:ring-accent sm:w-auto ${here ? 'border-accent bg-accent/10' : 'border-line bg-surface hover:border-accent/50'}`}
          >
            <span className="block w-20 shrink-0 overflow-hidden rounded-lg border border-line">
              <SiteScreen {...screenOf(w)} name="" caption={null} still />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{w.siteName}</span>
              <span className="block truncate text-sm text-muted">{about(w)}</span>
            </span>
            {waiting > 0 && (
              <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent px-1.5 text-xs font-semibold text-white" aria-label={`${waiting} waiting for you`}>
                {waiting}
              </span>
            )}
          </a>
        )
      })}
    </nav>
  )
}
