import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, FileText, Globe, Images, Mail, PauseCircle, Pencil, Plus, Trash2, X } from 'lucide-react'
import { ADD_ONS, billingStart, dayOf, isBilling, lastDay, needsTakingDown, termsAccepted } from '../../../api/src/billing.js'
import EditForm from './EditForm.jsx'
import LiveStatus from './LiveStatus.jsx'
import { OrderHistory, OrderPanel } from './Orders.jsx'
import Pictures from './Pictures.jsx'
import { SiteCard } from './SiteCards.jsx'
import { LATE, buildFeePaid, day, invoiceTotals, invoicesFor, lateness, money, openOrder, siteName, siteStatusOf, stageOf, today, waveInvoiceOf, when } from './shared.js'
import WaveInvoice from './WaveInvoice.jsx'
import { Alert, Row, Section, asDate, button, danger, field, primary, quiet } from './ui.jsx'

// The Websites tab on a client's page: a card for each website, which opens into its full details. Each has its own
// plan, invoices, live status and cancellation.

// In the page's address instead of a website's id, when the tab shows all the cards.
export const ALL_SITES = 'websites'

const invoiceStyle = {
  paid: 'bg-emerald-400/15 text-emerald-400',
  void: 'bg-fg/10 text-muted',
  overdue: 'bg-amber-400/15 text-amber-400',
  due: 'bg-sky-400/15 text-sky-400',
}
const invoiceLabel = { paid: 'Paid', void: 'Void', overdue: 'Overdue', due: 'Due' }

function InvoiceRow({ inv, site, actions }) {
  const onSet = actions.setInvoice
  const wave = waveInvoiceOf(site, inv.id)
  const closed = inv.state === 'paid' || inv.state === 'void'
  const [paying, setPaying] = useState(false)
  const [paidOn, setPaidOn] = useState(today())
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState(false)
  const set = async (body) => {
    setBusy(true)
    const ok = await onSet(inv.id, body)
    setBusy(false)
    if (ok) setPaying(false)
  }

  return (
    <li className="border-b border-line py-3 last:border-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {inv.label}
            {wave?.number && <span className="rounded-lg bg-accent/15 px-2 py-0.5 text-sm font-semibold text-accent">Invoice {wave.number}</span>}
          </p>
          <p className="text-sm text-muted">
            Due {asDate(inv.due)}
            {inv.record?.status === 'paid' && ` · paid ${asDate(inv.record.paidOn)}`}
            {inv.record?.ref && ` · ${inv.record.ref}`}
          </p>
        </div>
        <p className={`w-20 text-right font-semibold tabular-nums ${inv.state === 'void' ? 'text-muted line-through' : ''}`}>{money(inv.amount)}</p>
        <span className={`w-20 rounded-lg px-2 py-1 text-center text-xs font-medium ${invoiceStyle[inv.state]}`}>{invoiceLabel[inv.state]}</span>
        <div className="flex w-full justify-end gap-1 sm:w-auto">
          {inv.state === 'paid' || inv.state === 'void' ? (
            <button type="button" disabled={busy} onClick={() => set({ status: 'open' })} className={quiet}>
              {inv.state === 'paid' ? 'Undo payment' : 'Un-void'}
            </button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => {
                  if (wave?.number && !ref) setRef(`Invoice ${wave.number}`)
                  setPaying((p) => !p)
                }} className={primary}>
                Mark paid
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const why = prompt('Void this invoice (they won’t owe it)? Add a reason, e.g. "Free month".', '')
                  if (why !== null) set({ status: 'void', ref: why })
                }}
                className={quiet}
              >
                Void
              </button>
            </>
          )}
        </div>
      </div>
      {(wave?.id || !closed) && (
        <div className="mt-3">
          <WaveInvoice id={inv.id} invoice={{ label: inv.label, amount: inv.amount, due: inv.due }} made={wave} email={site.email} actions={actions} closed={closed} />
        </div>
      )}
      {paying && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            set({ status: 'paid', paidOn, ref })
          }}
          className="mt-3 flex flex-wrap items-end gap-3 rounded-2xl bg-bg p-4"
        >
          <label className="flex flex-col gap-1 text-sm">
            Paid on
            <input type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={`${field} py-2`} />
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
            Reference <span className="sr-only">(optional)</span>
            <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={100} placeholder="Zelle confirmation or Wave invoice #" className={`${field} py-2`} />
          </label>
          <button type="submit" disabled={busy} className={primary}>
            <Check className="size-4" /> Save payment
          </button>
        </form>
      )}
    </li>
  )
}

