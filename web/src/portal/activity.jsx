import { useState } from 'react'
import { CheckCircle2, ChevronRight, Flag, LifeBuoy, Paperclip, PencilLine, Wrench } from 'lucide-react'
import { PROGRESS_STAGES, kindLabel, when } from '../admin/shared.js'
import { ofSite } from './site.jsx'

// What happened lately on a website.
export const DONE = { open: 'With our team', waiting: 'Waiting for you', closed: 'Done' }
const kindIcon = { fix: Wrench, question: LifeBuoy }

// Files from the same day are one line, as they can upload a whole folder.
const uploadsOf = (site, files) =>
  [...Map.groupBy(files, (f) => new Date(f.at).toDateString()).values()].map((all) => {
    const [last] = all.toSorted((a, b) => (a.at < b.at ? 1 : -1))
    return { id: `files ${new Date(last.at).toDateString()}`, icon: Paperclip, color: 'bg-blue-600', title: all.length > 1 ? `${all.length} files uploaded` : last.name, text: all.length > 1 ? null : 'You uploaded a file', at: last.at, href: `#website/${site.id}/files` }
  })

// Newest first.
export function activityOf(data, site) {
  const { siteTickets, files } = ofSite(data, site)
  return [
    ...site.progress.map((p, i) => ({ id: `stage ${i}`, icon: Flag, color: 'bg-emerald-600', title: PROGRESS_STAGES.find((s) => s.id === p.stage)?.label ?? 'Progress updated', text: p.note || 'Website progress', at: p.at })),
    ...siteTickets.map((t) => ({ id: t.id, icon: kindIcon[t.kind] ?? PencilLine, color: 'bg-violet-600', title: t.subject, text: `${kindLabel(t.kind)} · ${DONE[t.status]}`, at: t.updatedAt, href: `#support/${t.id}` })),
    ...uploadsOf(site, files),
    ...(site.wonAt ? [{ id: 'start', icon: CheckCircle2, color: 'bg-emerald-600', title: 'Your plan started', text: site.plan, at: site.wonAt, href: `#website/${site.id}/subscription` }] : []),
  ].sort((a, b) => (a.at < b.at ? 1 : -1))
}

const FIRST = 6
export function Activity({ data, site }) {
  const [all, setAll] = useState(false)
  const list = activityOf(data, site)
  return (
    <section className="overflow-hidden rounded-3xl border border-line bg-surface">
      <h2 className="px-5 py-4 text-lg font-semibold tracking-tight">Latest activity</h2>
      <ul>
        {(all ? list : list.slice(0, FIRST)).map(({ id, icon: Icon, title, text, at, href }) => {
          const Line = href ? 'a' : 'div'
          return (
            <li key={id} className="border-t border-line">
              <Line href={href} className={`flex items-center gap-4 px-5 py-3.5 outline-none ${href ? 'transition hover:bg-surface-2 focus-visible:bg-surface-2' : ''}`}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-fg/[0.06] text-muted">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{title}</span>
                  <span className="block truncate text-sm text-muted">
                    {text && `${text} · `}
                    {when.format(new Date(at))}
                  </span>
                </span>
                {href && <ChevronRight className="size-5 shrink-0 text-muted" />}
              </Line>
            </li>
          )
        })}
        {!list.length && <li className="border-t border-line px-5 py-8 text-muted">Progress, requests and files show up here.</li>}
      </ul>
      {list.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="flex w-full items-center justify-between border-t border-line px-5 py-4 text-left text-[15px] font-medium transition hover:bg-surface-2">
          {all ? 'Show less' : `See all activity (${list.length})`} <ChevronRight className={`size-5 text-muted transition ${all ? '-rotate-90' : 'rotate-90'}`} />
        </button>
      )}
    </section>
  )
}
