// The subscription rules: when monthly billing starts, which day each invoice is due, and when a cancelled
// subscription ends. The website imports this file too, so customers, the admin and the API always agree.
// Days are text like '2027-01-31', in the business's time zone.
//
// `managed` clients are on the current terms: we own the design and code, billing starts at launch, and the site
// goes offline when they cancel. Clients without it signed up before those terms, and keep what they agreed to:
// they own their website, and were billed monthly from the day they signed.

const ZONE = 'America/Los_Angeles'
export const REVIEW_DAYS = 30

export const PROMISE =
  'Your website is live while your subscription is active. If you cancel, it stays up through the last day you’ve paid for, then goes offline.'
export const OWNERSHIP = 'Tabli owns the website’s design and code. Your domain, logo, text and photos are always yours.'

// The date on the Terms of Service page. Change it whenever you change the terms in web/src/legal.js: it's printed on
// invoices and saved with each order, so you can show which version someone agreed to.
export const TERMS_DATE = 'December 27, 2026'
// What someone ticks besides the Terms themselves. Clients on the original terms keep what they agreed to then.
export const termsText = (site) =>
  site.managed ? `${PROMISE} ${OWNERSHIP}` : 'The ownership and monthly billing terms I agreed to when I became a client still apply.'
// How and when they accepted the terms for a website, or null: with an order they paid for, or when their portal asked.
export function termsAccepted(site) {
  if (site.termsAccepted) return { ...site.termsAccepted, how: 'portal' }
  const order = site.orders?.findLast((o) => o.type !== 'upgrade' && o.status === 'paid')
  return order ? { date: order.termsDate, at: order.createdAt, text: order.agreement, how: 'order' } : null
}
export const needsTerms = (site) => site.status === 'won' && !termsAccepted(site)

// What a plan leaves out, in words customers must confirm before they order it. You can change it for each plan on the
// admin Settings page (`notIncluded`); until you have, the Basic plan says this.
export const limitsOf = (plan) =>
  plan?.notIncluded ?? (plan?.name === 'Basic' ? 'The Basic plan does not include shopping carts, checkout or online payment processing.' : '')

// Some plans include card payments or a business email, but not both, so the customer chooses when they order. A plan asks
// when its features say so ("Stripe *or* domain email"); reword that feature in Settings and the question goes too.
export const ADD_ONS = { payments: 'Card payments (Stripe)', email: 'Business email' }
export const choosesAddOn = (plan) =>
  Boolean(plan?.features?.some((f) => /stripe|payment/i.test(f) && /e-?mail/i.test(f) && /\bor\b/i.test(f)))

// Late-payment policy, in days after an invoice's due date. Also written in the FAQ (web/src/config.js).
export const LATE = { remind: 7, pause: 14, cancel: 30 }

export const dayOf = (time) => new Date(time).toLocaleDateString('en-CA', { timeZone: ZONE })
export const today = () => dayOf(Date.now())
export function addDays(day, n) {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// The day monthly billing starts, or null while there's nothing to count from.
export function billingStart(lead) {
  if (!lead.managed) return lead.wonAt ? dayOf(lead.wonAt) : null
  if (lead.billingStartsOn) return lead.billingStartsOn // set by hand in the admin
  const review = lead.progress?.find((p) => p.stage === 'review')
  const options = [lead.launchedOn, review && addDays(dayOf(review.at), REVIEW_DAYS)].filter(Boolean)
  return options.sort()[0] ?? null
}
export const isBilling = (lead, on = today()) => {
  const start = billingStart(lead)
  return lead.status === 'won' && Boolean(start) && start <= on
}

// The same day of the month as `start`, `n` months later (the last day in shorter months).
function monthsAfter(start, n) {
  const [y, m, d] = start.split('-').map(Number)
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
const monthsBetween = (start, day) => (day.slice(0, 4) - start.slice(0, 4)) * 12 + (day.slice(5, 7) - start.slice(5, 7))

// The monthly invoice due in a month ('2027-01'): { due, through }, or null if there isn't one.
export function monthlyInvoice(lead, month) {
  const start = billingStart(lead)
  if (!start || month < start.slice(0, 7)) return null
  const n = monthsBetween(start, `${month}-01`)
  const due = monthsAfter(start, n)
  const invoice = { due, through: addDays(monthsAfter(start, n + 1), -1) }
  if (lead.payments?.[month]) return invoice // something was recorded for it, so always show it
  const end = lead.cancelRequest?.endsOn ?? (lead.managed && lead.cancelledAt ? dayOf(lead.cancelledAt) : null)
  if (end && due > end) return null
  // Months between cancelling and restarting aren't owed.
  if (lead.gaps?.some((g) => due > g.from && due < g.to)) return null
  return invoice
}

// The last day of service if they cancel on `on`: the end of the month they're in, or later if they paid ahead.
export function lastDay(lead, on = today()) {
  const start = billingStart(lead)
  if (!start || start > on) return on // monthly billing hasn't started, so there's nothing to run out
  let n = monthsBetween(start, on)
  if (monthsAfter(start, n) > on) n--
  while (lead.payments?.[monthsAfter(start, n + 1).slice(0, 7)]?.status === 'paid') n++
  return addDays(monthsAfter(start, n + 1), -1)
}

// Moving a website to the stage it's already at isn't a new step: it keeps its first date, with the latest note.
export const oneEach = (progress) =>
  progress.reduce((list, p) => {
    const last = list.at(-1)
    return last?.stage === p.stage ? [...list.slice(0, -1), { ...last, ...(p.note && { note: p.note }) }] : [...list, p]
  }, [])

// A cancellation takes effect by itself: from the day after `endsOn`, the client reads as cancelled everywhere.
// Every lead is passed through here when it's read, so nothing has to run at midnight.
export function settle(found, on = today()) {
  const lead = found?.progress ? { ...found, progress: oneEach(found.progress) } : found
  if (lead?.status !== 'won' || !lead.cancelRequest) return lead
  const endsOn = lead.cancelRequest.endsOn ?? lastDay(lead, dayOf(lead.cancelRequest.at))
  const settled = { ...lead, cancelRequest: { ...lead.cancelRequest, endsOn } }
  return endsOn < on ? { ...settled, status: 'cancelled', cancelledAt: `${endsOn}T12:00:00.000Z` } : settled
}

// Their subscription is over but their website is still up (or nobody has said whether it is).
export const needsTakingDown = (lead) =>
  lead.status === 'cancelled' && Boolean(lead.managed || lead.cancelRequest) && !['building', 'offline'].includes(lead.siteStatus)
