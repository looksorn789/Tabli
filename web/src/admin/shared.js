import { LATE, billingStart, isBilling, monthlyInvoice, needsTakingDown } from '../../../api/src/billing.js'
import { websiteName } from '../../../api/src/names.js'

export const STATUSES = [
  // Full class names written out, so Tailwind includes them.
  { id: 'new', label: 'New', style: 'bg-accent/15 text-accent', dot: 'bg-accent' },
  { id: 'contacted', label: 'Contacted', style: 'bg-sky-400/15 text-sky-400', dot: 'bg-sky-400' },
  { id: 'signup', label: 'Signed up', style: 'bg-fuchsia-400/15 text-fuchsia-400', dot: 'bg-fuchsia-400' },
  { id: 'won', label: 'Client', style: 'bg-emerald-400/15 text-emerald-400', dot: 'bg-emerald-400' },
  { id: 'cancelled', label: 'Cancelled', style: 'bg-amber-400/15 text-amber-400', dot: 'bg-amber-400' },
  { id: 'lost', label: 'Lost', style: 'bg-fg/10 text-muted', dot: 'bg-fg/30' },
]
export const statusOf = (id) => STATUSES.find((s) => s.id === id) ?? STATUSES[0]

// Support tickets. "waiting" means waiting on the client (you replied last).
export const TICKET_STATUSES = [
  { id: 'open', label: 'Open', style: 'bg-accent/15 text-accent', dot: 'bg-accent' },
  { id: 'waiting', label: 'Waiting on client', style: 'bg-sky-400/15 text-sky-400', dot: 'bg-sky-400' },
  { id: 'closed', label: 'Closed', style: 'bg-fg/10 text-muted', dot: 'bg-fg/30' },
]
export const ticketStatusOf = (id) => TICKET_STATUSES.find((s) => s.id === id) ?? TICKET_STATUSES[0]
// Only content updates count against a plan's monthly allowance.
export const TICKET_KINDS = [
  { id: 'update', label: 'Content update' },
  { id: 'fix', label: 'Fix' },
  { id: 'question', label: 'Question' },
  { id: 'content', label: 'Website content' }, // sent from My Website before launch
]
export const kindLabel = (id) => TICKET_KINDS.find((k) => k.id === id)?.label ?? 'Request'

const sameMonth = (iso, now) => {
  const d = new Date(iso)
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
}
export const updatesUsed = (tickets, leadId, now = new Date()) =>
  tickets.filter((t) => t.leadId === leadId && t.kind === 'update' && sameMonth(t.createdAt, now)).length

// Live status: where a client's project is, in order. `client` is how it will read in their portal.
export const PROGRESS_STAGES = [
  { id: 'kickoff', label: 'Getting started', client: "We're getting your project set up." },
  { id: 'content', label: 'Waiting for your content', client: 'We need your logo, photos and text to continue.' },
  { id: 'design', label: 'Designing', client: "We're designing how your website will look." },
  { id: 'building', label: 'Building the website', client: "We're building your website." },
  { id: 'review', label: 'Needs your review', client: 'Your website is ready for you to look over.' },
  { id: 'payment', label: 'Awaiting payment', client: "We're waiting for your payment to go live." },
  { id: 'live', label: 'Live', client: 'Your website is live!' },
]
export const stageOf = (id) => PROGRESS_STAGES.find((s) => s.id === id)

// Whether a client's website is being built, live, paused, or offline for good. Clients see this in their portal.
export const SITE_STATUSES = [
  { id: 'building', label: 'Building', style: 'bg-sky-400/15 text-sky-400' },
  { id: 'live', label: 'Live', style: 'bg-emerald-400/15 text-emerald-400' },
  { id: 'paused', label: 'Paused', style: 'bg-amber-400/15 text-amber-400' },
  { id: 'offline', label: 'Offline', style: 'bg-fg/10 text-muted' },
]
export const siteStatusOf = (id) => SITE_STATUSES.find((s) => s.id === id)
// A paying (or former) client: only they have fees and invoices.
export const isClient = (lead) => lead.status === 'won' || lead.status === 'cancelled'
// Who shows on the Clients page: them, and anyone with an account, even before they have a plan.
export const onClientsPage = (lead) => isClient(lead) || lead.status === 'signup' || Boolean(lead.accountId)

