import { randomUUID } from 'node:crypto'
import { getAccount } from './accounts.js'
import { moveChat } from './chat.js'
import { UserError } from './errors.js'
import { listFiles } from './files.js'
import { deleteLead, editLead, getLead, saveLead } from './leads.js'
import { isOpen } from './orders.js'
import * as store from './store.js'
import { moveTickets } from './tickets.js'
import { isClient } from './websites.js'

// A sign-up joins the client or enquiry with the same email address by itself (see accounts.js). When someone signs
// up with a different address, you end up with two records: one with their plan and payments but no login, and one
// with a login but no plan. This joins them. The plan's record stays, and the login moves onto it.
// If the account already has a website, the plan becomes another of its websites instead (see websites.js).

const inUse = (lead) => isClient(lead) || lead.websiteIds?.length > 0 || lead.orders?.some(isOpen) || Boolean(lead.wonAt) || Object.keys(lead.payments ?? {}).length > 0

// `planId` is the record with the plan, `signUpId` the one with the login. Safe to run again if it stops halfway.
export async function linkAccount(planId, signUpId) {
  if (typeof signUpId !== 'string' || planId === signUpId) throw new UserError(400, 'Choose an account to link.')
  const [plan, signUp] = await Promise.all([getLead(planId), getLead(signUpId)])
  if (!plan || !signUp) throw new UserError(404, 'That client no longer exists. Refresh and try again.')
  const account = signUp.accountId && (await getAccount(signUp.accountId))
  if (!account) throw new UserError(409, 'They don’t have an account to link.')
  if (plan.clientId) throw new UserError(409, 'That website already belongs to a client.')
  if (inUse(signUp)) return attachWebsite(plan, signUp)

  const noteId = `link-${signUpId}`
  const linked = await editLead(planId, (lead) => {
    if (lead.accountId && lead.accountId !== signUp.accountId) throw new UserError(409, 'This client already has an account.')
    if (lead.notes?.some((n) => n.id === noteId)) return {} // done already, before something later failed
    const now = new Date().toISOString()
    return {
      accountId: signUp.accountId,
      accountAt: signUp.accountAt,
      accountEmail: account.email,
      signInWith: signUp.signInWith ?? ['Email'],
      linkedAt: now,
      ...(!isClient(lead) && { status: 'signup' }),
      ...(!lead.phone && signUp.phone && { phone: signUp.phone }),
      ...(!lead.business && signUp.business && { business: signUp.business }),
      orders: [...(signUp.orders ?? []), ...(lead.orders ?? [])],
      notes: [
        ...(signUp.notes ?? []),
        ...(lead.notes ?? []),
        { id: noteId, at: now, text: `Linked to the account of ${signUp.name}${signUp.business ? ` (${signUp.business})` : ''}, ${account.email}. When they signed up: ${signUp.message}`.slice(0, 4000) },
      ],
    }
  })
  if (!linked) throw new UserError(404, 'That client no longer exists. Refresh and try again.')
  await store.change(`account#${signUp.accountId}`, (a) => (a ? { ...a, leadId: planId } : undefined))
  await moveTickets(signUpId, planId)
  await moveChat(signUpId, planId)
  await deleteLead(signUpId)
}

// Makes a client's record one of another client's websites. Its contact details are kept aside, to undo it.
async function attachWebsite(plan, client) {
  if (plan.accountId) throw new UserError(409, 'This client already has an account.')
  if (!isClient(plan)) throw new UserError(409, 'That account already has a plan, so there’s nothing to link from this enquiry.')
  if ((await listFiles(plan.id)).length) throw new UserError(409, 'This client has uploaded files. Download and delete those first.')
  const contact = { name: plan.name, business: plan.business ?? '', email: plan.email, phone: plan.phone ?? '', website: plan.website ?? '' }
  const ids = [plan.id, ...(plan.websiteIds ?? [])]
  const notes = [
    ...(plan.notes ?? []),
    { id: randomUUID(), at: new Date().toISOString(), text: `Added the website of ${plan.business || plan.name}${plan.domain ? ` (${plan.domain})` : ''}, whose contact was ${plan.name}, ${plan.email}, ${plan.phone || 'no phone'}.` },
  ]
  // The client first: a website only counts as theirs once its own record says so too.
  await editLead(client.id, (c) => ({
    websiteIds: [...new Set([...(c.websiteIds ?? []), ...ids])],
    notes: [...(c.notes ?? []), ...notes.filter((n) => !c.notes?.some((x) => x.id === n.id))],
  }))
  for (const id of ids) {
    await editLead(id, (site) => {
      if (site.accountId) throw new UserError(409, 'This client already has an account.')
      return { clientId: client.id, contact, name: '', business: '', email: '', phone: '', website: '', notes: [], ...(id === plan.id && { websiteIds: [] }) }
    })
  }
  await moveTickets(plan.id, client.id, plan.id)
  await moveChat(plan.id, client.id)
}

// Gives a website added that way its own client record back.
async function detachWebsite(site) {
  if (!site.contact) throw new UserError(409, 'Only a website you linked yourself can be unlinked.')
  await editLead(site.id, () => ({ ...site.contact, clientId: null, contact: null }))
  await editLead(site.clientId, (c) => ({ websiteIds: (c.websiteIds ?? []).filter((id) => id !== site.id) }))
}

// Undoes a wrong link: the login gets an empty record of its own again. Messages and tickets stay with the plan.
export async function unlinkAccount(planId) {
  const plan = await getLead(planId)
  if (plan?.clientId) return detachWebsite(plan)
  if (!plan?.linkedAt || !plan.accountId) throw new UserError(409, 'Only an account you linked yourself can be unlinked.')
  const account = await getAccount(plan.accountId)
  if (account) {
    const fresh = await saveLead({
      status: 'signup',
      accountId: plan.accountId,
      accountAt: plan.accountAt,
      signInWith: plan.signInWith,
      name: `${account.firstName} ${account.lastName}`.trim() || account.email,
      business: '',
      phone: '',
      email: account.email,
      website: '',
      plan: '',
      message: 'Created an account on the website.',
    })
    await store.change(`account#${plan.accountId}`, (a) => (a ? { ...a, leadId: fresh.id } : undefined))
  }
  await editLead(planId, (lead) => ({
    accountId: null,
    accountAt: null,
    accountEmail: null,
    signInWith: null,
    linkedAt: null,
    ...(lead.status === 'signup' && { status: 'contacted' }),
    // Renamed, so linking the same record again isn't mistaken for a link that stopped halfway.
    notes: [
      ...(lead.notes ?? []).map((n) => (n.id.startsWith('link-') ? { ...n, id: randomUUID() } : n)),
      { id: randomUUID(), at: new Date().toISOString(), text: `Unlinked from the account ${account?.email ?? ''}`.trim() + '.' },
    ],
  }))
}