function Invoices({ lead, totals, actions }) {
  const invoices = invoicesFor(lead)
  if (!invoices.length) {
    return (
      <Section title="Invoices">
        <p className="text-muted">Choose a plan (or enter fees) with Edit to see this website's invoices.</p>
      </Section>
    )
  }
  return (
    <div className="flex flex-col gap-6">
      {/* One row of three, also on phones. */}
      <div className="grid grid-cols-3 divide-x divide-line overflow-hidden rounded-3xl border border-line bg-surface sm:gap-4 sm:divide-x-0 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent">
        {[
          ['Billed', totals.billed, ''],
          ['Paid', totals.paid, ''],
          ['Overdue', totals.overdue, totals.overdue ? 'text-amber-400' : ''],
        ].map(([label, value, tone]) => (
          <div key={label} className="p-4 sm:rounded-3xl sm:border sm:border-line sm:bg-surface sm:p-5">
            <p className="text-xs text-muted sm:text-sm">{label}</p>
            <p className={`mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-3xl ${tone}`}>{money(value)}</p>
          </div>
        ))}
      </div>
      <Section title="All invoices">
        <p className="-mt-2 mb-2 text-sm text-muted">
          Create each one in Wave, then copy its link or email it. When the Zelle payment arrives, mark it paid here. Void an invoice they won't owe.
        </p>
        <ul>
          {invoices.map((inv) => (
            <InvoiceRow key={inv.id} inv={inv} site={lead} actions={actions} />
          ))}
        </ul>
      </Section>
    </div>
  )
}

function InvoicesDialog({ site, actions, onClose }) {
  const ref = useRef(null)
  useEffect(() => ref.current.showModal(), [])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the dialog itself, not its content, is a click beside it.
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="invoices-title"
      className="m-auto max-h-[92svh] w-[min(96vw,56rem)] overflow-y-auto rounded-3xl border border-line bg-bg p-0 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-bg/90 px-5 py-4 backdrop-blur sm:px-7">
          <div className="min-w-0">
            <h2 id="invoices-title" className="text-xl font-semibold tracking-tight">
              Invoices
            </h2>
            <p className="truncate text-sm text-muted">
              {siteName(site)} · {site.name}
            </p>
          </div>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
          </button>
        </header>
        <div className="p-4 sm:p-7">
          {actions.error && (
            <p role="alert" className="mb-5 rounded-xl border border-red-400/30 bg-red-400/5 px-4 py-3 text-sm text-red-400">
              {actions.error}
            </p>
          )}
          <Invoices lead={site} totals={invoiceTotals(site)} actions={actions} />
        </div>
      </div>
    </dialog>
  )
}

// ---- Payment alerts (the late-payment policy in the Terms) ----

function reminderEmail(lead, late) {
  const first = lead.name?.split(' ')[0] || 'there'
  const items = late.invoices.map((i) => `- ${i.id === 'build' ? 'Build fee' : i.label}: ${money(i.amount)}`).join('\n')
  const policy =
    late.days >= LATE.pause
      ? `\nAs our terms explain, websites are paused once a payment is ${LATE.pause} days late, and the subscription is cancelled after ${LATE.cancel} days. Your site will be back online as soon as the payment arrives.\n`
      : `\nAs a reminder, our terms pause websites once a payment is ${LATE.pause} days late.\n`
  const body = `Hi ${first},\n\nThis is a friendly reminder that ${money(late.owed)} for your website${lead.domain ? ` ${lead.domain}` : ''} is ${late.days} days past due:\n\n${items}\n\nYou can pay by Zelle here: ${location.origin}/pay (please put the invoice number in the memo).\n${policy}\nThank you!\nTabli`
  return `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(`Payment reminder: ${money(late.owed)} past due`)}&body=${encodeURIComponent(body)}`
}