// ---- Clients and their websites (see api/src/websites.js) ----
// The API lists every website as a record of its own. This groups them into people: each gets `sites`, oldest first,
// and a client counts as active while any of their websites is.
export function groupClients(records) {
  const extra = Map.groupBy(records.filter((r) => r.clientId), (r) => r.clientId)
  return records
    .filter((r) => !r.clientId)
    .map((r) => {
      const sites = [...(isClient(r) ? [r] : []), ...(extra.get(r.id) ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt))]
      const status = sites.some((s) => s.status === 'won') ? 'won' : sites.length && !openOrder(r) ? 'cancelled' : r.status
      return { ...r, status, sites }
    })
}
export const activeSites = (client) => client.sites.filter((s) => s.status === 'won')
export const siteName = websiteName
// Who a page or card is about: a client is always the person's full name, and their business is the website's name.
// A lead may only have a business name so far.
export const titleOf = (lead) => (onClientsPage(lead) ? lead.name || lead.business : lead.business || lead.name)
// The line under titleOf: the other of their two names, and their email address.
export const underTitle = (lead) => [titleOf(lead) === lead.name ? lead.business : lead.name, lead.email].filter(Boolean).join(' · ')
// What we know about one of a website's invoices in Wave. A first order's becomes the build fee once it's paid.
export function waveInvoiceOf(site, id) {
  const order = id === 'build' ? site.orders?.findLast((o) => o.type !== 'upgrade' && o.status === 'paid')?.id : id.startsWith('upgrade-') ? id.slice(8) : null
  return site.waveInvoices?.[id] ?? site.waveInvoices?.[order]
}
export const clientSince = (client) => client.sites.map((s) => s.wonAt).filter(Boolean).sort()[0] ?? client.createdAt
export function clientTotals(client) {
  const sum = { billed: 0, paid: 0, overdue: 0, unpaid: 0 }
  for (const site of client.sites) for (const [key, n] of Object.entries(invoiceTotals(site))) sum[key] += n
  return sum
}
// The latest of their active websites' payments, and everything overdue on them.
export function clientLateness(client) {
  const late = activeSites(client).map((s) => lateness(s))
  return { days: Math.max(0, ...late.map((l) => l.days)), owed: late.reduce((s, l) => s + l.owed, 0) }
}
// Content updates a month, over all their active websites. Undefined if a plan isn't known.
export function allowanceOf(client, plans) {
  const each = activeSites(client).map((s) => plans.find((p) => p.name === s.plan)?.updatesPerMonth)
  return each.length && !each.includes(undefined) ? each.reduce((a, b) => a + b, 0) : undefined
}

// The two halves of a customer that belong together (see LinkPanel.jsx):
// a paying client whose plan isn't linked to any account, and an account that has no plan or order.
export const notLinked = (lead) => lead.status === 'won' && !lead.accountId
export const hasNoTransaction = (lead) => Boolean(lead.accountId) && !isClient(lead) && !openOrder(lead)

// Plan orders from the customer portal (the steps are in api/src/orders.js).
export const ORDER_STATUSES = [
  { id: 'awaiting_invoice', label: 'Invoice requested', style: 'bg-amber-400/15 text-amber-400' },
  { id: 'awaiting_payment', label: 'Awaiting payment', style: 'bg-sky-400/15 text-sky-400' },
  { id: 'paid', label: 'Paid', style: 'bg-emerald-400/15 text-emerald-400' },
  { id: 'cancelled', label: 'Cancelled', style: 'bg-fg/10 text-muted' },
]
export const orderStatusOf = (id) => ORDER_STATUSES.find((s) => s.id === id) ?? ORDER_STATUSES[3]
export const openOrder = (lead) => lead.orders?.find((o) => o.status === 'awaiting_invoice' || o.status === 'awaiting_payment')
// How someone signs in to their portal, or null if they have no account.
export const portalLabel = (lead) => (lead.accountId ? (lead.signInWith?.[0] ?? 'Email') : null)
// The label by someone's name. Before they've paid, it says where their order is instead.
export function badgeFor(lead) {
  if (lead.status !== 'signup') return statusOf(lead.status)
  const order = openOrder(lead)
  return order ? orderStatusOf(order.status) : { label: 'No plan yet', style: 'bg-fg/10 text-muted' }
}
// Waiting on you: an invoice to send, or the website of someone who left to take offline.
export const needsYou = (record) => openOrder(record)?.status === 'awaiting_invoice' || needsTakingDown(record)

// Today's price for a plan, used when a lead becomes a client. Their own fees are saved on the lead after that,
// so later price changes (like the end of founding-client pricing) don't change what existing clients pay.
export function planPrices(plans, planName) {
  const plan = plans.find((p) => p.name === planName)
  return plan ? { buildFee: plan.build.now, monthlyFee: plan.monthly.now } : null
}

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 })
export const money = (n) => (n >= 100_000 ? compact.format(n) : dollars.format(n))
export const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

export const isoDay = (d) => d.toLocaleDateString('en-CA') // YYYY-MM-DD in your time zone
export const today = () => isoDay(new Date())
const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })

// The monthly fee for an invoice due that day. Months from before an upgrade keep the fee they had then
// (lead.priorFees, oldest first).
export const feeOn = (lead, due) => lead.priorFees?.find((p) => due <= p.until)?.monthlyFee ?? lead.monthlyFee

export { LATE }

const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

export const monthlyLabel = ({ due, through }) => `Monthly · ${shortDay.format(new Date(`${due}T12:00`))} – ${shortDay.format(new Date(`${through}T12:00`))}`

