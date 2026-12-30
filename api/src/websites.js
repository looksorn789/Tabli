import { UserError } from './errors.js'
import { deleteFiles, finishPicture, forgetPicture } from './files.js'
import { MAX_COVERS } from './limits.js'
import { openOrder } from './orders.js'
import { deleteLead, editLead, getLead, listLeads, parseLeadChanges, saveLead } from './leads.js'

// A client can have several websites, each with its own plan, fees, invoices, live status and cancellation.
// The first one is on the client's own record. Every other one is a record like it in the same table, with
// `clientId` pointing to the client, and is listed in the client's `websiteIds`. It has no contact details of its
// own: those, the account, notes, tickets, files and chat belong to the client.

export const isClient = (lead) => lead.status === 'won' || lead.status === 'cancelled'

// A website's record with its client's details filled in.
export const withContact = (site, client) =>
  site.id === client.id ? site : {
    ...site,
    ...Object.fromEntries(['name', 'business', 'email', 'phone', 'website', 'accountId', 'accountAt', 'signInWith'].map((k) => [k, client[k]])),
  }

export async function listEveryone() {
  const leads = await listLeads()
  const byId = new Map(leads.map((l) => [l.id, l]))
  return leads.map((l) => (byId.has(l.clientId) ? withContact(l, byId.get(l.clientId)) : l))
}

// All of a client's websites, their own record first (left out if it has no plan or order, but others do).
export async function websitesOf(client) {
  const found = await Promise.all((client.websiteIds ?? []).map(getLead))
  const others = found.filter((s) => s?.clientId === client.id).map((s) => withContact(s, client))
  const ordered = client.orders?.some((o) => o.status.startsWith('awaiting'))
  return isClient(client) || ordered || !others.length ? [client, ...others] : others
}

export async function addWebsite(clientId, body) {
  const client = await getLead(clientId)
  if (!client || client.clientId) throw new UserError(404, 'Client not found.')
  const { changes, error } = parseLeadChanges({ plan: body?.plan, buildFee: body?.buildFee, monthlyFee: body?.monthlyFee, domain: body?.domain ?? '', siteName: body?.siteName ?? '' })
  if (error) throw new UserError(400, error)
  if (!changes.plan || changes.buildFee === undefined || changes.monthlyFee === undefined) throw new UserError(400, 'Choose a plan for the website.')
  const { domain, siteName, ...fees } = changes
  // Their first website is on their own record, and makes them a client.
  if (!isClient(client) && !client.websiteIds?.length) {
    if (!client.name) throw new UserError(400, 'Add their full name first.')
    await editLead(clientId, (c) => {
      if (isClient(c)) throw new UserError(409, 'They already have a website. Refresh to see it.')
      if (openOrder(c)) throw new UserError(409, 'They have an open order. Finish or cancel that first.')
      return { status: 'won', wonAt: new Date().toISOString(), managed: true, siteStatus: 'building', ...fees, ...(domain && { domain }), ...(siteName && { siteName }) }
    })
    return client
  }
  const site = await saveLead({ clientId, status: 'won', wonAt: new Date().toISOString(), managed: true, siteStatus: 'building', ...fees, ...(domain && { domain }), ...(siteName && { siteName }) })
  await editLead(clientId, (c) => ({ websiteIds: [...(c.websiteIds ?? []), site.id] }))
  return site
}

// When a client is deleted, so are their other websites. Deleting one of those only takes it off the client.
export async function forgetWebsites(lead) {
  if (lead.clientId) await editLead(lead.clientId, (c) => ({ websiteIds: (c.websiteIds ?? []).filter((id) => id !== lead.id) }))
  else {
    for (const site of await listLeads()) {
      if (site.clientId !== lead.id) continue
      await deleteLead(site.id)
      await deleteFiles(site.id) // its picture
    }
  }
}

// Adds a picture that was just uploaded, below the ones it has.
export async function addPicture(siteId, fileId) {
  const id = await finishPicture(siteId, fileId)
  let full = false
  const found = await editLead(siteId, ({ pictures = [] }) => {
    full = !pictures.includes(id) && pictures.length >= MAX_COVERS
    return { pictures: full || pictures.includes(id) ? pictures : [...pictures, id] }
  })
  if (full) {
    await forgetPicture(siteId, id)
    throw new UserError(400, `A website can have up to ${MAX_COVERS} pictures.`)
  }
  return found
}

// Puts its pictures in this order. The ones left out are deleted.
export async function arrangePictures(siteId, ids) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new UserError(400, 'Choose which pictures to keep.')
  let gone = []
  const found = await editLead(siteId, ({ pictures = [] }) => {
    if (!ids.every((id) => pictures.includes(id))) throw new UserError(409, 'The pictures have changed. Reload the page and try again.')
    gone = pictures.filter((id) => !ids.includes(id))
    return { pictures: ids }
  })
  for (const id of found ? gone : []) await forgetPicture(siteId, id)
  return found
}