function PaymentAlerts({ lead, actions, openInvoices }) {
  if (lead.status !== 'won') return null
  const late = lateness(lead)
  const paused = lead.siteStatus === 'paused'
  const remind = (
    <a href={reminderEmail(lead, late)} className={`${button} bg-invert text-invert-fg`}>
      <Mail className="size-4" /> Email reminder
    </a>
  )
  const pause = async () => {
    if (!confirm(`Mark ${siteName(lead)} as paused for non-payment?`)) return
    if (await actions.change({ siteStatus: 'paused' })) {
      actions.addNote(`${siteName(lead)} paused for non-payment: ${money(late.owed)}, ${late.days} days late. Remember to take the site offline.`)
    }
  }
  const unpause = async () => {
    if (await actions.change({ siteStatus: 'live' })) actions.addNote(`${siteName(lead)} unpaused. Remember to put the site back online.`)
  }

  return (
    <>
      {lead.siteStatus === 'offline' && (
        <Alert tone="amber" actions={<button type="button" onClick={() => actions.change({ siteStatus: 'live' })} className={`${button} bg-surface-2 hover:bg-line`}>It’s back online</button>}>
          <strong className="font-semibold">Their website is marked offline,</strong> but their subscription is active. Put it back online.
        </Alert>
      )}
      {!buildFeePaid(lead) && (
        <Alert tone="amber" actions={<button type="button" onClick={openInvoices} className={`${button} bg-surface-2 hover:bg-line`}>Record payment</button>}>
          <strong className="font-semibold">Build fee not paid yet.</strong> Don't start work until it arrives.
        </Alert>
      )}

      {late.days >= LATE.pause ? (
        <Alert
          tone="red"
          actions={
            <>
              {remind}
              {paused ? (
                <button type="button" onClick={unpause} className={`${button} bg-surface-2 hover:bg-line`}>
                  Unpause site
                </button>
              ) : (
                <button type="button" onClick={pause} className={`${button} bg-red-500 text-white hover:bg-red-600`}>
                  <PauseCircle className="size-4" /> Pause site
                </button>
              )}
            </>
          }
        >
          <strong className="font-semibold">
            {money(late.owed)} is {late.days} days late.
          </strong>{' '}
          {paused
            ? 'Their site is marked as paused.'
            : late.days >= LATE.cancel
              ? `Your policy: pause the site, and cancel after ${LATE.cancel} days.`
              : `Your policy: pause the site after ${LATE.pause} days.`}
          {late.days >= LATE.cancel && ' Consider cancelling the subscription.'}
        </Alert>
      ) : late.days >= LATE.remind ? (
        <Alert tone="amber" actions={remind}>
          <strong className="font-semibold">
            {money(late.owed)} is {late.days} days late.
          </strong>{' '}
          Send a reminder. The site gets paused at {LATE.pause} days.
        </Alert>
      ) : late.days > 0 ? (
        <Alert tone="sky">
          {money(late.owed)} was due {late.days} day{late.days === 1 ? '' : 's'} ago.
        </Alert>
      ) : (
        paused && (
          <Alert tone="sky" actions={<button type="button" onClick={unpause} className={`${button} bg-surface-2 hover:bg-line`}>Unpause site</button>}>
            Their site is marked as paused, and nothing is overdue.
          </Alert>
        )
      )}
    </>
  )
}

// ---- One website ----

// Your record of what they agreed to, and when.
function TermsStatus({ site }) {
  const terms = termsAccepted(site)
  if (!terms) return <span className="text-amber-400">{site.accountId ? 'Not yet. Their portal asks them.' : 'Not yet. Their portal asks them once they sign up.'}</span>
  return (
    <details>
      <summary className="cursor-pointer">{when.format(new Date(terms.at))}</summary>
      <p className="mt-2 text-left text-sm text-muted">
        {terms.how === 'order' ? 'Ticked when they ordered' : `Ticked in their portal, signed in as ${terms.email}`}. Terms of Service{terms.date && ` dated ${terms.date}`}
        {terms.monthlyFee != null && `, ${terms.plan || 'no plan'}, ${money(terms.buildFee ?? 0)} build fee and ${money(terms.monthlyFee)}/mo`}. {terms.text && `They also ticked: “${terms.text}”`}
      </p>
    </details>
  )
}

