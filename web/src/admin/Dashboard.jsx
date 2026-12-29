import { ArrowRight, Link2, TriangleAlert } from 'lucide-react'
import { needsTakingDown } from '../../../api/src/billing.js'
import { inCommon, planLine } from './LinkPanel.jsx'
import { LATE, STATUSES, badgeFor, hasNoTransaction, lateness, metrics, money, needsYou, notLinked, siteName, when, titleOf, underTitle } from './shared.js'

// One stat tile: label, the number, and what it's based on. `delta` is a count added this month.
// `short` replaces the longer note on phones, where four tiles share the screen.
function Stat({ label, value, note, short, delta }) {
  return (
    <div className="flex flex-col bg-surface p-4 sm:p-8">
      <p className="text-sm font-medium text-muted sm:text-[15px]">{label}</p>
      <p className="mt-2 text-[2rem] leading-none font-semibold tracking-[-0.03em] tabular-nums sm:mt-3 sm:text-5xl lg:text-6xl">{value}</p>
      {delta !== undefined && (
        <p className={`mt-2 text-xs font-medium sm:mt-3 sm:text-sm ${delta > 0 ? 'text-emerald-400' : 'text-muted'}`}>
          {delta > 0 ? `+${delta}` : 'None'} this month
        </p>
      )}
      {short && <p className="mt-auto pt-2 text-xs text-muted sm:hidden">{short}</p>}
      <p className="mt-auto hidden pt-3 text-sm leading-relaxed text-muted sm:block">{note}</p>
    </div>
  )
}

