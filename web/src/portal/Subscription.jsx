import { useState } from 'react'
import { ArrowLeft, ArrowRight, Ban, Check, Clock, CreditCard, Mail } from 'lucide-react'
import { ADD_ONS, OWNERSHIP, PROMISE, REVIEW_DAYS, billingStart, choosesAddOn, dayOf, lastDay, limitsOf, monthlyInvoice, today } from '../../../api/src/billing.js'
import { DesignExample, DesignPicture, DesignViewer } from '../components/Designs.jsx'
import { Emphasis } from '../components/Sections.jsx'
import PhoneInput from '../components/PhoneInput.jsx'
import { DESIGNS, designOf } from '../designs.js'
import { invoicesFor, money, openOrder, siteName, when } from '../admin/shared.js'
import { loadSettings, useSettings } from '../useSettings.js'
import { Card, Problem, Row, field, label, primary, quiet, useTask } from './ui.jsx'

const longDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' })
const asDate = (iso) => longDay.format(new Date(`${iso}T12:00`))

function Features({ features }) {
  return (
    <ul className="flex flex-col gap-2 text-[15px]">
      {features.map((f) => (
        <li key={f} className="flex gap-2.5">
          <Check className="mt-1 size-4 shrink-0 text-emerald-500" />
          <span>
            <Emphasis text={f} />
          </span>
        </li>
      ))}
    </ul>
  )
}

// What a plan leaves out, so nobody orders it expecting more.
const Limits = ({ children, className = '' }) => (
  <p className={`flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-3.5 text-sm ${className}`}>
    <Ban className="mt-0.5 size-4 shrink-0 text-amber-500" />
    <span>{children}</span>
  </p>
)

function Steps({ at }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-medium">
      {['Choose a plan', 'Choose your website', 'Request your invoice'].map((s, i) => (
        <li key={s} aria-current={i === at ? 'step' : undefined} className={`flex items-center gap-2 ${i <= at ? '' : 'text-muted'}`}>
          {i > 0 && <span aria-hidden="true" className="mr-1 hidden h-px w-8 bg-line sm:block" />}
          <span className={`grid size-6 place-items-center rounded-full text-xs ${i < at ? 'bg-emerald-400/20 text-emerald-500' : i === at ? 'bg-violet-600 text-white' : 'border border-line'}`}>
            {i < at ? <Check className="size-3.5" strokeWidth={3} aria-label="Done" /> : i + 1}
          </span>
          {s}
        </li>
      ))}
    </ol>
  )
}

// The kinds of website, with a picture of each that opens bigger.
const PICTURED = DESIGNS.filter((d) => d.image)
function DesignPicker({ design, onChoose, plan, limits, onBack }) {
  const [viewing, setViewing] = useState(null)
  const note = (d) => limits && d.store && `On ${plan.name}, there’s no cart or checkout: it only shows your products.`
  return (
    <section aria-labelledby="website-type">
      <h2 id="website-type" className="text-2xl font-semibold tracking-tight">
        What kind of website do you need?
      </h2>
      <p className="mt-1 mb-5 text-[15px] text-muted">Pick the closest one. These are examples of the style; we design yours for your business. Press a picture to see it bigger.</p>
      <div role="radiogroup" aria-labelledby="website-type" className="grid gap-4 sm:grid-cols-2">
        {DESIGNS.map((d) => (
          <div
            key={d.name}
            className={`overflow-hidden rounded-3xl border bg-surface transition ${d.image ? '' : 'sm:col-span-2'} ${design === d ? 'border-accent shadow-xl shadow-violet-600/20 ring-1 ring-accent' : 'border-line hover:border-accent/50'}`}
          >
            {d.image && (
              <DesignPicture design={d} onOpen={() => setViewing(d)}>
                {limits && d.store && <span className="absolute bottom-3 left-3 rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-black">No cart or checkout on {plan.name}</span>}
              </DesignPicture>
            )}
            <label className={`flex cursor-pointer items-start gap-3 p-4 has-focus-visible:bg-surface-2 sm:p-5 ${d.image ? '' : 'bg-gradient-to-r from-violet-600/20 via-fuchsia-500/10 to-sky-500/15'}`}>
              <input type="radio" name="design" value={d.name} checked={design === d} onChange={() => onChoose(d)} className="mt-1 size-4 shrink-0 accent-accent outline-none" />
              <span>
                <span className="block text-[17px] font-semibold tracking-tight">{d.name}</span>
                <span className="mt-0.5 block text-sm text-muted">{d.text}</span>
              </span>
            </label>
          </div>
        ))}
      </div>
      {limits && (
        <div role="note" className="mt-4 flex flex-col gap-4 rounded-3xl border border-amber-400/40 bg-amber-400/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-[15px]">
            <Ban className="mt-0.5 size-5 shrink-0 text-amber-500" />
            <div>
              <p className="font-semibold">{design.store ? `On ${plan.name}, your store only shows your products` : 'Important limitation'}</p>
              <p className="mt-1">{limits}</p>
              {design.store && <p className="mt-1 text-muted">Customers can browse your products and contact you, but they can’t order or pay on the website.</p>}
            </div>
          </div>
          <button type="button" onClick={onBack} className={`shrink-0 ${quiet}`}>
            Compare plans
          </button>
        </div>
      )}
      {viewing && <DesignViewer designs={PICTURED} start={viewing} chosen={design} note={note} onChoose={onChoose} onClose={() => setViewing(null)} />}
    </section>
  )
}

