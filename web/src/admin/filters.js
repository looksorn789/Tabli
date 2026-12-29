import { needsTakingDown } from '../../../api/src/billing.js'
import { LATE, activeSites, clientLateness, clientTotals, hasNoTransaction, notLinked, onClientsPage, openOrder, today } from './shared.js'

// The Leads page shows enquiries; once someone is a client or makes an account, they live on Clients.
export const poolFor = (page, leads) => (page === 'leads' ? leads.filter((l) => !onClientsPage(l)) : leads.filter(onClientsPage))

// A person's own record and all their websites, as an order or a cancellation can be on any of them.
const records = (l) => [l, ...l.sites]
export const anyOrder = (l) => records(l).map(openOrder).find(Boolean)
const ordering = (status) => (l) => records(l).some((r) => openOrder(r)?.status === status)

// What a list can be narrowed to. In each page's first group you pick one; the others switch on and off.
// What's on is kept in the address, joined with commas: /admin#clients/active,not-paid,plan=Pro
export const FILTERS = {
  leads: {
    status: [
      { id: 'new', label: 'New', match: (l) => l.status === 'new' },
      { id: 'contacted', label: 'Contacted', match: (l) => l.status === 'contacted' },
      { id: 'lost', label: 'Lost', match: (l) => l.status === 'lost' },
    ],
    more: [{ id: 'follow-up', label: 'Follow-up due', match: (l) => l.status !== 'lost' && l.followUpOn && l.followUpOn <= today() }],
  },
  clients: {
    status: [
      { id: 'active', label: 'Active', match: (l) => l.status === 'won' },
      { id: 'signup', label: 'No plan yet', match: (l) => l.status === 'signup' && !openOrder(l) },
      { id: 'cancelled', label: 'Cancelled', match: (l) => l.status === 'cancelled' },
    ],
    more: [
      { id: 'not-linked', label: 'Not linked', match: (l) => notLinked(l) || hasNoTransaction(l) },
      { id: 'not-paid', label: 'Not paid', match: (l) => clientTotals(l).overdue > 0 },
      { id: 'late', label: `${LATE.pause}+ days late`, match: (l) => clientLateness(l).days >= LATE.pause },
      { id: 'canceling', label: 'Canceling', match: (l) => activeSites(l).some((s) => s.cancelRequest) },
      { id: 'awaiting-invoice', label: 'Invoice requested', match: ordering('awaiting_invoice') },
      { id: 'awaiting-payment', label: 'Awaiting payment', match: ordering('awaiting_payment') },
      { id: 'take-offline', label: 'Take offline', match: (l) => l.sites.some(needsTakingDown) },
    ],
  },
}
const find = (page, id) => [...FILTERS[page].status, ...FILTERS[page].more].find((f) => f.id === id)

// The sections that are always in the sidebar. On Leads, yours come after them (see api/src/sections.js).
export const SECTIONS = {
  leads: [{ id: 'all', label: 'All leads', match: () => true }, find('leads', 'new'), find('leads', 'follow-up')],
  clients: [{ id: 'all', label: 'All clients', match: () => true }, ...['active', 'not-linked', 'canceling', 'not-paid'].map((id) => find('clients', id))],
}

const isCustom = (id) => id.startsWith('s-')
export const inSection = (id) => (l) => l.sectionId === id
export const plansOf = (l) => (l.sites.length ? l.sites.map((s) => s.plan) : [anyOrder(l)?.plan ?? l.plan]).filter(Boolean)

// Reads the address into { custom, status, more, plan }.
export function readFilters(page, section) {
  const ids = (section ?? '').split(',')
  const plan = ids.find((id) => id.startsWith('plan='))
  return {
    custom: ids.find(isCustom) ?? null,
    status: ids.find((id) => FILTERS[page].status.some((f) => f.id === id)) ?? null,
    more: ids.filter((id) => FILTERS[page].more.some((f) => f.id === id)),
    plan: plan ? decodeURIComponent(plan.slice(5)) : null,
  }
}
export const writeFilters = ({ custom, status, more, plan }) =>
  [custom, status, ...more, plan && `plan=${encodeURIComponent(plan)}`].filter(Boolean).join(',') || 'all'

export const applyFilters = (page, { custom, status, more, plan }, people) =>
  people.filter(
    (l) =>
      (!custom || inSection(custom)(l)) &&
      [status, ...more].every((id) => !id || find(page, id).match(l)) &&
      (!plan || plansOf(l).includes(plan)),
  )

// Which sidebar section is lit: one of yours stays lit while you filter inside it.
export const litSection = (page, section) => readFilters(page, section).custom ?? (SECTIONS[page].some((s) => s.id === section) ? section : section ? null : 'all')