function SiteDetails({ site }) {
  const ordered = site.orders?.findLast((o) => o.design && o.status === 'paid') // what they asked for in the portal
  const addOn = site.orders?.findLast((o) => o.status === 'paid' && o.plan === site.plan)?.addOn
  const totals = invoiceTotals(site)
  const stage = stageOf(site.progress?.at(-1)?.stage)
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Subscription">
        <Row label="Plan">{site.plan || <span className="text-muted">Not chosen</span>}</Row>
        {addOn && <Row label="They chose">{ADD_ONS[addOn]}</Row>}
        <Row label="Fees">
          {site.monthlyFee == null ? (
            <span className="text-amber-400">Choose a plan with Edit</span>
          ) : (
            `${money((site.buildFee ?? 0) + (site.upgrades ?? []).reduce((s, u) => s + u.amount, 0))} build · ${money(site.monthlyFee)}/mo`
          )}
        </Row>
        <Row label="Started">{day.format(new Date(site.wonAt))}</Row>
        <Row label="Agreement">{site.managed ? 'Managed website' : 'Original terms (they own the website)'}</Row>
        <Row label="Monthly billing">
          {billingStart(site) ? `${billingStart(site) > today() ? 'Starts' : 'Since'} ${asDate(billingStart(site))}` : <span className="text-muted">Starts at launch</span>}
        </Row>
        <Row label="Terms accepted"><TermsStatus site={site} /></Row>
        {site.cancelledAt && <Row label="Cancelled">{day.format(new Date(site.cancelledAt))}</Row>}
        <Row label="Paid / billed">
          {money(totals.paid)} of {money(totals.billed)}
          {totals.overdue > 0 && <span className="text-amber-400"> · {money(totals.overdue)} overdue</span>}
        </Row>
      </Section>
      <Section title="Website">
        {ordered && <Row label="Website type">{ordered.design}</Row>}
        {ordered?.notes && <Row label="What they asked for"><span className="whitespace-pre-wrap">{ordered.notes}</span></Row>}
        <Row label="Address">{site.domain || <span className="text-muted">Not set</span>}</Row>
        <Row label="Status">{siteStatusOf(site.siteStatus)?.label ?? <span className="text-muted">Not set</span>}</Row>
        <Row label="Live status">{stage?.label ?? <span className="text-muted">Not started</span>}</Row>
        {site.estimatedStart && <Row label="Estimated start">{asDate(site.estimatedStart)}</Row>}
        {site.estimatedLaunch && <Row label="Estimated launch">{asDate(site.estimatedLaunch)}</Row>}
        <Row label="Launched">{site.launchedOn ? asDate(site.launchedOn) : <span className="text-muted">Not yet</span>}</Row>
        {site.contact && (
          <Row label="Linked from">
            {site.contact.business || site.contact.name}, {site.contact.email}
          </Row>
        )}
      </Section>
      {site.orders?.length > 0 && (
        <div className="lg:col-span-2">
          <Section title="Orders">
            <OrderHistory lead={site} />
          </Section>
        </div>
      )}
    </div>
  )
}