// `leads` are people; `records` has one entry per website. `onOpen(lead)` opens a person, `onOpenSite(record)` a website.
export default function Dashboard({ leads, records, go, onOpen, onOpenSite }) {
  const m = metrics(records)
  const lateClients = records.filter((l) => l.status === 'won' && lateness(l).days >= LATE.pause)
  const waiting = records.filter(needsYou)
  const unlinked = leads.filter(notLinked)
  const accounts = leads.filter((l) => l.accountId).sort((a, b) => hasNoTransaction(b) - hasNoTransaction(a))
  const recent = leads.slice(0, 5)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-muted">
          {new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date())}
        </p>
      </div>

      {/* The 1px gaps over the border colour draw the lines between tiles: 2 × 2 on phones, 4 across on wide screens. */}
      <section aria-label="Totals" className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line xl:grid-cols-4">
        <Stat
          label="Gross"
          value={money(m.gross)}
          short={`${money(m.unpaid)} unpaid`}
          note={`All build and monthly fees billed, current and past clients. ${money(m.paid)} paid, ${money(m.unpaid)} unpaid.`}
        />
        <Stat
          label="Monthly revenue"
          value={money(m.monthly)}
          short="recurring"
          note={`Recurring each month from ${m.billing} ${m.billing === 1 ? 'client' : 'clients'}.${m.monthlyToCome ? ` ${money(m.monthlyToCome)} more starts when websites launch.` : ''}`}
        />
        <Stat label="Clients" value={m.clients} delta={m.clientsThisMonth} note={`Paying now, for ${m.websites} ${m.websites === 1 ? 'website' : 'websites'}. Mark a lead Client when they sign.`} />
        <Stat
          label="Leads"
          value={m.leads}
          delta={m.leadsThisMonth}
          note={m.awaitingReply ? `${m.awaitingReply} waiting for a reply.` : 'Everyone has been contacted.'}
        />
      </section>

      {unlinked.length > 0 && (
        <section aria-labelledby="unlinked" className="rounded-2xl border border-red-400/40 bg-red-400/5 px-5 py-4 text-[15px]">
          <h2 id="unlinked" className="flex items-center gap-3 font-semibold">
            <TriangleAlert className="size-5 shrink-0 text-red-400" />
            {unlinked.length === 1 ? '1 transaction needs' : `${unlinked.length} transactions need`} to be linked to a customer now
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {unlinked.map((l) => {
              const match = accounts.find((a) => inCommon(l, a).length)
              return (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{titleOf(l)}</p>
                    <p className="text-sm break-words text-muted">{planLine(l)}</p>
                    <p className="text-sm break-words text-muted">
                      {underTitle(l)}
                    </p>
                    {match && (
                      <p className="mt-1 text-sm text-emerald-400">
                        Possible account: {match.name} ({match.email})
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpen(l)}
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-invert px-4 text-sm font-medium text-invert-fg transition hover:-translate-y-0.5"
                  >
                    <Link2 className="size-4" /> Link
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {waiting.length > 0 && (
        <section aria-labelledby="waiting" className="rounded-2xl border border-accent/40 bg-accent/5 px-5 py-4 text-[15px]">
          <h2 id="waiting" className="font-semibold">Waiting on you</h2>
          <ul className="mt-2 flex flex-col gap-1">
            {waiting.map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => onOpenSite(l)} className="text-left font-medium text-accent underline-offset-2 hover:underline">
                  {titleOf(l)}
                </button>{' '}
                {needsTakingDown(l) ? `cancelled. Take ${l.domain ? siteName(l) : 'their website'} offline.` : 'needs an invoice.'}
              </li>
            ))}
          </ul>
        </section>
      )}

      {lateClients.length > 0 && (
        <p className="flex items-start gap-3 rounded-2xl border border-red-400/40 bg-red-400/5 px-5 py-4 text-[15px]">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-red-400" />
          <span>
            {lateClients.length} {lateClients.length === 1 ? 'website is' : 'websites are'} {LATE.pause}+ days late on payment (
            {money(lateClients.reduce((s, l) => s + lateness(l).owed, 0))} owed).{' '}
            <button type="button" onClick={() => go('clients', 'late')} className="font-medium text-accent underline-offset-2 hover:underline">
              See who
            </button>
          </span>
        </p>
      )}

      {m.unpriced > 0 && (
        <p className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/5 px-5 py-4 text-[15px]">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-400" />
          <span>
            {m.unpriced} {m.unpriced === 1 ? 'website has' : 'websites have'} no plan, so {m.unpriced === 1 ? "it isn't" : "they aren't"} counted in
            Gross or Monthly revenue.{' '}
            <button type="button" onClick={() => go('clients', 'all')} className="font-medium text-accent underline-offset-2 hover:underline">
              Set a plan
            </button>
          </span>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <section aria-labelledby="pipeline" className="rounded-3xl border border-line bg-surface p-6">
          <h2 id="pipeline" className="font-semibold">
            Pipeline
          </h2>
          <ul className="mt-4 flex flex-col">
            {STATUSES.map((s) => (
              <li key={s.id} className="flex items-center justify-between border-b border-line py-2.5 last:border-0">
                <span className="flex items-center gap-2.5 text-[15px]">
                  <span className={`size-2 rounded-full ${s.dot}`} />
                  {s.label}
                </span>
                <span className="font-semibold tabular-nums">{leads.filter((l) => l.status === s.id).length}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="latest" className="rounded-3xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <h2 id="latest" className="font-semibold">
              Latest leads
            </h2>
            <button type="button" onClick={() => go('leads')} className="inline-flex items-center gap-1 text-sm font-medium text-accent">
              All leads <ArrowRight className="size-4" />
            </button>
          </div>
          {recent.length ? (
            <ul className="mt-4 flex flex-col">
              {recent.map((l) => (
                <li key={l.id} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    onClick={() => onOpen(l)}
                    className="group -mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between gap-4 rounded-xl px-3 py-3 text-left transition hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium group-hover:text-accent">{titleOf(l)}</p>
                      <p className="truncate text-sm text-muted">
                        {l.plan || 'No plan'} · {when.format(new Date(l.createdAt))}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium ${badgeFor(l).style}`}>
                      {badgeFor(l).label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-muted">No leads yet. When someone fills in the Get Started form, they show up here.</p>
          )}
        </section>
      </div>
    </div>
  )
}