// For plans with card payments or a business email, but not both. `design` is the kind of website, to suggest one.
const CHOICES = [
  { id: 'payments', icon: CreditCard, text: 'Customers pay by card on your website. Best for online stores.' },
  { id: 'email', icon: Mail, text: 'An address like hello@yourbusiness.com. Best for web apps and dashboards.' },
]
function AddOnPicker({ plan, plans, design, value, onChange }) {
  const suggested = design?.store ? 'payments' : design?.image === 'app' ? 'email' : null
  const both = plans.find((p) => p.monthly.now > plan.monthly.now && !choosesAddOn(p) && !limitsOf(p))
  return (
    <Card title="Card payments or business email?">
      <p id="add-on" className="-mt-2 mb-4 text-[15px] text-muted">
        {plan.name} includes one of these.{both && ` Need both? That’s in ${both.name}.`}
      </p>
      <div role="radiogroup" aria-labelledby="add-on" className="grid gap-3 sm:grid-cols-2">
        {CHOICES.map(({ id, icon: Icon, text }) => (
          <label key={id} className={`cursor-pointer rounded-2xl border p-4 transition has-focus-visible:ring-2 has-focus-visible:ring-accent ${value === id ? 'border-accent bg-accent/10 ring-1 ring-accent' : 'border-line hover:border-accent/50'}`}>
            <span className="flex items-center justify-between gap-2">
              <span className="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent">
                <Icon className="size-5" />
              </span>
              {suggested === id && <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-medium text-emerald-500">Suggested</span>}
            </span>
            <span className="mt-3 flex items-start gap-2.5">
              <input type="radio" name="addOn" value={id} required checked={value === id} onChange={() => onChange(id)} className="mt-1 size-4 shrink-0 accent-accent outline-none" />
              <span>
                <span className="block font-semibold">{ADD_ONS[id]}</span>
                <span className="mt-0.5 block text-sm text-muted">{text}</span>
              </span>
            </span>
          </label>
        ))}
      </div>
      {design?.store && value === 'email' && <Limits className="mt-4">Without card payments, customers can browse your products but can’t pay on your website.</Limits>}
    </Card>
  )
}

// ---- 1. Review the order, then request an invoice ----

function Review({ plan, plans, client, save, onBack }) {
  const upgrade = client.status === 'won'
  const oneTime = upgrade ? Math.max(0, plan.build.now - client.oneTimePaid) : plan.build.now
  const limits = limitsOf(plan)
  const [design, setDesign] = useState(DESIGNS[0])
  const asks = choosesAddOn(plan)
  const [addOn, setAddOn] = useState(null)
  const { busy, error, run } = useTask()

  function submit(e) {
    e.preventDefault()
    const { business, phone, notes } = Object.fromEntries(new FormData(e.currentTarget))
    run(async () => {
      try {
        await save('/orders', 'POST', {
          plan: plan.name, oneTime, monthly: plan.monthly.now, agree: true, limits,
          ...(asks && { addOn }),
          ...(!upgrade && { agreeOffline: true, business, phone, notes, design: design.name }),
        })
        onBack()
        window.scrollTo({ top: 0, behavior: 'instant' })
      } catch (err) {
        // Go back to the plans, which now show the new prices.
        if (err.code === 'PRICE_CHANGED') onBack(err.message, await loadSettings(true))
        throw err
      }
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <div>
        <button type="button" onClick={() => onBack()} className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" /> Back to plans
        </button>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">{upgrade ? `Review your upgrade to ${plan.name}` : 'Review your order'}</h1>
      </div>

      {!upgrade && <Steps at={1} />}
      {!upgrade && <DesignPicker design={design} onChoose={setDesign} plan={plan} limits={limits} onBack={() => onBack()} />}

      <div className="grid items-start gap-6 md:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-6">
          {asks && <AddOnPicker plan={plan} plans={plans} design={upgrade ? null : design} value={addOn} onChange={setAddOn} />}
          {!upgrade && (
            <Card title="Tell us about it">
              <label className={label}>
                <span>
                  Anything we should know? <span className="font-normal text-muted">(optional)</span>
                </span>
                <textarea name="notes" maxLength={1000} rows={3} placeholder="What your business does, colors, pages you need, websites you like…" className={`${field} resize-y`} />
              </label>
            </Card>
          )}
          <Card title={`What’s included in ${plan.name}`}>
            <Features features={plan.features} />
            {limits && <Limits className="mt-5">{limits}</Limits>}
          </Card>
          {!upgrade && (
            <Card title="Invoice details">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>
                  <span>
                    Business name <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input name="business" maxLength={120} defaultValue={client.business} autoComplete="organization" className={field} />
                </label>
                <label className={label}>
                  Phone
                  <PhoneInput name="phone" required defaultValue={client.phone} autoComplete="tel" className={field} />
                </label>
              </div>
              <p className="mt-3 text-sm text-muted">We’ll send the invoice to {client.email}.</p>
            </Card>
          )}
        </div>

        <Card title="Your order" className="md:sticky md:top-6">
          <Row label="Plan">{upgrade ? `${client.plan} to ${plan.name}` : plan.name}</Row>
          {!upgrade && <Row label="Website type">{design.name}</Row>}
          {asks && <Row label="With">{addOn ? ADD_ONS[addOn] : <span className="font-normal text-amber-500">Choose one</span>}</Row>}
          {upgrade && (
            <>
              <Row label={`${plan.name} setup fee`}>{money(plan.build.now)}</Row>
              <Row label="Already paid">−{money(Math.min(client.oneTimePaid, plan.build.now))}</Row>
            </>
          )}
          <Row label={upgrade ? 'One-time difference' : 'One-time setup fee'}>
            <span className="text-xl font-semibold">{money(oneTime)}</span>
          </Row>
          <Row label="Monthly fee">
            {upgrade && <s className="mr-2 text-muted">{money(client.monthlyFee)}</s>}
            <span className="text-xl font-semibold">{money(plan.monthly.now)}</span>/month
          </Row>

          <div className="mt-4 flex flex-col gap-3 text-sm leading-relaxed text-muted">
            <p>
              <strong className="font-semibold text-fg">When monthly billing starts.</strong>{' '}
              {upgrade
                ? `Your fee changes to ${money(plan.monthly.now)} from your first monthly invoice after we confirm the upgrade payment.`
                : `The day your website launches, or ${REVIEW_DAYS} days after it’s ready for your review, whichever comes first. Your first ${money(plan.monthly.now)} is due that day, then on the same date every month.`}
            </p>
            {!upgrade && (
              <p>
                <strong className="font-semibold text-fg">What the monthly fee covers.</strong> We manage your website for you: hosting, security, maintenance, support and the content updates in your
                plan.
              </p>
            )}
            <p>
              <strong className="font-semibold text-fg">How to cancel.</strong> Do it yourself any time, here in My Subscription. There’s no minimum term. Your service runs through the last day you’ve
              paid for, then billing stops{client.managed || !upgrade ? ' and your website goes offline' : ''}. Payments aren’t refundable once work has started.
            </p>
            <p>Nothing is charged now. We’ll send an invoice you pay with Zelle.</p>
          </div>

          <label className="mt-5 flex items-start gap-2.5 text-sm">
            <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-accent" />
            <span>
              I agree to the{' '}
              <a href="/terms" target="_blank" rel="noopener" className="text-accent underline underline-offset-2">
                Terms of Service
              </a>{' '}
              and the charges above.
            </span>
          </label>
          {!upgrade && (
            <label className="mt-3 flex items-start gap-2.5 text-sm">
              <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-accent" />
              <span>
                I understand: {PROMISE} {OWNERSHIP}
              </span>
            </label>
          )}
          {limits && (
            <label className="mt-3 flex items-start gap-2.5 text-sm">
              <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-accent" />
              <span>I understand: {limits}</span>
            </label>
          )}
          <button type="submit" disabled={busy} className={`mt-4 w-full ${primary}`}>
            {busy ? 'Sending…' : 'Request invoice'}
          </button>
          <div className="mt-2">
            <Problem>{error}</Problem>
          </div>
        </Card>
      </div>
    </form>
  )
}

// ---- 2 and 3. Waiting for the invoice, then for the payment ----


function OrderStatus({ order, save, payment }) {
  const { busy, error, run } = useTask()
  const invoiced = order.status === 'awaiting_payment'
  const upgrade = order.type === 'upgrade'
  const at = invoiced ? 2 : 1 // the step we're waiting for
  const all = ['Order requested', invoiced ? 'Invoice sent' : 'Preparing your invoice', invoiced ? 'Waiting for your payment' : 'Payment confirmed', upgrade ? 'Upgrade active' : 'In the build queue']
  return (
    <Card className="border-accent/40">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{upgrade ? `Upgrade to ${order.plan}` : `${order.plan} plan`}</h2>
        <span className={`rounded-lg px-2.5 py-1 text-sm font-medium ${invoiced ? 'bg-sky-400/15 text-sky-500' : 'bg-amber-400/15 text-amber-500'}`}>
          {invoiced ? 'Awaiting payment' : 'Invoice requested'}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted">
        Order {order.id} · requested {when.format(new Date(order.createdAt))}
      </p>

      <ol className="mt-6 grid gap-3 sm:grid-cols-4">
        {all.map((s, i) => (
          <li key={s} aria-current={i === at ? 'step' : undefined} className={`flex items-center gap-2.5 text-sm font-medium sm:flex-col sm:items-start ${i <= at ? '' : 'text-muted'}`}>
            <span className={`grid size-7 shrink-0 place-items-center rounded-full ${i < at ? 'bg-emerald-400/20 text-emerald-500' : i === at ? 'bg-violet-600 text-white' : 'border-2 border-line'}`}>
              {i < at ? <Check className="size-4" strokeWidth={3} aria-label="Done" /> : i === at ? <Clock className="size-4" aria-label="Waiting" /> : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>

      <div className="mt-6 rounded-2xl bg-bg p-5">
        {invoiced ? (
          <>
            <p className="font-medium">Pay {money(order.oneTime)} with Zelle</p>
            <p className="mt-1 text-[15px] text-muted">We sent invoice {order.invoiceNumber} by email. In your bank app, send:</p>
            <div className="mt-3">
              <Row label="Amount">{money(order.oneTime)}</Row>
              <Row label="To">
                <span className="break-all">{payment ? payment.zelle : '…'}</span>
              </Row>
              {payment?.zelleName && <Row label="Name shown">{payment.zelleName}</Row>}
              <Row label="Memo">{order.invoiceNumber}</Row>
            </div>
            <p className="mt-3 text-sm text-muted">
              Zelle payments can’t be cancelled, so check the details first. Once it arrives we’ll confirm it here.{' '}
              <a href="/pay" target="_blank" rel="noopener" className="text-accent underline underline-offset-2">
                Full instructions
              </a>
            </p>
          </>
        ) : (
          <>
            <p className="font-medium">Thanks, we got your order.</p>
            <p className="mt-1 text-[15px] text-muted">
              We’ll email you a {money(order.oneTime)} invoice with how to pay. You don’t need to do anything until then. {upgrade ? 'Your current plan stays the same until it’s paid.' : ''}
            </p>
          </>
        )}
      </div>

      <div className={`mt-5 ${order.design ? 'grid items-center gap-x-6 gap-y-4 sm:grid-cols-[15rem_1fr]' : ''}`}>
        {order.design && <DesignExample design={designOf(order.design)} className="rounded-2xl border border-line" />}
        <div>
        {order.design && <Row label="Website type">{order.design}</Row>}
        {order.addOn && <Row label="With">{ADD_ONS[order.addOn]}</Row>}
        <Row label={upgrade ? 'One-time difference' : 'One-time setup fee'}>{money(order.oneTime)}</Row>
        <Row label={upgrade ? 'New monthly fee' : 'Monthly fee'}>{money(order.monthly)}/month</Row>
        </div>
      </div>
      {order.limits && <Limits className="mt-4">{order.limits}</Limits>}
      {!invoiced && (
        <button
          type="button"
          disabled={busy}
          onClick={() => confirm('Cancel this order?') && run(() => save(`/orders/${order.id}`, 'DELETE'))}
          className="mt-3 h-10 text-sm font-medium text-red-400 hover:underline"
        >
          Cancel order
        </button>
      )}
      <Problem>{error}</Problem>
    </Card>
  )
}

// ---- Choosing a plan, or a higher one ----

function Plans({ plans, client, onChoose }) {
  const upgrade = client.status === 'won'
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {plans.map((p) => (
        <section key={p.name} aria-label={p.name} className={`relative flex flex-col overflow-hidden rounded-3xl border bg-surface p-6 transition hover:-translate-y-1 motion-reduce:transform-none ${p.featured && !upgrade ? 'border-accent shadow-xl shadow-violet-600/15' : 'border-line hover:border-accent/50'}`}>
          {p.featured && !upgrade && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-violet-600/20 to-transparent" />}
          <div className="relative flex items-center justify-between gap-2">
            <h3 className="text-xl font-semibold tracking-tight">{p.name}</h3>
            {p.featured && !upgrade && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium">{p.featured}</span>}
          </div>
          <p className="mt-1 text-sm text-muted">{p.for}</p>
          <p className="mt-4">
            <span className="text-5xl font-semibold tracking-tight">{money(p.monthly.now)}</span>
            <span className="text-muted">/month</span>
          </p>
          <p className="mt-1 mb-5 text-sm text-muted">
            {upgrade ? `+ ${money(Math.max(0, p.build.now - client.oneTimePaid))} one-time difference` : `+ ${money(p.build.now)} one-time setup`}
          </p>
          <Features features={p.features} />
          {limitsOf(p) && <Limits className="mt-5">{limitsOf(p)}</Limits>}
          <div className="mt-auto pt-6">
            <button type="button" onClick={() => onChoose(p)} className={`w-full ${primary}`}>
              {upgrade ? `Upgrade to ${p.name}` : `Choose ${p.name}`} <ArrowRight className="size-4" />
            </button>
          </div>
        </section>
      ))}
    </div>
  )
}

// ---- With a plan: what they have, invoices, and cancelling ----

// The next monthly invoice's day, or undefined if there won't be one.
function nextMonthly(client) {
  const [year, month] = today().split('-').map(Number)
  for (let i = 0; i < 12; i++) {
    const id = new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7)
    const due = monthlyInvoice(client, id)?.due
    if (due > today()) return due
  }
}

function Current({ client, plans }) {
  const active = client.status === 'won'
  // Clients on the original terms keep what they agreed to then.
  const limits = active && client.managed && limitsOf(plans.find((p) => p.name === client.plan) ?? { name: client.plan })
  const next = active && client.monthlyFee != null && nextMonthly(client)
  return (
    <Card title="Your plan">
      <Row label="Plan">{client.plan || 'Not set'}</Row>
      {client.monthlyFee != null && <Row label="Monthly fee">{money(client.monthlyFee)}/month</Row>}
      <Row label="Setup paid">{money(client.oneTimePaid)}</Row>
      <Row label="Status">{!active ? 'Cancelled' : client.cancelRequest ? 'Cancelled, still running' : 'Active'}</Row>
      {active && client.cancelRequest && <Row label="Last day">{asDate(client.cancelRequest.endsOn)}</Row>}
      {client.status === 'cancelled' && client.cancelledAt && <Row label="Ended">{asDate(dayOf(client.cancelledAt))}</Row>}
      {active && !client.cancelRequest && !billingStart(client) && <Row label="Monthly billing">Starts when your website launches</Row>}
      {next && <Row label={billingStart(client) > today() ? 'First monthly invoice' : 'Next monthly invoice'}>{asDate(next)}</Row>}
      {!client.launchedOn && client.estimatedLaunch && active && (
        <>
          <Row label="Estimated start">{asDate(client.estimatedStart)}</Row>
          <Row label="Estimated launch">{asDate(client.estimatedLaunch)}</Row>
        </>
      )}
      {limits && <Limits className="mt-3">{limits}</Limits>}
    </Card>
  )
}

const invoiceStyle = {
  paid: ['Paid', 'bg-emerald-400/15 text-emerald-500'],
  void: ['Not owed', 'bg-fg/10 text-muted'],
  overdue: ['Overdue', 'bg-amber-400/15 text-amber-500'],
  due: ['Due', 'bg-sky-400/15 text-sky-500'],
}

function Invoices({ client }) {
  const invoices = invoicesFor(client)
  if (!invoices.length) return null
  return (
    <Card
      title="Invoices"
      action={
        <a href="/pay" target="_blank" rel="noopener" className="text-sm font-medium text-accent hover:underline">
          How to pay
        </a>
      }
    >
      <ul>
        {invoices.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-0">
            <span className="min-w-0">
              <span className="block font-medium">{i.id === 'build' ? 'Setup fee' : i.label}</span>
              <span className="block text-sm text-muted">{i.record?.status === 'paid' ? `Paid ${asDate(i.record.paidOn)}` : `Due ${asDate(i.due)}`}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="font-semibold tabular-nums">{money(i.amount)}</span>
              <span className={`w-20 rounded-lg px-2 py-1 text-center text-xs font-medium ${invoiceStyle[i.state][1]}`}>{invoiceStyle[i.state][0]}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Cancel({ data, client, order, save }) {
  const [open, setOpen] = useState(false)
  const { busy, error, run } = useTask()
  const billing = billingStart(client) && billingStart(client) <= today()
  // Clients from before the current terms own their website, but we still stop hosting it.
  const afterwards = client.managed
    ? client.launchedOn
      ? 'Your website stays up through that day, then goes offline. Your domain, logo, text and photos stay yours.'
      : 'Work on your website stops after that day.'
    : 'We host your website through that day. It’s yours, so ask us for the files before then.'
  if (client.cancelRequest) {
    return (
      <Card title={`Your subscription ends after ${asDate(client.cancelRequest.endsOn)}`}>
        <p className="text-[15px] text-muted">
          Cancelled on {when.format(new Date(client.cancelRequest.at))}. {afterwards} Changed your mind? You can keep it until then.
        </p>
        <button type="button" disabled={busy} onClick={() => run(() => save('/cancellation', 'DELETE'))} className={`mt-4 ${quiet}`}>
          Keep my subscription
        </button>
        <Problem>{error}</Problem>
      </Card>
    )
  }
  return (
    <Card title={data.websites.length > 1 ? `Cancel ${siteName(client)}` : 'Cancel subscription'}>
      <p className="text-[15px] text-muted">
        You can cancel any time. {billing ? 'Your service runs through the end of your current month, and billing stops.' : 'Monthly billing hasn’t started, so it would end today.'}
      </p>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className={`mt-4 ${quiet}`}>
          Cancel subscription
        </button>
      )}
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const { reason } = Object.fromEntries(new FormData(e.currentTarget))
            run(() => save('/cancellation', 'POST', { reason }))
          }}
          className="mt-4 flex flex-col gap-4"
        >
          <div className="rounded-2xl bg-bg p-4 text-[15px]">
            <p className="font-semibold">Last day: {asDate(lastDay(client))}</p>
            <p className="mt-1 text-muted">
              {afterwards} You can undo this until then. Payments you’ve made aren’t refunded{billing ? ', and any unpaid invoices are still owed' : ''}.
              {order && ' Your upgrade order is cancelled too.'}
            </p>
          </div>
          <label className={label}>
            <span>
              Why are you leaving? <span className="font-normal text-muted">(optional)</span>
            </span>
            <textarea name="reason" rows={3} maxLength={1000} className={`${field} resize-y`} />
          </label>
          <Problem>{error}</Problem>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className="h-11 rounded-xl bg-red-600 px-5 text-[15px] font-medium text-white hover:bg-red-700 disabled:opacity-60">
              {busy ? 'Cancelling…' : 'Confirm cancellation'}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={quiet}>
              Keep my subscription
            </button>
          </div>
        </form>
      )}
    </Card>
  )
}

export default function Subscription({ data, save }) {
  const { client } = data
  const loaded = useSettings()
  const [fresh, setFresh] = useState(null) // prices re-read after they changed
  const [chosen, setChosen] = useState(null)
  const [notice, setNotice] = useState('')
  const settings = fresh ?? loaded
  const order = openOrder(client)
  const active = client.status === 'won'

  if (!settings) return <p className="text-muted">Loading…</p>
  if (chosen && !order) {
    return (
      <Review
        plan={chosen}
        plans={settings.plans}
        client={client}
        save={save}
        onBack={(message = '', next) => {
          setChosen(null)
          setNotice(message)
          if (next) setFresh(next)
        }}
      />
    )
  }
  const choose = (plan) => {
    setNotice('')
    setChosen(plan)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const setupSettled = !client.buildFee || ['paid', 'void'].includes(client.payments.build?.status)
  const higher = settings.plans.filter((p) => p.name !== client.plan && client.monthlyFee != null && p.monthly.now > client.monthlyFee)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">My Subscription</h1>
        {client.status === 'signup' && !order && <p className="mt-1 text-muted">Pick a plan. You’ll review everything before you order, and only pay once we send an invoice.</p>}
      </div>
      {client.status === 'signup' && !order && <Steps at={0} />}
      <Problem>{notice}</Problem>
      {order && <OrderStatus order={order} save={save} payment={settings.payment} />}
      {client.status === 'signup' && !order && <Plans plans={settings.plans} client={client} onChoose={choose} />}
      {client.status === 'cancelled' && (
        <p className="rounded-2xl border border-line bg-surface p-5">
          Your subscription is cancelled. Want to come back?{' '}
          <a href="#support" className="font-medium text-accent hover:underline">
            Open a support ticket
          </a>{' '}
          and we’ll restart it.
        </p>
      )}
      {client.status !== 'signup' && (
        <div className="grid items-start gap-6 md:grid-cols-2">
          <Current client={client} plans={settings.plans} />
          <Invoices client={client} />
        </div>
      )}
      {active && !order && !client.cancelRequest && higher.length > 0 && (
        <section aria-labelledby="upgrade">
          <h2 id="upgrade" className="text-xl font-semibold tracking-tight">
            Upgrade
          </h2>
          <p className="mt-1 mb-4 text-muted">
            {setupSettled ? 'You only pay the difference from what you’ve already paid.' : 'You can upgrade once your setup invoice is paid.'}
          </p>
          {setupSettled && <Plans plans={higher} client={client} onChoose={choose} />}
        </section>
      )}
      {active && (
        <p className="text-[15px] text-muted">
          Need another website?{' '}
          <a href="#support" className="font-medium text-accent hover:underline">
            Open a support ticket
          </a>{' '}
          and we’ll add it to your account.
        </p>
      )}
      {active && <Cancel key={client.cancelRequest ? 'asked' : 'not'} data={data} client={client} order={order} save={save} />}
    </div>
  )
}
