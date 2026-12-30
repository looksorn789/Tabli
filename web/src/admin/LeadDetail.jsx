import { useState } from 'react'
import { showPhone } from '../../../api/src/phone.js'
import { ArrowLeft, Check, FileText, Globe, Mail, MessageCircle, Pencil, Phone, Trash2 } from 'lucide-react'
import EditForm from './EditForm.jsx'
import Files from './Files.jsx'
import LinkPanel from './LinkPanel.jsx'
import NewWebsite from './NewWebsite.jsx'
import { OrderHistory, OrderPanel } from './Orders.jsx'
import { STATUSES, activeSites, allowanceOf, badgeFor, clientSince, clientTotals, day, isClient, money, onClientsPage, openOrder, planPrices, portalLabel, updatesUsed, when, titleOf } from './shared.js'
import { NewTicket, TicketRow } from './Support.jsx'
import { Alert, Row, Section, asDate, danger, field, primary, quiet } from './ui.jsx'
import { SmallSiteCard } from './SiteCards.jsx'
import Websites, { ALL_SITES } from './Websites.jsx'

const websiteUrl = (site) => (/^https?:\/\//i.test(site) ? site : `https://${site}`)

// ---- Overview ----

function Overview({ lead, onEdit, onUnlink, onOpenSite }) {
  const client = isClient(lead)
  const totals = clientTotals(lead)
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex justify-end lg:col-span-2">
        <button type="button" onClick={onEdit} className={primary}>
          <Pencil className="size-4" /> Edit
        </button>
      </div>
      <Section title="Contact">
        <Row label="Name">{lead.name}</Row>
        <Row label="Phone">
          <a href={lead.phone ? `tel:${lead.phone.replace(/[^\d+]/g, '')}` : undefined} className="inline-flex items-center gap-1.5 hover:text-accent">
            <Phone className="size-4 text-muted" /> {showPhone(lead.phone) || 'Not given yet'}
          </a>
        </Row>
        <Row label="Email">
          <a href={lead.email ? `mailto:${lead.email}` : undefined} className="inline-flex items-center gap-1.5 hover:text-accent">
            <Mail className="size-4 text-muted" /> {lead.email || 'Not given yet'}
          </a>
        </Row>
        <Row label="Current website">
          {lead.website ? (
            <a href={websiteUrl(lead.website)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-accent">
              <Globe className="size-4 text-muted" /> {lead.website}
            </a>
          ) : (
            <span className="text-muted">None</span>
          )}
        </Row>
      </Section>

      <Section title={client ? 'Account' : 'Status'}>
        {!client && <Row label="Plan">
          {/* An enquiry's plan is only what they were interested in; an order isn't theirs until it's paid. */}
          {!client && openOrder(lead) ? `${openOrder(lead).plan} (not active yet)` : lead.status === 'signup' ? <span className="text-muted">None yet{lead.plan && `, asked about ${lead.plan}`}</span> : lead.plan || <span className="text-muted">Not chosen</span>}
        </Row>}
        {onClientsPage(lead) && <Row label="Client portal">{lead.accountId ? `Yes, since ${day.format(new Date(lead.accountAt))}` : <span className="text-muted">No account yet</span>}</Row>}
        {lead.accountId && lead.linkedAt && (
          <Row label="Linked account">
            {lead.accountEmail}{' '}
            <button
              type="button"
              onClick={() => confirm(`Unlink ${lead.accountEmail} from ${titleOf(lead)}? They won’t see this plan or its invoices any more. Messages and tickets stay here.`) && onUnlink()}
              className="ml-2 text-sm font-medium text-red-400 underline-offset-2 hover:underline"
            >
              Unlink
            </button>
          </Row>
        )}
        {lead.accountId && (
          <Row label="Signed up with">
            {portalLabel(lead)}
            {lead.signInWith?.length > 1 && <span className="text-muted"> (also uses {lead.signInWith.slice(1).join(' and ')})</span>}
          </Row>
        )}
        {client && (
          <>
            <Row label="Client since">{day.format(new Date(clientSince(lead)))}</Row>
            <Row label="Websites">{lead.sites.length}</Row>
            <Row label="Monthly fees">{money(activeSites(lead).reduce((s, w) => s + (w.monthlyFee ?? 0), 0))}/mo</Row>
            <Row label="Paid / billed">
              {money(totals.paid)} of {money(totals.billed)}
              {totals.overdue > 0 && <span className="text-amber-400"> · {money(totals.overdue)} overdue</span>}
            </Row>
          </>
        )}
        {!client && (
          <>
            <Row label={lead.addedByYou ? 'Added' : 'Enquired'}>{when.format(new Date(lead.createdAt))}</Row>
            <Row label="Follow up">{lead.followUpOn ? asDate(lead.followUpOn) : <span className="text-muted">Not set</span>}</Row>
          </>
        )}
      </Section>

      {client && (
        <div className="lg:col-span-2">
          <h2 className="mb-3 font-semibold">Websites</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {lead.sites.map((s) => (
              <li key={s.id}>
                <SmallSiteCard site={s} onClick={() => onOpenSite(s.id)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {lead.accountId && !client && (
        <div className="lg:col-span-2">
          <Section title="Orders">
            <OrderHistory lead={lead} />
          </Section>
        </div>
      )}

      <div className="lg:col-span-2">
        <Section title={lead.addedByYou ? 'About them' : 'Their enquiry'}>
          <p className="text-sm text-muted">{when.format(new Date(lead.createdAt))}</p>
          <p className="mt-2 leading-relaxed whitespace-pre-wrap">{lead.message}</p>
        </Section>
      </div>
    </div>
  )
}

// ---- Support ----

function SupportTab({ lead, plans, tickets, onOpenTicket, onCreateTicket }) {
  const [creating, setCreating] = useState(false)
  const allowance = allowanceOf(lead, plans)
  const used = updatesUsed(tickets, lead.id)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${allowance !== undefined && used > allowance ? 'text-amber-400' : 'text-muted'}`}>
          {used} of {allowance ?? '?'} content updates used this month
        </p>
        {!creating && (
          <button type="button" onClick={() => setCreating(true)} className={primary}>
            New ticket
          </button>
        )}
      </div>
      {creating && (
        <NewTicket
          leadId={lead.id}
          onCreate={onCreateTicket}
          onDone={(ticket) => {
            setCreating(false)
            if (ticket) onOpenTicket(ticket)
          }}
        />
      )}
      {tickets.length ? (
        <ul className="flex flex-col gap-2">
          {tickets.map((t) => (
            <TicketRow key={t.id} ticket={t} lead={lead} showClient={false} onOpen={() => onOpenTicket(t)} />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">No tickets yet.</p>
      )}
    </div>
  )
}

// ---- Notes ----

function Notes({ lead, onAdd, onDelete }) {
  const [text, setText] = useState('')
  const notes = [...(lead.notes ?? [])].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Section title="Notes">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (await onAdd(text)) setText('')
        }}
        className="flex flex-col gap-3"
      >
        <textarea required maxLength={4000} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Calls, decisions, where their logins are kept…" aria-label="New note" className={`${field} resize-y`} />
        <button type="submit" className={`${primary} self-end`}>
          Add note
        </button>
      </form>
      {notes.length ? (
        <ul className="mt-4">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start gap-3 border-b border-line py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="leading-relaxed whitespace-pre-wrap">{n.text}</p>
                <p className="mt-1 text-sm text-muted">{when.format(new Date(n.at))}</p>
              </div>
              <button type="button" onClick={() => confirm('Delete this note?') && onDelete(n.id)} aria-label="Delete note" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-red-400/10 hover:text-red-400">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-muted">No notes yet.</p>
      )}
    </Section>
  )
}

// ---- The page ----

// `tickets` are this person's support tickets; `onOpenTicket(ticket)` opens one.
// `lead` is a person from groupClients: a client has `sites`. `site` is the website to open.
export default function LeadDetail({ lead, leads, page, site, sections, plans, tickets, onOpenTicket, onOpenChat, back, actions, actionsFor, onSelectSite }) {
  const client = isClient(lead)
  const tabs = client ? ['Overview', 'Websites', 'Files', 'Support', 'Notes'] : lead.accountId ? ['Overview', 'Websites', 'Support', 'Notes'] : ['Overview', 'Notes']
  const ownPlan = lead.sites.some((s) => s.id === lead.id) // otherwise their own record may still have a first order
  const order = openOrder(lead)
  const requested = !ownPlan && order // a website they ordered in the portal, until it's paid
  const [tab, setTab] = useState(site || requested ? 'Websites' : 'Overview')
  const [adding, setAdding] = useState(null) // the pop-up for a new website; { siteId } goes straight to its invoices
  const [editing, setEditing] = useState(false) // the Overview's Edit form
  const current = tabs.includes(tab) ? tab : 'Overview'
  const totals = clientTotals(lead)
  const status = badgeFor(lead)

  function openTab(t) {
    setTab(t)
    setEditing(false)
    if (tabs.includes('Websites')) onSelectSite(t === 'Websites' ? ALL_SITES : null) // so a reload stays here
  }

  function setStatus(next) {
    const changes = { status: next }
    // Becoming a client locks in today's price for their plan, unless they already have fees.
    if (next === 'won' && lead.monthlyFee == null) Object.assign(changes, planPrices(plans, lead.plan))
    return next === 'won' ? actions.makeClient(changes) : actions.change(changes)
  }

  async function makeClient() {
    // Clients go by their full name, and their invoices are worked out from the plan.
    if (lead.name) {
      if (lead.accountId || !lead.plan) return setAdding({})
      if (await setStatus('won')) setAdding({ siteId: lead.id }) // on to their first invoices
      return
    }
    alert('Add their full name first.')
    setTab('Overview')
    setEditing(true)
  }

  return (
    <div>
      <button type="button" onClick={back} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> {page === 'clients' ? 'Clients' : 'Leads'}
      </button>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">{titleOf(lead)}</h1>
            <span className={`rounded-lg px-2.5 py-1 text-sm font-medium ${status.style}`}>{status.label}</span>
          </div>
          <p className="mt-1 text-muted">
            {client ? '' : onClientsPage(lead) ? lead.business && `${lead.business} · ` : lead.name && `${lead.name} · `}
            {client
              ? `${lead.sites.length} website${lead.sites.length === 1 ? '' : 's'} · ${money(activeSites(lead).reduce((s, w) => s + (w.monthlyFee ?? 0), 0))}/mo`
              : !lead.accountId ? lead.plan || 'No plan' : order ? `${order.plan} requested` : 'No plan'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lead.accountId && (
            <button type="button" onClick={() => onOpenChat(lead)} className={quiet}>
              <MessageCircle className="size-4" /> Message
            </button>
          )}
          {!client && !lead.accountId && sections.length > 0 && (
            <select aria-label="Section" value={sections.some((s) => s.id === lead.sectionId) ? lead.sectionId : ''} onChange={(e) => actions.change({ sectionId: e.target.value })} className="h-10 max-w-48 cursor-pointer rounded-xl bg-surface-2 px-3 text-sm font-medium outline-none">
              <option value="">No section</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {!client && (
            <>
              {lead.status !== 'signup' && (
              <select
                aria-label="Status"
                value={lead.status}
                onChange={(e) => (e.target.value === 'won' ? makeClient() : setStatus(e.target.value))}
                className={`h-10 cursor-pointer rounded-xl border-0 px-3 text-sm font-medium outline-none ${status.style}`}
              >
                {STATUSES.filter((s) => s.id !== 'cancelled' && s.id !== 'signup').map((s) => (
                  <option key={s.id} value={s.id} className="bg-surface text-fg">
                    {s.label}
                  </option>
                ))}
              </select>
              )}
              {/* Someone with an order becomes a client when you confirm its payment, not here. */}
              {!order && (
              <button
                type="button"
                onClick={makeClient}
                className={primary}
              >
                <Check className="size-4" /> Make client
              </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => confirm(`Delete ${titleOf(lead)} and everything about them${lead.accountId ? ', including their login' : ''}? This can't be undone.`) && actions.remove()}
            aria-label="Delete"
            className={danger}
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      {requested && current !== 'Websites' && (
        <Alert
          tone="sky"
          actions={
            <button type="button" onClick={() => openTab('Websites')} className={primary}>
              <FileText className="size-4" /> {order.status === 'awaiting_invoice' ? 'View request' : 'View order'}
            </button>
          }
        >
          <strong className="font-semibold">{order.status === 'awaiting_invoice' ? 'They requested an invoice.' : 'Waiting for their payment.'}</strong> {order.design && `${order.design}, `}
          {order.plan} plan, {money(order.oneTime)} build fee.
        </Alert>
      )}
      <LinkPanel lead={lead} leads={leads} actions={actions} onCreate={() => setAdding({})} />
      {adding && (
        <NewWebsite lead={lead} siteId={adding.siteId} plans={plans} actions={actions} actionsFor={actionsFor} onAdded={() => setTab('Websites')} onClose={() => setAdding(null)} />
      )}

      <div role="tablist" aria-label="Sections" className="scroll-row -mx-4 mt-6 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {tabs.map((t) => {
          const count = t === 'Support' ? tickets.filter((x) => x.status !== 'closed').length : t === 'Notes' ? (lead.notes ?? []).length : 0
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={current === t}
              onClick={() => openTab(t)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-[15px] font-medium transition sm:px-4 ${
                current === t ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'
              }`}
            >
              {t}
              {t === 'Websites' && totals.overdue > 0 && <span className="size-2 rounded-full bg-amber-400" aria-label="overdue" />}
              {count > 0 && <span className="rounded-full bg-surface-2 px-2 text-xs text-muted">{count}</span>}
            </button>
          )
        })}
      </div>

      <div className="mt-6">
        {current === 'Overview' &&
          (editing ? (
            <EditForm part={client ? 'contact' : 'all'} lead={lead} plans={plans} onSave={actions.change} onClose={() => setEditing(false)} />
          ) : (
            <Overview
              lead={lead}
              onEdit={() => setEditing(true)}
              onUnlink={actions.unlink}
              onOpenSite={(id) => {
                setTab('Websites')
                onSelectSite(id)
              }}
            />
          ))}
        {current === 'Websites' && !ownPlan && (
          <OrderPanel
            lead={lead}
            actions={{
              ...actions,
              // Once it's paid they have a website, which is where the next steps are.
              orderStep: async (id, step, body) => {
                if ((await actions.orderStep(id, step, body)) && step === 'pay') onSelectSite(lead.id)
              },
            }}
          />
        )}
        {current === 'Websites' && (lead.sites.length > 0 || !order) && (
          <Websites client={lead} plans={plans} selected={site} onSelect={onSelectSite} actionsFor={actionsFor} onAdd={() => setAdding({})} onOpenChat={() => onOpenChat(lead)} />
        )}
        {current === 'Files' && <Files sites={lead.sites ?? []} name={lead.name} hasPortal={Boolean(lead.accountId)} actions={actions} />}
        {current === 'Support' && (
          <SupportTab lead={lead} plans={plans} tickets={tickets} onOpenTicket={onOpenTicket} onCreateTicket={actions.createTicket} />
        )}
        {current === 'Notes' && <Notes lead={lead} onAdd={actions.addNote} onDelete={actions.deleteNote} />}
      </div>
    </div>
  )
}
