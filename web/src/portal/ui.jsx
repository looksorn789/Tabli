import { useState } from 'react'

// Small pieces shared by the portal's tabs.
export const field =
  'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-fg outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/30'
export const label = 'flex flex-col gap-1.5 text-sm font-medium'
const button =
  'inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-[15px] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60'
export const primary = `${button} bg-violet-600 text-white hover:bg-violet-700`
export const quiet = `${button} bg-surface-2 text-fg hover:bg-line`

// The dashboard's boxes, and a title with an icon for them. `Glow` (art.jsx) can go in their corners.
export const box = 'relative overflow-hidden rounded-2xl border border-line bg-surface'
export const Heading = ({ icon: Icon, sub, children }) => (
  <div className="flex items-center gap-3">
    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
      <Icon className="size-5" />
    </span>
    <div>
      <h2 className="text-lg font-semibold tracking-tight">{children}</h2>
      {sub && <p className="text-sm text-muted">{sub}</p>}
    </div>
  </div>
)

export function Card({ title, children, action, className = '' }) {
  return (
    <section className={`rounded-3xl border border-line bg-surface p-5 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold tracking-tight">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export const Row = ({ label: name, children }) => (
  <div className="flex items-baseline justify-between gap-6 border-b border-line py-3 text-[15px] last:border-0">
    <span className="text-muted">{name}</span>
    <span className="text-right font-medium">{children}</span>
  </div>
)

export const Problem = ({ children }) => (
  <p role="alert" className="text-sm text-red-400 empty:hidden">
    {children}
  </p>
)

// Runs one thing at a time, keeping its error message to show beside the button.
export function useTask() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(work) {
    setBusy(true)
    setError('')
    try {
      await work()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}
