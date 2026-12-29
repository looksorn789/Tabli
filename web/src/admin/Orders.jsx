import { useState } from 'react'
import { showPhone } from '../../../api/src/phone.js'
import { Ban, Check, Copy, FileText, X } from 'lucide-react'
import { DesignExample } from '../components/Designs.jsx'
import { designOf } from '../designs.js'
import { ADD_ONS } from '../../../api/src/billing.js'
import { useSettings } from '../useSettings.js'
import WaveInvoice from './WaveInvoice.jsx'
import { isoDay, money, openOrder, orderStatusOf, today, when } from './shared.js'
import { Row } from './ui.jsx'

const field = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2 text-[15px] text-fg outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30'
const label = 'flex flex-col gap-1 text-sm'
const button = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition disabled:opacity-50'
const primary = `${button} bg-invert text-invert-fg hover:-translate-y-0.5`
const quiet = `${button} bg-surface-2 text-fg hover:bg-line`

const inDays = (n) => isoDay(new Date(Date.now() + n * 864e5))

// Text for the notes box of the Wave invoice, so it says how to pay.
const waveNotes = (order, payment) =>
  [
    `Tabli order ${order.id}`,
    order.type === 'upgrade' ? `Upgrade from ${order.fromPlan} to ${order.plan} (one time): ${money(order.oneTime)}` : `${order.plan} website setup (one time): ${money(order.oneTime)}`,
    '',
    `Pay by Zelle to ${payment.zelle}${payment.zelleName ? ` (${payment.zelleName})` : ''}.`,
    'Write this invoice number in the Zelle memo so we can match your payment.',
    `How to pay: ${location.origin}/pay`,
  ].join('\n')

function CopyNotes({ order }) {
  const payment = useSettings()?.payment
  const [copied, setCopied] = useState(false)
  if (!payment) return null
  const text = waveNotes(order, payment)
  return (
    <div className="rounded-2xl bg-bg p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">Paste into the Wave invoice notes</p>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})
          }}
          className={quiet}
        >
          {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="mt-2 text-sm whitespace-pre-wrap text-muted">{text}</p>
    </div>
  )
}

