import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, dayOf, monthlyInvoice, needsTakingDown } from '../../../api/src/billing.js'
import { feeOn, isClient, isoDay as iso, money, siteName, today, titleOf } from './shared.js'

const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const weekdays = Array.from({ length: 7 }, (_, i) =>
  new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(2024, 0, 7 + i)),
)

function eventsFor(leads, year, month) {
  const events = {}
  const add = (date, event) => (events[date] ??= []).push(event)
  const monthId = `${year}-${String(month + 1).padStart(2, '0')}`
  for (const l of leads) {
    const name = titleOf(l)
    const site = l.clientId || l.websiteIds?.length ? ` · ${siteName(l)}` : '' // says which, when they have several
    if (l.status === 'won' && l.wonAt) {
      const signed = dayOf(l.wonAt)
      // Clients who ordered online have already paid it by the time they're a client.
      if (signed.startsWith(monthId) && l.buildFee && !(l.managed && l.payments?.build)) {
        const record = l.payments?.build?.status
        add(signed, { kind: 'invoice', lead: l, label: name, detail: `Build fee ${money(l.buildFee)}${site}${record ? ` · ${record}` : ''}` })
      }
      const invoice = monthlyInvoice(l, monthId)
      if (invoice) {
        const record = l.payments?.[monthId]?.status
        add(invoice.due, { kind: 'invoice', lead: l, label: name, detail: `Monthly invoice ${money(feeOn(l, invoice.due) ?? 0)}${site}${record ? ` · ${record}` : ''}` })
      }
    }
    // The day after their last day of service.
    const ending = l.status === 'won' && l.cancelRequest && !['building', 'offline'].includes(l.siteStatus)
    if (ending || needsTakingDown(l)) {
      const down = addDays(l.cancelRequest?.endsOn ?? dayOf(l.cancelledAt), 1)
      if (down.startsWith(monthId)) add(down, { kind: 'offline', lead: l, label: name, detail: `Take their website offline${site}` })
    }
    if (!isClient(l) && l.status !== 'lost' && l.followUpOn?.startsWith(monthId)) {
      add(l.followUpOn, { kind: 'follow-up', lead: l, label: name, detail: `Follow up · ${l.phone || l.email}` })
    }
  }
  return events
}

const dot = { invoice: 'bg-emerald-400', offline: 'bg-red-400', 'follow-up': 'bg-accent' }
const legend = { invoice: 'Invoice a client', offline: 'Take a website offline', 'follow-up': 'Follow up with a lead' }

// `onOpen(lead)` opens the lead's or client's page when you click an event.
export default function Calendar({ leads, onOpen }) {
  const now = new Date()
  const [shown, setShown] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const { year, month } = shown
  const events = eventsFor(leads, year, month)
  const offset = new Date(year, month, 1).getDay()
  const days = new Date(year, month + 1, 0).getDate()
  const cells = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const move = (delta) => {
    const d = new Date(year, month + delta, 1)
    setShown({ year: d.getFullYear(), month: d.getMonth() })
  }
  const list = Object.entries(events).sort(([a], [b]) => a.localeCompare(b))

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Calendar</h1>
          <p className="mt-1 text-muted">Who to invoice each month, websites to take offline, and the follow-up dates you set on leads.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => move(-1)} aria-label="Previous month" className="grid size-9 place-items-center rounded-xl bg-surface hover:bg-surface-2">
            <ChevronLeft className="size-5" />
          </button>
          <p className="w-44 text-center font-semibold">{monthName.format(new Date(year, month, 1))}</p>
          <button type="button" onClick={() => move(1)} aria-label="Next month" className="grid size-9 place-items-center rounded-xl bg-surface hover:bg-surface-2">
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted">
        {Object.entries(legend).map(([kind, label]) => (
          <span key={kind} className="inline-flex items-center gap-2">
            <span className={`size-2 rounded-full ${dot[kind]}`} />
            {label}
          </span>
        ))}
      </div>

      <div className="mt-4 hidden overflow-hidden rounded-3xl border border-line bg-surface md:block">
        <div className="grid grid-cols-7 border-b border-line">
          {weekdays.map((d) => (
            <p key={d} className="px-3 py-2 text-xs font-medium text-muted">
              {d}
            </p>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((n, i) => {
            const date = n && iso(new Date(year, month, n))
            const items = (date && events[date]) || []
            return (
              <div key={i} className={`min-h-28 border-line p-2 ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${n ? '' : 'bg-bg/40'}`}>
                {n && (
                  <>
                    <p className={`grid size-7 place-items-center rounded-full text-sm ${date === today() ? 'bg-accent font-semibold text-white' : 'text-muted'}`}>{n}</p>
                    <ul className="mt-1 flex flex-col gap-1">
                      {items.map((e, j) => (
                        <li key={j}>
                          <button
                            type="button"
                            onClick={() => onOpen(e.lead)}
                            title={`${e.label}: ${e.detail}`}
                            className="flex w-full items-center gap-1.5 truncate rounded-md bg-bg px-1.5 py-1 text-left text-xs transition hover:bg-surface-2 hover:text-accent"
                          >
                            <span className={`size-1.5 shrink-0 rounded-full ${dot[e.kind]}`} />
                            <span className="truncate">{e.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* The same events as a list: the whole calendar on phones, and the details on wider screens. */}
      <section aria-label="This month" className="mt-6">
        {list.length ? (
          <ul className="flex flex-col gap-2">
            {list.map(([date, items]) =>
              items.map((e, j) => (
                <li key={`${date}-${j}`}>
                  <button
                    type="button"
                    onClick={() => onOpen(e.lead)}
                    className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-3 text-left transition hover:border-fg/20 hover:bg-surface-2"
                  >
                    <span className="w-24 shrink-0 text-sm text-muted">
                      {new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00`))}
                    </span>
                    <span className={`size-2 shrink-0 rounded-full ${dot[e.kind]}`} />
                    <span className="min-w-0">
                      <span className="font-medium group-hover:text-accent">{e.label}</span>
                      <span className="block truncate text-sm text-muted sm:inline sm:before:content-['_·_']">{e.detail}</span>
                    </span>
                  </button>
                </li>
              )),
            )}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">
            Nothing this month. Invoice dates appear once you have clients; set a follow-up date on a lead to add it here.
          </p>
        )}
      </section>
    </div>
  )
}