// Every invoice a client should have had: the build fee when they signed, one per month from the day billing started
// (see api/src/billing.js) until they cancelled (or this month), and any plan upgrades they paid for. Monthly fees are
// billed in advance: each invoice is due on the first day of the month of service it covers. What you recorded for
// each (paid / void) is in lead.payments.
// state: 'paid' | 'void' | 'overdue' (due date passed) | 'due' (due later this month).
export function invoicesFor(lead, now = new Date()) {
  if (!lead.wonAt || lead.monthlyFee == null) return []
  const end = lead.cancelledAt ? new Date(lead.cancelledAt) : now
  const list = [{ id: 'build', label: 'Build fee', due: isoDay(new Date(lead.wonAt)), amount: lead.buildFee ?? 0 }]
  const start = billingStart(lead)
  for (let d = start && new Date(`${start.slice(0, 7)}-01T00:00`); d && d <= end; d.setMonth(d.getMonth() + 1)) {
    const id = isoDay(d).slice(0, 7)
    const invoice = monthlyInvoice(lead, id)
    if (!invoice) continue
    const { due } = invoice
    list.push({
      id,
      label: monthlyLabel(invoice),
      month: monthLabel.format(d),
      due,
      amount: feeOn(lead, due),
    })
  }
  for (const u of lead.upgrades ?? []) list.push({ id: u.id, label: u.label, due: u.due, amount: u.amount })
  list.sort((a, b) => a.due.localeCompare(b.due))
  const todayIso = isoDay(now)
  return list
    .map((inv) => {
      const record = lead.payments?.[inv.id]
      const state = record?.status ?? (inv.due < todayIso ? 'overdue' : 'due')
      return { ...inv, record, state }
    })
    .reverse() // newest first
}

// Totals over a client's invoices. Voided invoices aren't owed, so they count nowhere.
export function invoiceTotals(lead, now = new Date()) {
  const invoices = invoicesFor(lead, now).filter((i) => i.state !== 'void')
  const sum = (list) => list.reduce((s, i) => s + i.amount, 0)
  return {
    billed: sum(invoices),
    paid: sum(invoices.filter((i) => i.state === 'paid')),
    overdue: sum(invoices.filter((i) => i.state === 'overdue')),
    unpaid: sum(invoices.filter((i) => i.state !== 'paid')),
  }
}

export const billedSoFar = (lead, now) => invoiceTotals(lead, now).billed

// How late a client is: days since their oldest unpaid invoice was due (0 if nothing is overdue), and what's owed.
export function lateness(lead, now = new Date()) {
  const overdue = invoicesFor(lead, now).filter((i) => i.state === 'overdue')
  if (!overdue.length) return { days: 0, owed: 0, invoices: [] }
  const oldest = overdue.reduce((a, b) => (a.due < b.due ? a : b))
  const days = Math.floor((new Date(isoDay(now)) - new Date(oldest.due)) / 864e5)
  return { days, owed: overdue.reduce((s, i) => s + i.amount, 0), invoices: overdue }
}

// Whether the build fee has been paid (it's paid up front, before work starts).
export const buildFeePaid = (lead) => !lead.buildFee || ['paid', 'void'].includes(lead.payments?.build?.status)

// The dashboard figures. Payments happen in Zelle and Wave, so money is worked out from each client's fees.
// `leads` are the API's records, one per website; people are counted once however many they have.
export function metrics(leads, now = new Date()) {
  const people = groupClients(leads)
  const clients = people.filter((p) => p.status === 'won')
  const thisMonth = (iso) => {
    const d = new Date(iso)
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  }
  const active = leads.filter((l) => l.status === 'won')
  const fees = (list) => list.reduce((sum, l) => sum + (l.monthlyFee ?? 0), 0)
  const totals = leads.filter(isClient).map((l) => invoiceTotals(l, now))
  return {
    gross: totals.reduce((sum, t) => sum + t.billed, 0),
    paid: totals.reduce((sum, t) => sum + t.paid, 0),
    unpaid: totals.reduce((sum, t) => sum + t.unpaid, 0),
    monthly: fees(active.filter((l) => isBilling(l))),
    billing: active.filter((l) => isBilling(l)).length,
    monthlyToCome: fees(active.filter((l) => !isBilling(l))), // starts when their websites launch
    clients: clients.length,
    clientsThisMonth: clients.filter((c) => thisMonth(clientSince(c))).length,
    websites: active.length,
    leads: people.length,
    leadsThisMonth: people.filter((l) => thisMonth(l.createdAt)).length,
    awaitingReply: leads.filter((l) => l.status === 'new').length,
    unpriced: leads.filter((l) => isClient(l) && l.monthlyFee == null).length,
  }
}

// The password stays in this browser tab only, and is gone when the tab closes.
export const session = {
  get() {
    try {
      return sessionStorage.getItem('adminKey') || ''
    } catch {
      return ''
    }
  },
  set(v) {
    try {
      v ? sessionStorage.setItem('adminKey', v) : sessionStorage.removeItem('adminKey')
    } catch {
      // Storage blocked: you'll just be asked for the password again on reload.
    }
  },
}

export async function call(path, key, options = {}) {
  let res
  try {
    res = await fetch(path, { ...options, headers: { 'content-type': 'application/json', 'x-admin-key': key } })
  } catch {
    throw Object.assign(new Error("Couldn't reach the server."), { status: 0 })
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(body.error || 'Something went wrong.'), { status: res.status })
  return body
}
