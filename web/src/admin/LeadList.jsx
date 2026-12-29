import { useState } from 'react'
import { showPhone } from '../../../api/src/phone.js'
import { ChevronRight, Plus, Search, TriangleAlert } from 'lucide-react'
import { isBilling, needsTakingDown } from '../../../api/src/billing.js'
import AddLead from './AddLead.jsx'
import { FILTERS, anyOrder, applyFilters, inSection, plansOf, poolFor, readFilters, writeFilters } from './filters.js'
import { LATE, activeSites, badgeFor, clientLateness, clientSince, clientTotals, day, hasNoTransaction, money, notLinked, orderStatusOf, portalLabel, siteName, siteStatusOf, today, titleOf } from './shared.js'
import { primary } from './ui.jsx'

// A triangle that explains itself when you point at it.
function Warning({ text, tone }) {
  return (
    <span role="img" aria-label={text} className="group/tip relative inline-flex">
      <TriangleAlert className={`size-[18px] ${tone}`} aria-hidden="true" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden w-max max-w-44 -translate-x-1/2 rounded-lg bg-invert px-2.5 py-1.5 text-center text-xs font-medium text-invert-fg shadow-lg group-hover/tip:block sm:max-w-none"
      >
        {text}
      </span>
    </span>
  )
}

// One clickable row; the full details open on their own page.
function Row({ lead, page, onOpen }) {
  const status = badgeFor(lead)
  const order = anyOrder(lead)
  const totals = page === 'clients' ? clientTotals(lead) : null
  const only = lead.sites.length === 1 ? lead.sites[0] : null // with several, their page says which is which
  const ending = activeSites(lead).filter((s) => s.cancelRequest)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 text-left transition hover:border-fg/20 hover:bg-surface-2"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-[17px] font-semibold tracking-tight">{titleOf(lead)}</p>
            <span className={`rounded-lg px-2 py-0.5 text-xs font-medium ${status.style}`}>{status.label}</span>
            {page === 'clients' && hasNoTransaction(lead) && <Warning text="No plan or website yet" tone="text-amber-400" />}
            {page === 'clients' && notLinked(lead) && <Warning text="Transaction isn’t linked to a customer" tone="text-red-400" />}
            {lead.status === 'won' && order && (
              <span className={`rounded-lg px-2 py-0.5 text-xs font-medium ${orderStatusOf(order.status).style}`}>
                Upgrade: {orderStatusOf(order.status).label.toLowerCase()}
              </span>
            )}
            {ending.length > 0 && (
              <span className="rounded-lg bg-red-400/15 px-2 py-0.5 text-xs font-medium text-red-400">
                {only ? `Ends ${day.format(new Date(`${only.cancelRequest.endsOn}T12:00`))}` : `${ending.length} of ${lead.sites.length} websites ending`}
              </span>
            )}
            {page === 'clients' && (
              <span className="rounded-lg bg-fg/10 px-2 py-0.5 text-xs font-medium text-muted">{portalLabel(lead) ? `Portal · ${portalLabel(lead)}` : 'No portal'}</span>
            )}
            {lead.sites.some(needsTakingDown) && <span className="rounded-lg bg-red-400/15 px-2 py-0.5 text-xs font-medium text-red-400">Take site offline</span>}
            {lead.sites.length > 1 && <span className="rounded-lg bg-fg/10 px-2 py-0.5 text-xs font-medium text-muted">{lead.sites.length} websites</span>}
            {only && siteStatusOf(only.siteStatus) && (
              <span className={`rounded-lg px-2 py-0.5 text-xs font-medium ${siteStatusOf(only.siteStatus).style}`}>
                Site {siteStatusOf(only.siteStatus).label.toLowerCase()}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted">
            {page === 'clients' ? (lead.sites.length ? `${lead.sites.map(siteName).join(', ')} · ` : lead.business ? `${lead.business} · ` : '') : lead.name && `${lead.name} · `}
            {lead.sites.length ? [...new Set(lead.sites.map((s) => s.plan || 'No plan'))].join(', ') : order ? `${order.plan} requested` : lead.status === 'signup' ? 'No plan' : lead.plan || 'No plan'} ·{' '}
            {lead.sites.length ? `since ${day.format(new Date(clientSince(lead)))}` : day.format(new Date(lead.createdAt))}
          </p>
        </div>

        <div className="hidden shrink-0 text-right text-sm sm:block">
          {lead.status === 'signup' ? (
            order && (
              <>
                <p className="font-medium">{money(order.oneTime)} setup</p>
                <p className="text-muted">then {money(order.monthly)}/mo</p>
              </>
            )
          ) : totals ? (
            <>
              <p className="font-medium">{lead.sites.every((s) => s.monthlyFee == null) ? 'No plan set' : `${money((lead.status === 'won' ? activeSites(lead) : lead.sites).reduce((s, w) => s + (w.monthlyFee ?? 0), 0))}/mo`}</p>
              {(() => {
                const late = clientLateness(lead)
                if (!late.days) return <p className="text-muted">{money(totals.paid)} paid</p>
                return (
                  <p className={late.days >= LATE.pause ? 'font-medium text-red-400' : 'text-amber-400'}>
                    {money(late.owed)} · {late.days} day{late.days === 1 ? '' : 's'} late
                  </p>
                )
              })()}
            </>
          ) : (
            <>
              <p className="font-medium">{showPhone(lead.phone) || 'No phone'}</p>
              <p className={lead.followUpOn && lead.followUpOn <= today() ? 'text-amber-400' : 'text-muted'}>
                {lead.followUpOn ? `Follow up ${day.format(new Date(`${lead.followUpOn}T12:00`))}` : lead.email}
              </p>
            </>
          )}
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
      </button>
    </li>
  )
}

const pill = (on) =>
  `inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-medium whitespace-nowrap transition ${on ? 'bg-invert text-invert-fg' : 'bg-surface text-fg/80 hover:text-fg'}`

function Pill({ on, n, children, ...props }) {
  return (
    <button type="button" aria-pressed={on} className={pill(on)} {...props}>
      {children}
      {n > 0 && <span className={on ? 'opacity-60' : 'text-muted'}>{n}</span>}
    </button>
  )
}
const Group = ({ label, children }) => (
  <div role="group" aria-label={label} className="flex gap-1.5">
    {children}
  </div>
)
const Divider = () => <span aria-hidden="true" className="h-6 w-px shrink-0 self-center bg-line" />

// `section` is what the list is narrowed to, from the address (see filters.js).
export default function LeadList({ leads, page, section, go, plans, sections, onAddLead }) {
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const on = readFilters(page, section)
  const show = (change) => go(page, writeFilters({ ...on, ...change }))
  const pool = poolFor(page, leads)
  const custom = page === 'leads' ? sections.find((s) => s.id === on.custom) : null
  const base = custom ? pool.filter(inSection(custom.id)) : pool
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const found = (l) => {
    const text = [l.name, l.business, l.email, l.phone, l.website, ...l.sites.flatMap((s) => [s.domain, siteName(s)])].join(' ').toLowerCase()
    return words.every((w) => text.includes(w))
  }
  const shown = applyFilters(page, { ...on, custom: custom?.id }, pool).filter(found)
  const active = pool.filter((l) => l.status === 'won')
  const billing = active.flatMap(activeSites).filter((s) => isBilling(s))
  const { status, more } = FILTERS[page]
  // Today's plans, and any older ones people are still on.
  const planNames = [...new Set([...plans.map((p) => p.name), ...pool.flatMap(plansOf)])]
  const narrowed = on.status || on.more.length > 0 || on.plan || words.length > 0

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight break-words">{custom?.name ?? (page === 'leads' ? 'Leads' : 'Clients')}</h1>
          <p className="mt-1 text-muted">
            {custom
              ? `${base.length} lead${base.length === 1 ? '' : 's'} in this section.`
              : page === 'leads'
                ? 'People who filled in the Get Started form and leads you added, newest first.'
                : `${active.length} subscribed, ${money(billing.reduce((s, w) => s + (w.monthlyFee ?? 0), 0))}/mo recurring.`}
          </p>
        </div>
        {page === 'leads' && !adding && (
          <button type="button" onClick={() => setAdding(true)} className={primary}>
            <Plus className="size-4" /> Add lead
          </button>
        )}
      </div>

      {/* On wide screens these are in the sidebar. */}
      {page === 'leads' && sections.length > 0 && (
        <select aria-label="Section" value={custom?.id ?? ''} onChange={(e) => show({ custom: e.target.value || null })} className="mt-5 h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] lg:hidden">
          <option value="">All leads</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({pool.filter(inSection(s.id)).length})
            </option>
          ))}
        </select>
      )}

      {adding && <AddLead key={custom?.id} plans={plans} sections={sections} sectionId={custom?.id} onAdd={onAddLead} onClose={() => setAdding(false)} />}

      <div className="mt-6 flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={`Search ${page}`}
            placeholder={`Search ${page} by name, business, email, phone or website`}
            className="h-11 w-full rounded-xl border border-line bg-surface pr-4 pl-11 text-[15px] outline-none focus:border-accent"
          />
        </div>
        <div className="scroll-row -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <Group label="Plan">
            <Pill on={!on.plan} onClick={() => show({ plan: null })}>
              All plans
            </Pill>
            {planNames.map((name) => (
              <Pill key={name} on={on.plan === name} n={base.filter((l) => plansOf(l).includes(name)).length} onClick={() => show({ plan: on.plan === name ? null : name })}>
                {name}
              </Pill>
            ))}
          </Group>
          <Divider />
          <Group label="Status">
            <Pill on={!on.status} onClick={() => show({ status: null })}>
              All statuses
            </Pill>
            {status.map((f) => (
              <Pill key={f.id} on={on.status === f.id} n={base.filter(f.match).length} onClick={() => show({ status: on.status === f.id ? null : f.id })}>
                {f.label}
              </Pill>
            ))}
          </Group>
          {page === 'leads' && <Divider />}
          {page === 'leads' && <More more={more} on={on} base={base} show={show} />}
        </div>
        {page === 'clients' && (
          <div className="scroll-row -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <More more={more} on={on} base={base} show={show} />
          </div>
        )}
      </div>

      {narrowed && pool.length > 0 && (
        <p role="status" className="mt-5 text-sm text-muted">
          Showing {shown.length} of {base.length}.{' '}
          <button
            type="button"
            onClick={() => {
              setSearch('')
              show({ status: null, more: [], plan: null })
            }}
            className="font-medium text-accent hover:underline"
          >
            Clear filters
          </button>
        </p>
      )}

      {shown.length ? (
        <ul className={`${narrowed ? 'mt-3' : 'mt-6'} flex flex-col gap-2`}>
          {shown.map((lead) => (
            <Row key={lead.id} lead={lead} page={page} onOpen={() => go(page, section ?? 'all', lead.id)} />
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          {narrowed && base.length
            ? 'Nobody matches these filters.'
            : custom
              ? 'No leads here yet. Add one, or open a lead and choose this section.'
              : page === 'clients'
                ? 'No clients yet. People who make an account show up here, and so do leads you make a client.'
                : 'No leads yet. When someone fills in the Get Started form, they show up here. You can also add one yourself.'}
        </p>
      )}
    </div>
  )
}

// Filters that switch on and off, together.
const More = ({ more, on, base, show }) => (
  <div role="group" aria-label="More filters" className="flex gap-1.5 sm:flex-wrap">
    {more.map((f) => {
      const active = on.more.includes(f.id)
      return (
        <Pill key={f.id} on={active} n={base.filter(f.match).length} onClick={() => show({ more: active ? on.more.filter((id) => id !== f.id) : [...on.more, f.id] })}>
          {f.label}
        </Pill>
      )
    })}
  </div>
)
