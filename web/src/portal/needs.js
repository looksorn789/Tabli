import { CreditCard, Eye, FileUp, LifeBuoy, MessageCircle, Sparkles } from 'lucide-react'
import { invoicesFor, money, openOrder } from '../admin/shared.js'
import { ofSite, stageOfSite } from './site.jsx'

// What we're waiting on the client for: the bell lists it for all their websites, the dashboard for one.

export const isLive = (site) => site.status === 'won' && site.siteStatus === 'live'
export const isMaking = (site) => site.status === 'signup' || (site.status === 'won' && (!site.siteStatus || site.siteStatus === 'building'))

export function owedOn(site) {
  const open = invoicesFor(site).filter((i) => i.amount > 0 && (i.state === 'due' || i.state === 'overdue'))
  const sum = (list) => list.reduce((n, i) => n + i.amount, 0)
  return { count: open.length, total: sum(open), late: sum(open.filter((i) => i.state === 'overdue')) }
}

// For one website, most urgent first. `button` is what the dashboard's button says.
export function needsOf(data, site) {
  const needs = []
  const order = openOrder(site)
  const billing = `#website/${site.id}/subscription`
  if (site.status === 'signup' && !order) needs.push({ icon: Sparkles, text: 'Pick a plan', note: 'Choose what fits your business. You only pay after we send an invoice.', button: 'See Plans', href: billing })
  if (order?.status === 'awaiting_payment') needs.push({ icon: CreditCard, text: `Pay your ${order.plan} invoice`, note: `${money(order.oneTime)} is due. We start once it’s paid.`, button: 'Pay Invoice', href: billing })
  if (site.status === 'won') {
    const stage = stageOfSite(site)?.id
    if (stage === 'review') needs.push({ icon: Eye, text: 'Review your website', note: 'It’s ready for you to look over. Tell us what to change, or that you’re happy with it.', button: 'Send Feedback', href: `#website/${site.id}/request` })
    if (stage === 'content') needs.push({ icon: FileUp, text: 'Send your content', note: 'We need your logo, photos and text to continue.', button: 'Send Content', href: `#website/${site.id}/request` })
  }
  for (const t of ofSite(data, site).siteTickets) if (t.status === 'waiting') needs.push({ icon: LifeBuoy, text: 'Reply to us', note: t.subject, button: 'Read and Reply', href: `#support/${t.id}` })
  if (site.status !== 'signup') {
    const { total, late, count } = owedOn(site)
    const bill = { icon: CreditCard, text: late ? 'Pay your overdue invoice' : count > 1 ? `Pay your ${count} invoices` : 'Pay your invoice', note: late ? `${money(late)} is overdue.` : `${money(total)} is due.`, button: 'See Invoices', href: billing, urgent: late > 0 }
    if (late) needs.unshift(bill)
    else if (total) needs.push(bill)
  }
  return needs.map((n) => ({ ...n, site }))
}

export function allNeeds(data) {
  const needs = data.websites.flatMap((w) => needsOf(data, w))
  if (data.chatUnread) needs.push({ icon: MessageCircle, text: 'New message from Tabli', note: 'Read it in Chat', href: '#chat' })
  return needs.sort((a, b) => Boolean(b.urgent) - Boolean(a.urgent))
}
