import { TriangleAlert } from 'lucide-react'
import { day } from './shared.js'

// Shared looks for the client pages.
export const field =
  'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[15px] text-fg outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30'
export const button = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition disabled:opacity-50'
export const primary = `${button} bg-invert text-invert-fg hover:-translate-y-0.5`
export const quiet = `${button} bg-surface-2 text-fg hover:bg-line`
export const danger = `${button} text-red-400 hover:bg-red-400/10`
export const asDate = (isoDate) => day.format(new Date(`${isoDate}T12:00`))

export function Section({ title, children, action }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export const Row = ({ label, children }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line py-2.5 text-[15px] last:border-0">
    <span className="text-muted">{label}</span>
    <span className="min-w-0 text-right break-words">{children}</span>
  </div>
)

export function Alert({ tone, children, actions }) {
  const style = tone === 'red' ? 'border-red-400/40 bg-red-400/5' : tone === 'amber' ? 'border-amber-400/40 bg-amber-400/5' : 'border-sky-400/30 bg-sky-400/5'
  const icon = tone === 'red' ? 'text-red-400' : tone === 'amber' ? 'text-amber-400' : 'text-sky-400'
  return (
    <div className={`mt-6 flex flex-col gap-3 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${style}`}>
      <p className="flex items-start gap-3 text-[15px]">
        <TriangleAlert className={`mt-0.5 size-5 shrink-0 ${icon}`} />
        <span>{children}</span>
      </p>
      {actions && <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{actions}</div>}
    </div>
  )
}
