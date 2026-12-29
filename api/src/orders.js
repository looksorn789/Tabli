import { randomInt, randomUUID } from 'node:crypto'
import { ADD_ONS, OWNERSHIP, PROMISE, TERMS_DATE, choosesAddOn, lastDay, limitsOf } from './billing.js'
import { UserError } from './errors.js'
import { isDate, parseContact } from './leads.js'

// A customer's plan orders, kept on their client record as `orders`, oldest first:
//   awaiting_invoice   they asked for an invoice; you haven't sent it yet
//   awaiting_payment   you sent the Wave invoice
//   paid               you confirmed the Zelle payment: the plan is now theirs
//   cancelled
// Nothing about their plan or fees changes until an order is paid. Each function here takes the client record
// and returns the fields to change (for editLead), or throws a message for the person who asked.

export const isOpen = (o) => o.status === 'awaiting_invoice' || o.status === 'awaiting_payment'
export const openOrder = (lead) => (lead.orders ?? []).find(isOpen)

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const oneLine = (v) => text(v).replace(/\s+/g, ' ')
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // none that look alike, as customers may type it
const newNumber = () => `TB-${Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`

// One-time fees they have actually paid: the setup fee, plus any upgrades since.
export function oneTimePaid(lead) {
  const paid = (id) => lead.payments?.[id]?.status === 'paid'
  return (paid('build') ? (lead.buildFee ?? 0) : 0) + (lead.upgrades ?? []).reduce((sum, u) => sum + (paid(u.id) ? u.amount : 0), 0)
}

export function requestOrder(lead, body, plans) {
  if (openOrder(lead)) throw new UserError(409, 'You already have an order in progress.')
  if (lead.status === 'cancelled') throw new UserError(409, 'Your subscription was cancelled. Open a support ticket and we’ll restart it for you.')
  const plan = plans.find((p) => p.name === body?.plan)
  if (!plan) throw new UserError(400, 'Please choose a plan from the list.')
  if (body.agree !== true) throw new UserError(400, 'Please agree to the Terms of Service first.')

  const upgrade = lead.status === 'won'
  if (!upgrade && body.agreeOffline !== true) throw new UserError(400, 'Please confirm what happens to your website if you cancel.')
  if (upgrade) {
    if (lead.cancelRequest) throw new UserError(409, 'Your subscription is set to end. Keep it before you upgrade.')
    if (lead.monthlyFee == null) throw new UserError(409, 'Please open a support ticket to change your plan.')
    if (plan.name === lead.plan || plan.monthly.now <= lead.monthlyFee) throw new UserError(400, 'Please choose a higher plan than the one you have.')
    if (lead.buildFee && !['paid', 'void'].includes(lead.payments?.build?.status)) {
      throw new UserError(409, 'Your setup invoice needs to be paid before you upgrade.')
    }
  }
  const oneTime = upgrade ? Math.max(0, plan.build.now - oneTimePaid(lead)) : plan.build.now
  const monthly = plan.monthly.now
  // They must be charged exactly what the review page showed them.
  if (body.oneTime !== oneTime || body.monthly !== monthly) {
    throw new UserError(409, 'Our prices changed while you were looking. Please review the order again.', 'PRICE_CHANGED')
  }

  // What the plan leaves out, exactly as they saw it when they ticked it.
  const limits = limitsOf(plan)
  if ((body.limits ?? '') !== limits) {
    throw new UserError(409, `Please review the order again, and confirm what the ${plan.name} plan doesn’t include.`, 'PRICE_CHANGED')
  }

  const addOn = choosesAddOn(plan) ? body.addOn : undefined
  if (choosesAddOn(plan) && !Object.hasOwn(ADD_ONS, addOn ?? '')) throw new UserError(400, 'Please choose card payments or a business email.')

  const contact = {}
  if (!upgrade) {
    for (const key of ['business', 'phone']) {
      if (key === 'business' && !oneLine(body.business)) continue // not everyone has one
      const { value, error } = parseContact(key, body[key])
      if (error) throw new UserError(400, error)
      contact[key] = value
    }
  }
  const design = upgrade ? '' : oneLine(body.design)
  const notes = text(body.notes)
  if (!upgrade && !design) throw new UserError(400, 'Please choose a design style.')
  if (design.length > 100) throw new UserError(400, 'That design name is too long.')
  if (notes.length > 1000) throw new UserError(400, 'Your notes can be up to 1,000 characters.')

  const order = {
    id: newNumber(),
    type: upgrade ? 'upgrade' : 'new',
    status: 'awaiting_invoice',
    plan: plan.name,
    ...(upgrade && { fromPlan: lead.plan || 'your current plan', fromMonthly: lead.monthlyFee }),
    ...(design && { design }),
    ...(addOn && { addOn }),
    ...(notes && { notes }),
    features: plan.features, // as they were when ordered, even if you change the plan later
    ...(limits && { limits }),
    oneTime,
    monthly,
    createdAt: new Date().toISOString(),
    termsDate: TERMS_DATE, // the version of the Terms they ticked
    ...(!upgrade && { agreement: [PROMISE, OWNERSHIP, limits].filter(Boolean).join(' ') }), // word for word what they ticked
  }
  return { orders: [...(lead.orders ?? []), order], ...contact }
}

