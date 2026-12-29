import { useState } from 'react'
import { ChevronRight, MessageSquare, Plus } from 'lucide-react'
import { TICKET_KINDS, activeSites, allowanceOf, kindLabel, siteName, ticketStatusOf, updatesUsed, when, titleOf } from './shared.js'

// The sections Support can be narrowed to, also listed under Support in the sidebar.
export const TICKET_SECTIONS = [
  { id: 'open', label: 'Open', match: (t) => t.status === 'open' },
  { id: 'waiting', label: 'Waiting on client', match: (t) => t.status === 'waiting' },
  { id: 'closed', label: 'Closed', match: (t) => t.status === 'closed' },
  { id: 'all', label: 'All tickets', match: () => true },
]

const field = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[15px] text-fg outline-none focus:border-accent'

// Opening a ticket for a client. With `leadId`, the client is fixed (used on a client's own page).
export function NewTicket({ clients, leadId, onCreate, onDone }) {
  const [form, setForm] = useState({ leadId: leadId ?? '', kind: 'update', subject: '', text: '' })
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const ticket = await onCreate(form)
        setBusy(false)
        if (ticket) onDone?.(ticket)
      }}
      className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-5"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {!leadId && (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Client
            <select required value={form.leadId} onChange={set('leadId')} className={field}>
              <option value="">Choose a client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {titleOf(c)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Type
          <select value={form.kind} onChange={set('kind')} className={field}>
            {TICKET_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className={`flex flex-col gap-1.5 text-sm font-medium ${leadId ? 'sm:col-span-2' : ''}`}>
          Subject
          <input required maxLength={150} value={form.subject} onChange={set('subject')} placeholder="e.g. Update the holiday hours" className={field} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        <span>
          What they asked for <span className="font-normal text-muted">(optional, from their email, text or call)</span>
        </span>
        <textarea rows={3} maxLength={4000} value={form.text} onChange={set('text')} className={`${field} resize-y`} />
      </label>
      <div className="flex justify-end gap-2">
        {onDone && (
          <button type="button" onClick={() => onDone(null)} className="h-10 rounded-xl bg-surface-2 px-4 text-sm font-medium hover:bg-line">
            Cancel
          </button>
        )}
        <button type="submit" disabled={busy} className="h-10 rounded-xl bg-invert px-4 text-sm font-medium text-invert-fg disabled:opacity-60">
          {busy ? 'Opening…' : 'Open ticket'}
        </button>
      </div>
    </form>
  )
}

// One clickable ticket row, used here and on a client's page.
export function TicketRow({ ticket, lead, onOpen, showClient = true }) {
  const status = ticketStatusOf(ticket.status)
  const last = ticket.messages?.at(-1)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 text-left transition hover:border-fg/20 hover:bg-surface-2"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`truncate font-semibold ${ticket.status === 'closed' ? 'text-muted' : ''}`}>{ticket.subject}</p>
            <span className={`rounded-lg px-2 py-0.5 text-xs font-medium ${status.style}`}>{status.label}</span>
          </div>
          <p className="mt-0.5 truncate text-sm text-muted">
            {lead?.sites?.length > 1 && ticket.siteId && `${siteName(lead.sites.find((s) => s.id === ticket.siteId) ?? {})} · `}
            {showClient && `${lead ? titleOf(lead) : 'Deleted client'} · `}
            {kindLabel(ticket.kind)} · {last ? `${last.from === 'team' ? 'You' : 'Client'}: ${last.text}` : 'No messages yet'}
          </p>
        </div>
        <div className="hidden shrink-0 text-right text-sm text-muted sm:block">
          <p className="inline-flex items-center gap-1">
            <MessageSquare className="size-3.5" /> {ticket.messages?.length ?? 0}
          </p>
          <p>{when.format(new Date(ticket.updatedAt))}</p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
      </button>
    </li>
  )
}

// `onOpenTicket(ticket)` opens the thread; `onOpen(lead)` opens a client's page.
export default function Support({ leads, tickets, plans, section, go, onCreate, onOpenTicket, onOpen }) {
  const [creating, setCreating] = useState(false)
  const clients = leads.filter((l) => l.status === 'won')
  const byId = Object.fromEntries(leads.map((l) => [l.id, l]))
  const current = TICKET_SECTIONS.find((s) => s.id === section) ?? TICKET_SECTIONS[0]
  const shown = tickets.filter(current.match)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Support</h1>
          <p className="mt-1 text-muted">Every request from a client gets a ticket. Open one to reply, log their messages and close it.</p>
        </div>
        {!creating && (
          <button type="button" onClick={() => setCreating(true)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-invert px-4 text-sm font-medium text-invert-fg">
            <Plus className="size-4" /> New ticket
          </button>
        )}
      </div>

      {creating && (
        <NewTicket
          clients={clients}
          onCreate={onCreate}
          onDone={(ticket) => {
            setCreating(false)
            if (ticket) onOpenTicket(ticket)
          }}
        />
      )}

      <div role="tablist" aria-label="Sections" className="scroll-row -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {TICKET_SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={current.id === s.id}
            onClick={() => go('support', s.id)}
            className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition ${
              current.id === s.id ? 'bg-invert text-invert-fg' : 'bg-surface text-fg/80 hover:text-fg'
            }`}
          >
            {s.label}
            <span className={current.id === s.id ? 'opacity-60' : 'text-muted'}>{tickets.filter(s.match).length}</span>
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className="flex flex-col gap-2">
          {shown.map((t) => (
            <TicketRow key={t.id} ticket={t} lead={byId[t.leadId]} onOpen={() => onOpenTicket(t)} />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          {tickets.length ? 'Nothing here.' : 'No tickets yet. Open one when a client asks for something.'}
        </p>
      )}

      <section aria-labelledby="usage" className="rounded-3xl border border-line bg-surface p-6">
        <h2 id="usage" className="font-semibold">
          Content updates used this month
        </h2>
        {clients.length ? (
          <ul className="mt-3 flex flex-col">
            {clients.map((c) => {
              const allowance = allowanceOf(c, plans)
              const used = updatesUsed(tickets, c.id)
              const over = allowance !== undefined && used > allowance
              return (
                <li key={c.id} className="flex items-center justify-between border-b border-line py-2.5 last:border-0">
                  <button type="button" onClick={() => onOpen(c)} className="text-left text-[15px] hover:text-accent">
                    {titleOf(c)} <span className="text-sm text-muted">· {activeSites(c).map((s) => s.plan || 'No plan').join(', ')}</span>
                  </button>
                  <span className={`text-sm font-medium tabular-nums ${over ? 'text-amber-400' : 'text-fg'}`}>
                    {used} of {allowance ?? '?'}
                    {over && ' (over plan)'}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="mt-3 text-muted">No active clients yet.</p>
        )}
      </section>
    </div>
  )
}