function SitePanel({ site, plans, actions, onOpenChat }) {
  const [tab, setTab] = useState('Details')
  const [editing, setEditing] = useState(false)
  const [picturesOpen, setPicturesOpen] = useState(false)
  const [invoicesOpen, setInvoicesOpen] = useState(false)
  const unpaid = invoicesFor(site).filter((i) => i.state === 'due' || i.state === 'overdue')
  const order = openOrder(site)
  const name = siteName(site)
  const extra = Boolean(site.clientId) // not the first website, which is part of the client's own record
  return (
    <section aria-label={name} className="mt-4">
      <SiteCard site={site} check={actions.canPreview} getPictures={actions.pictures}>
          <button type="button" onClick={() => setEditing(true)} className={primary}>
            <Pencil className="size-4" /> Edit
          </button>
          <button type="button" onClick={() => setPicturesOpen(true)} className={quiet}>
            <Images className="size-4" /> Pictures{site.pictures?.length > 0 && ` (${site.pictures.length})`}
          </button>
          {picturesOpen && <Pictures site={site} actions={actions} onClose={() => setPicturesOpen(false)} />}
          {site.status === 'cancelled' ? (
            <button type="button" onClick={() => actions.change({ status: 'won' })} className={quiet}>
              Restart subscription
            </button>
          ) : (
            !site.cancelRequest && (
              <button
                type="button"
                onClick={() =>
                  confirm(
                    `Cancel the subscription for ${name}? It ends after ${asDate(lastDay(site))}, the last day of the month they're in or have paid for. You or they can undo it until then.${order ? ' Their open upgrade order is cancelled too.' : ''}`,
                  ) && actions.cancelSubscription()
                }
                className={danger}
              >
                <X className="size-4" /> Cancel subscription
              </button>
            )
          )}
          {extra && site.contact && (
            <button type="button" onClick={() => confirm(`Unlink ${name}? It becomes the separate client ${site.contact.business || site.contact.name} again. Messages and tickets stay here.`) && actions.unlink()} className={danger}>
              Unlink
            </button>
          )}
          {extra && !site.contact && (
            <button type="button" onClick={() => confirm(`Delete ${name} and its invoices? This can't be undone. To end a subscription, cancel it instead.`) && actions.remove()} aria-label="Delete website" className={danger}>
              <Trash2 className="size-4" />
            </button>
          )}
      </SiteCard>

      {site.status === 'won' && site.cancelRequest && (
        <Alert
          tone="red"
          actions={
            <>
              <button type="button" onClick={actions.keepSubscription} className={quiet}>
                Keep subscription
              </button>
              <button
                type="button"
                onClick={() => confirm(`End the subscription for ${name} today? They may have paid up to ${asDate(site.cancelRequest.endsOn)}.`) && actions.change({ status: 'cancelled' })}
                className={`${button} bg-red-500 text-white hover:bg-red-600`}
              >
                End now
              </button>
            </>
          }
        >
          <strong className="font-semibold">Ends after {asDate(site.cancelRequest.endsOn)}.</strong> {site.cancelRequest.by === 'team' ? 'You' : 'They'} cancelled on{' '}
          {when.format(new Date(site.cancelRequest.at))}. It ends by itself; take the website offline the day after.
          {site.cancelRequest.reason && ` Their reason: “${site.cancelRequest.reason}”`}
        </Alert>
      )}
      {needsTakingDown(site) && (
        <Alert
          tone="red"
          actions={
            <button type="button" onClick={() => actions.change({ siteStatus: 'offline' })} className={`${button} bg-red-500 text-white hover:bg-red-600`}>
              It’s offline now
            </button>
          }
        >
          <strong className="font-semibold">Take this website offline.</strong> Its subscription ended on {asDate(dayOf(site.cancelledAt))}. Stop any repeating invoice in Wave too.
        </Alert>
      )}
      <OrderPanel lead={site} actions={actions} />
      <PaymentAlerts
        lead={site}
        actions={actions}
        openInvoices={() => setInvoicesOpen(true)}
      />

      {editing ? (
        <div className="mt-6">
          <EditForm part="website" lead={site} plans={plans} onSave={actions.change} onClose={() => setEditing(false)} />
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" aria-label={name} className="flex gap-2">
            {['Details', 'Live Status'].map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`h-9 rounded-xl px-3.5 text-sm font-medium transition ${tab === t ? 'bg-invert text-invert-fg' : 'bg-surface text-fg/80 hover:text-fg'}`}
              >
                {t}
              </button>
            ))}
          </div>
            <button type="button" onClick={() => setInvoicesOpen(true)} className={primary}>
              <FileText className="size-4" /> View all invoices
              {unpaid.length > 0 && (
                <span className={`rounded-full px-2 text-xs font-semibold ${unpaid.some((i) => i.state === 'overdue') ? 'bg-amber-400 text-black' : 'bg-accent text-white'}`} aria-label={`${unpaid.length} unpaid`}>
                  {unpaid.length}
                </span>
              )}
            </button>
          </div>
          <div className="mt-6">
            {tab === 'Live Status' && <LiveStatus lead={site} buildFeePaid={buildFeePaid(site)} onMove={actions.moveProgress} onOpenChat={onOpenChat} />}
            {tab === 'Details' && <SiteDetails site={site} />}
          </div>
        </>
      )}
      {invoicesOpen && <InvoicesDialog site={site} actions={actions} onClose={() => setInvoicesOpen(false)} />}
    </section>
  )
}

// `selected` is the open website's id, or ALL_SITES. `actionsFor(site)` is everything that can be done to one.
export default function Websites({ client, plans, selected, onSelect, actionsFor, onAdd, onOpenChat }) {
  const { sites } = client
  const site = sites.find((s) => s.id === selected)
  const monthly = sites.filter((s) => isBilling(s)).reduce((sum, s) => sum + (s.monthlyFee ?? 0), 0)
  if (site) {
    return (
      <div>
        <button type="button" onClick={() => onSelect(ALL_SITES)} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" /> All websites
        </button>
        <SitePanel key={site.id} site={site} plans={plans} actions={actionsFor(site)} onOpenChat={onOpenChat} />
      </div>
    )
  }
  if (!sites.length) {
    return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed border-line px-6 py-14 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent">
          <Globe className="size-6" />
        </span>
        <h2 className="mt-4 text-lg font-semibold">No website yet</h2>
        <p className="mt-1 max-w-sm text-[15px] text-muted">Set up their plan and website, then create the first invoices.</p>
        <button type="button" onClick={onAdd} className={`mt-5 ${primary}`}>
          <Plus className="size-4" /> Add website
        </button>
      </div>
    )
  }
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {sites.length} website{sites.length === 1 ? '' : 's'} · {money(monthly)}/mo billing now
        </p>
        <button type="button" onClick={onAdd} className={quiet}>
          <Plus className="size-4" /> Add website
        </button>
      </div>
      <ul aria-label="Websites" className="mt-4 flex flex-col gap-5">
        {sites.map((s) => (
          <li key={s.id}>
            <SiteCard site={s} check={actionsFor(s).canPreview} getPictures={actionsFor(s).pictures} onOpen={() => onSelect(s.id)} />
          </li>
        ))}
      </ul>
    </div>
  )
}