function changeOrder(lead, id, from, edit) {
  const order = (lead.orders ?? []).find((o) => o.id === id)
  if (!order) throw new UserError(404, 'Order not found.')
  if (!from.includes(order.status)) throw new UserError(409, 'That order has already moved on. Refresh to see where it is.')
  const next = { ...order, ...edit(order) }
  return { next, orders: lead.orders.map((o) => (o.id === id ? next : o)) }
}

// You sent the Wave invoice.
export function invoiceOrder(lead, id, body) {
  const invoiceNumber = oneLine(body?.invoiceNumber)
  if (!invoiceNumber || invoiceNumber.length > 40) throw new UserError(400, 'Add the Wave invoice number.')
  // Also allowed while awaiting payment, to fix a mistyped number.
  const { orders } = changeOrder(lead, id, ['awaiting_invoice', 'awaiting_payment'], (o) => ({
    status: 'awaiting_payment',
    invoiceNumber,
    invoicedAt: o.invoicedAt ?? new Date().toISOString(),
  }))
  return { orders }
}

// The money arrived. This is the only place an order changes someone's plan.
export function payOrder(lead, id, body) {
  const paidOn = body?.paidOn
  if (!isDate(paidOn)) throw new UserError(400, 'Payment date must look like 2027-01-31.')
  const reference = oneLine(body.reference)
  if (reference.length > 100) throw new UserError(400, 'The reference is too long (100 characters).')
  const { estimatedStart, estimatedLaunch } = body
  const { next: order, orders } = changeOrder(lead, id, ['awaiting_payment'], () => ({
    status: 'paid',
    paidOn,
    paidAt: new Date().toISOString(),
    ...(reference && { reference }),
    ...(body.reconciled === true && { reconciledAt: new Date().toISOString() }),
  }))
  const payment = { status: 'paid', paidOn, ref: [order.invoiceNumber, reference].filter(Boolean).join(' · ').slice(0, 100) }
  const base = { orders, plan: order.plan, monthlyFee: order.monthly }

  if (order.type === 'upgrade') {
    if (lead.status !== 'won') throw new UserError(409, 'They aren’t an active client any more.')
    const upgradeId = `upgrade-${order.id}`
    return {
      ...base,
      // Invoices due up to the day they paid keep the old monthly fee.
      priorFees: [...(lead.priorFees ?? []), { until: paidOn, monthlyFee: lead.monthlyFee }],
      upgrades: [...(lead.upgrades ?? []), { id: upgradeId, label: `Upgrade to ${order.plan}`, amount: order.oneTime, due: paidOn }],
      payments: { ...(lead.payments ?? {}), [upgradeId]: payment },
    }
  }

  if (!isDate(estimatedStart) || !isDate(estimatedLaunch)) throw new UserError(400, 'Add an estimated start and launch date.')
  if (estimatedLaunch < estimatedStart) throw new UserError(400, 'The launch date must be after the start date.')
  return {
    ...base,
    status: 'won',
    managed: true, // on the current terms: monthly billing starts at launch (see billing.js)
    // Midday UTC, so it reads as the same date in any US time zone.
    wonAt: `${paidOn}T12:00:00.000Z`,
    buildFee: order.oneTime,
    payments: { ...(lead.payments ?? {}), build: payment },
    siteStatus: 'building',
    estimatedStart,
    estimatedLaunch,
    progress: [
      ...(lead.progress ?? []),
      { id: randomUUID(), stage: 'kickoff', at: new Date().toISOString(), note: 'Payment received. Your project is in our build queue.' },
    ],
  }
}

// Cancels the subscription from the last day they've paid for. An upgrade they haven't paid for is dropped too.
export function cancelSubscription(lead, { reason = '', by }) {
  if (lead.status !== 'won') throw new UserError(409, 'There’s no active subscription to cancel.')
  if (lead.cancelRequest) throw new UserError(409, 'This subscription is already set to end.')
  const at = new Date().toISOString()
  return {
    cancelRequest: { at, by, endsOn: lastDay(lead), ...(reason && { reason }) },
    ...(openOrder(lead) && {
      orders: lead.orders.map((o) => (isOpen(o) ? { ...o, status: 'cancelled', cancelledAt: at, cancelledBy: by } : o)),
    }),
  }
}
export function keepSubscription(lead) {
  if (lead.status !== 'won') throw new UserError(409, 'This subscription has already ended.')
  return { cancelRequest: null }
}

export function reconcileOrder(lead, id) {
  return { orders: changeOrder(lead, id, ['paid'], (o) => ({ reconciledAt: o.reconciledAt ?? new Date().toISOString() })).orders }
}

// Customers can cancel until you've sent the invoice; you can until it's paid.
export function cancelOrder(lead, id, by) {
  const from = by === 'team' ? ['awaiting_invoice', 'awaiting_payment'] : ['awaiting_invoice']
  if (by !== 'team' && lead.orders?.find((o) => o.id === id)?.status === 'awaiting_payment') {
    throw new UserError(409, 'We’ve already sent the invoice. Open a support ticket and we’ll cancel it for you.')
  }
  return { orders: changeOrder(lead, id, from, () => ({ status: 'cancelled', cancelledAt: new Date().toISOString(), cancelledBy: by })).orders }
}