function SendInvoice({ order, lead, actions }) {
  const onStep = actions.orderStep
  const made = lead.waveInvoices?.[order.id]
  const [typed, setInvoiceNumber] = useState(null)
  const invoiceNumber = typed ?? made?.number ?? ''
  const [busy, setBusy] = useState(false)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        await onStep(order.id, 'invoice', { invoiceNumber })
        setBusy(false)
      }}
      className="flex flex-col gap-4"
    >
      <p className="text-[15px]">
        <strong className="font-semibold">Next:</strong> create the {money(order.oneTime)} invoice in Wave and email it to them. Or copy its link, send it yourself, and then choose “I’ve sent the invoice”.
      </p>
      <div>
        <WaveInvoice id={order.id} invoice={{ amount: order.oneTime }} made={made} email={lead.email} actions={actions} />
      </div>
      {!made?.id && (
        <details>
          <summary className="cursor-pointer text-sm text-muted hover:text-fg">Made it in Wave yourself?</summary>
          <div className="mt-3">
            <CopyNotes order={order} />
          </div>
        </details>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${label} min-w-48 flex-1`}>
          Wave invoice number
          <input required maxLength={40} value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="INV-0012" className={field} />
        </label>
        <button type="submit" disabled={busy} className={primary}>
          <FileText className="size-4" /> I've sent the invoice
        </button>
      </div>
    </form>
  )
}

function ConfirmPayment({ order, onStep }) {
  const upgrade = order.type === 'upgrade'
  const [form, setForm] = useState({ paidOn: today(), reference: '', estimatedStart: inDays(3), estimatedLaunch: inDays(24), reconciled: false })
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        await onStep(order.id, 'pay', form)
        setBusy(false)
      }}
      className="flex flex-col gap-4"
    >
      <p className="text-[15px]">
        <strong className="font-semibold">Next:</strong> when {money(order.oneTime)} for {order.invoiceNumber} arrives in Zelle, confirm it here.{' '}
        {upgrade ? `That moves them to ${order.plan}.` : 'That makes them a client and puts the project in your build queue. Monthly billing starts later, when the website launches.'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>
          Paid on
          <input type="date" required value={form.paidOn} onChange={set('paidOn')} className={field} />
        </label>
        <label className={label}>
          Zelle confirmation (optional)
          <input maxLength={100} value={form.reference} onChange={set('reference')} className={field} />
        </label>
        {!upgrade && (
          <>
            <label className={label}>
              Estimated start
              <input type="date" required value={form.estimatedStart} onChange={set('estimatedStart')} className={field} />
            </label>
            <label className={label}>
              Estimated launch
              <input type="date" required min={form.estimatedStart} value={form.estimatedLaunch} onChange={set('estimatedLaunch')} className={field} />
            </label>
          </>
        )}
      </div>
      <label className="flex items-center gap-2.5 text-[15px]">
        <input type="checkbox" checked={form.reconciled} onChange={(e) => setForm((f) => ({ ...f, reconciled: e.target.checked }))} className="size-4 accent-accent" />
        I've recorded this payment in Wave too
      </label>
      <button type="submit" disabled={busy} className={`${primary} self-start`}>
        <Check className="size-4" /> Confirm payment
      </button>
    </form>
  )
}

export function OrderBadge({ order }) {
  const s = orderStatusOf(order.status)
  return <span className={`rounded-lg px-2 py-0.5 text-xs font-medium ${s.style}`}>{s.label}</span>
}

// Everything they chose and told us in the portal.
function OrderDetails({ order, lead }) {
  return (
    <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      {order.design && (
        <figure>
          <DesignExample design={designOf(order.design)} className="rounded-2xl border border-line" />
          <figcaption className="mt-2 text-sm text-muted">{designOf(order.design)?.image ? 'The example they picked. Click it to see it bigger.' : 'No example picture for this one.'}</figcaption>
        </figure>
      )}
      <div className={`min-w-0 ${order.design ? '' : 'lg:col-span-2'}`}>
        {order.design && <Row label="Website type">{order.design}</Row>}
        <Row label="Plan">{order.type === 'upgrade' ? `${order.fromPlan} to ${order.plan}` : order.plan}</Row>
        <Row label={order.type === 'upgrade' ? 'One-time difference' : 'Build fee'}>{money(order.oneTime)}</Row>
        <Row label="Monthly fee">{money(order.monthly)}/mo</Row>
        {order.addOn && <Row label="They chose"><strong className="font-semibold">{ADD_ONS[order.addOn]}</strong></Row>}
        {order.type !== 'upgrade' && (
          <>
            <Row label="Business">{lead.business || <span className="text-muted">None given</span>}</Row>
            <Row label="Current website">{lead.website || <span className="text-muted">None</span>}</Row>
            <Row label="Phone">{showPhone(lead.phone)}</Row>
            <Row label="Email">{lead.email}</Row>
          </>
        )}
      </div>
      <div className="flex flex-col gap-3 text-[15px] lg:col-span-2">
        {order.design && (
          <div className="rounded-2xl bg-bg p-4">
            <p className="text-sm text-muted">What they told us</p>
            <p className="mt-1 whitespace-pre-wrap">{order.notes || <span className="text-muted">They didn’t add any notes.</span>}</p>
          </div>
        )}
        {order.limits && (
          <p className="flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4">
            <Ban className="mt-1 size-4 shrink-0 text-amber-400" />
            <span>
              {order.limits} <span className="text-muted">They ticked that they understand this.</span>
            </span>
          </p>
        )}
        <details>
          <summary className="cursor-pointer text-sm text-muted hover:text-fg">What’s in the plan, and what they agreed to</summary>
          <div className="mt-3 flex flex-col gap-2 text-sm">
            {order.features?.length > 0 && <p><span className="text-muted">{order.plan}:</span> {order.features.join(', ').replaceAll('*', '')}</p>}
            {order.termsDate && <p><span className="text-muted">Terms of Service:</span> accepted the {order.termsDate} version on {when.format(new Date(order.createdAt))}</p>}
            {order.agreement && <p><span className="text-muted">They agreed to:</span> {order.agreement}</p>}
          </div>
        </details>
      </div>
    </div>
  )
}

// The order they're waiting on, with the one thing for you to do next.
export function OrderPanel({ lead, actions }) {
  const order = openOrder(lead)
  const unreconciled = (lead.orders ?? []).filter((o) => o.status === 'paid' && !o.reconciledAt)
  if (!order && !unreconciled.length) return null
  return (
    <>
      {order && (
        <section aria-labelledby="order" className="mt-6 rounded-3xl border border-accent/40 bg-accent/5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="order" className="text-lg font-semibold">
                {order.type === 'upgrade' ? `Upgrade: ${order.fromPlan} to ${order.plan}` : order.design ? `${order.design} on ${order.plan}` : `${order.plan} plan`}
              </h2>
              <OrderBadge order={order} />
            </div>
            <button
              type="button"
              onClick={() => confirm(`Cancel order ${order.id}? If you've sent a Wave invoice, cancel it there too.`) && actions.orderStep(order.id, 'cancel')}
              className={`${button} text-red-400 hover:bg-red-400/10`}
            >
              <X className="size-4" /> Cancel order
            </button>
          </div>
          <p className="mt-1 text-sm text-muted">
            Order {order.id} · requested {when.format(new Date(order.createdAt))} · {money(order.oneTime)} one time, then {money(order.monthly)}/mo
          </p>
          <OrderDetails order={order} lead={lead} />
          <div className="mt-5 border-t border-line pt-5">
            {order.status === 'awaiting_invoice' ? (
              <SendInvoice key={order.id} order={order} lead={lead} actions={actions} />
            ) : (
              <>
                {lead.waveInvoices?.[order.id]?.id && (
                  <div className="mb-5">
                    <WaveInvoice id={order.id} invoice={{ amount: order.oneTime }} made={lead.waveInvoices[order.id]} email={lead.email} actions={actions} />
                  </div>
                )}
                <ConfirmPayment key={order.id} order={order} onStep={actions.orderStep} />
              </>
            )}
          </div>
        </section>
      )}
      {unreconciled.map((o) => (
        <div key={o.id} className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/30 bg-sky-400/5 px-5 py-4 text-[15px]">
          <span>
            Record the {money(o.oneTime)} payment for {o.invoiceNumber} in Wave, so your books match.
          </span>
          <button type="button" onClick={() => actions.orderStep(o.id, 'reconcile')} className={quiet}>
            <Check className="size-4" /> Done in Wave
          </button>
        </div>
      ))}
    </>
  )
}

export function OrderHistory({ lead }) {
  const orders = [...(lead.orders ?? [])].reverse()
  if (!orders.length) return <p className="text-muted">No orders yet. When they choose a plan, it shows up here.</p>
  return (
    <ul>
      {orders.map((o) => (
        <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3 last:border-0">
          <div>
            <p className="font-medium">{o.type === 'upgrade' ? `Upgrade to ${o.plan}` : o.plan}</p>
            <p className="text-sm text-muted">
              {o.id} · {when.format(new Date(o.createdAt))}
              {o.invoiceNumber && ` · ${o.invoiceNumber}`}
            </p>
          </div>
          <span className="flex items-center gap-3">
            <span className="font-semibold tabular-nums">{money(o.oneTime)}</span>
            <OrderBadge order={o} />
          </span>
        </li>
      ))}
    </ul>
  )
}
