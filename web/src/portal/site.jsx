import { monthlyInvoice, today } from '../../../api/src/billing.js'
import { PROGRESS_STAGES, day, siteStatusOf } from '../admin/shared.js'
import { portal } from './api.js'

// What the card and the page of one of their websites have in common.
export const asDate = (iso) => day.format(new Date(`${iso}T12:00`))
export const addressOf = (client) => client.domain?.replace(/^https?:\/\//i, '')
export const typeOfSite = (client) => client.orders.findLast((o) => o.design && o.status !== 'cancelled')?.design.split(',')[0]
export const stageOfSite = (client) => PROGRESS_STAGES.find((s) => s.id === client.progress.at(-1)?.stage)
export const statusOfSite = (client) => (client.status === 'cancelled' ? { label: 'Cancelled', style: 'bg-amber-400/15 text-amber-400' } : siteStatusOf(client.siteStatus))

// The next monthly invoice's day, or undefined if there won't be one.
export function nextMonthly(client) {
  const [year, month] = today().split('-').map(Number)
  for (let i = 0; i < 12; i++) {
    const id = new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7)
    const due = monthlyInvoice(client, id)?.due
    if (due > today()) return due
  }
}

// Its own tickets, files and folders. Ones whose website is gone, or from before they had one, are with the first.
export function ofSite({ websites, tickets, files, folders }, site) {
  const mine = (x) => (websites.some((w) => w.id === x.siteId) ? x.siteId : websites[0].id) === site.id
  return { siteTickets: tickets.filter(mine), files: files.filter(mine), folders: folders.filter(mine) }
}

// What SiteScreen needs to show it.
export function screenOf(client) {
  const about = `?website=${client.id}`
  const up = client.status !== 'cancelled' && (!client.siteStatus || client.siteStatus === 'live' || client.siteStatus === 'building')
  return {
    name: client.siteName,
    domain: client.domain,
    caption: !up ? statusOfSite(client).label : client.siteStatus === 'live' ? null : (stageOfSite(client)?.label ?? 'Coming soon'),
    muted: !up,
    check: up ? async () => (await portal(`/preview${about}`)).ok : undefined,
    pictures: client.pictures,
    getPictures: async () => (await portal(`/pictures${about}`)).pictures,
  }
}
