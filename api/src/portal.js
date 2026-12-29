import express from 'express'
import { saveDetails } from './accounts.js'
import { readNames, requireOpen } from './auth/routes.js'
import { requireCustomer, requireOurPage } from './auth/session.js'
import { chatUnread, readChat, sendChat } from './chat.js'
import { UserError } from './errors.js'
import { websiteName } from './names.js'
import { TERMS_DATE, needsTerms, termsText } from './billing.js'
import { deleteFile, fileLink, finishUpload, listFiles, pickFiles, pictureLinks, startUpload } from './files.js'
import { changeFile, deleteFolder, listFolders, makeFolder, moveFolder, readPath } from './folders.js'
import { editLead, getLead } from './leads.js'
import { notifyCancellation, notifyChat, notifyKept, notifyOrder, notifyTicket, thankForOrder, tryTo } from './notify.js'
import { cancelOrder, cancelSubscription, keepSubscription, oneTimePaid, openOrder, requestOrder } from './orders.js'
import { canPreview } from './preview.js'
import { getSettings } from './settings.js'
import { allow } from './store.js'
import { invoicePdf, shownInvoices } from './wave.js'
import { websitesOf, withContact } from './websites.js'
import { createTicket, editTicket, listTickets, parseMessage, parseNewTicket } from './tickets.js'

// The customer portal. Every route works only on the logged-in customer's own record (req.client): no route
// takes a client id, and tickets are checked to be theirs. ?website=<id> says which of their websites it's about,
// and only works for one of theirs.
export const portal = express.Router()
portal.use(requireOpen, requireOurPage, requireCustomer)

// Only what a customer should see. Your notes, follow-up dates and Wave bookkeeping are left out on purpose,
// so add fields here one at a time.
const orderFor = ({ id, type, status, plan, fromPlan, fromMonthly, design, addOn, notes, features, limits, oneTime, monthly, createdAt, invoiceNumber, invoicedAt, paidOn, agreement }) => ({
  id, type, status, plan, fromPlan, fromMonthly, design, addOn, notes, features, limits, oneTime, monthly, createdAt, invoiceNumber, invoicedAt, paidOn, agreement,
})
const clientFor = (c) => ({
  id: c.id,
  name: c.name,
  needsDetails: Boolean(c.needsDetails),
  business: c.business,
  phone: c.phone,
  email: c.email,
  status: c.status === 'won' || c.status === 'cancelled' ? c.status : 'signup',
  plan: c.status === 'won' || c.status === 'cancelled' ? c.plan : '',
  buildFee: c.buildFee,
  monthlyFee: c.monthlyFee,
  priorFees: c.priorFees,
  upgrades: c.upgrades,
  payments: Object.fromEntries(Object.entries(c.payments ?? {}).map(([id, { status, paidOn }]) => [id, { status, paidOn }])),
  waveInvoices: shownInvoices(c),
  oneTimePaid: oneTimePaid(c),
  wonAt: c.wonAt,
  cancelledAt: c.cancelledAt,
  cancelRequest: c.cancelRequest,
  managed: Boolean(c.managed),
  billingStartsOn: c.billingStartsOn,
  gaps: c.gaps,
  siteStatus: c.siteStatus,
  domain: c.domain,
  pictures: c.pictures ?? [],
  siteName: websiteName(c),
  needsTerms: needsTerms(c),
  launchedOn: c.launchedOn,
  estimatedStart: c.estimatedStart,
  estimatedLaunch: c.estimatedLaunch,
  progress: c.progress ?? [],
  orders: (c.orders ?? []).map(orderFor),
})

async function sendAll(req, res, status = 200) {
  const id = req.client.id
  const [client, tickets, files, folders, unread] = await Promise.all([getLead(id), listTickets(id), listFiles(id), listFolders(id), chatUnread(id)])
  const websites = await websitesOf(client)
  const { firstName, lastName, email } = req.account
  res.status(status).json({ account: { firstName, lastName, email }, client: clientFor(client), websites: websites.map(clientFor), tickets, files, folders, chatUnread: unread })
}

portal.get('/', (req, res) => sendAll(req, res))

// Sets req.site: the website this is about, or their first one. req.isHere says whether a file or folder is that one's:
// ones whose website is gone, or from before they had one, are with the first.
async function pickWebsite(req, res, next) {
  const websites = await websitesOf(req.client)
  req.site = req.query.website === undefined ? websites[0] : websites.find((s) => s.id === req.query.website)
  if (!req.site) throw new UserError(404, 'Website not found.')
  req.isHere = ({ siteId }) => (websites.some((s) => s.id === siteId) ? siteId : websites[0].id) === req.site.id
  next()
}
const readSite = async (req) => withContact(await getLead(req.site.id), await getLead(req.client.id))

// Only once: after that, they ask us to change it, as invoices use these names.
portal.post('/details', async (req, res) => {
  if (!req.client.needsDetails) throw new UserError(409, 'Your details are already saved.')
  req.account = await saveDetails(req.account, readNames(req.body))
  await sendAll(req, res)
})

async function limit(req, what, times) {
  if (!(await allow(`${what}:${req.account.accountId}`, times, 60 * 60))) {
    throw new UserError(429, 'That’s a lot at once. Please try again in an hour.')
  }
}

// "Request invoice", at the end of the order review.
portal.post('/orders', pickWebsite, async (req, res) => {
  await limit(req, 'order', 10)
  const settings = await getSettings()
  if (!settings) throw new UserError(503, 'Ordering isn’t open yet. Please open a support ticket and we’ll help you.')
  await editLead(req.site.id, (lead) => requestOrder(lead, req.body, settings.plans))
  const client = await readSite(req)
  const order = openOrder(client)
  await Promise.all([tryTo('Order confirmation', thankForOrder({ order, client })), tryTo('Order', notifyOrder({ order, client }))])
  await sendAll(req, res, 201)
})

portal.delete('/orders/:id', pickWebsite, async (req, res) => {
  await editLead(req.site.id, (lead) => cancelOrder(lead, req.params.id, 'customer'))
  await sendAll(req, res)
})

portal.get('/invoices/:id/pdf', pickWebsite, async (req, res) => {
  await limit(req, 'invoice', 60)
  const { pdf, number } = await invoicePdf(req.site, req.params.id)
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="Tabli invoice ${String(number).replace(/[^\w-]/g, '')}.pdf"`, 'X-Content-Type-Options': 'nosniff' }).send(pdf)
})

// Accepting the terms, for a client who didn't order online. Keeps exactly what they agreed to, and the version and time.
portal.post('/terms', pickWebsite, async (req, res) => {
  const { agree, understand, termsDate, plan, buildFee, monthlyFee } = req.body ?? {}
  if (agree !== true || understand !== true) throw new UserError(400, 'Please tick both boxes first.')
  await editLead(req.site.id, (site) => {
    if (!needsTerms(site)) return null // already done, e.g. in another tab
    // What they agree to must be what's on their screen.
    if (termsDate !== TERMS_DATE || (plan ?? '') !== (site.plan ?? '') || (buildFee ?? null) !== (site.buildFee ?? null) || (monthlyFee ?? null) !== (site.monthlyFee ?? null)) {
      throw new UserError(409, 'The details changed while you were looking. Refresh the page and review them again.')
    }
    return {
      termsAccepted: {
        date: TERMS_DATE, at: new Date().toISOString(), text: termsText(site), email: req.account.email,
        plan: site.plan, buildFee: site.buildFee, monthlyFee: site.monthlyFee,
      },
    }
  })
  await sendAll(req, res, 201)
})

// Cancelling a website's subscription. It ends by itself after the last day they've paid for; until then they can undo it.
portal.post('/cancellation', pickWebsite, async (req, res) => {
  await limit(req, 'cancel', 5)
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
  if (reason.length > 1000) throw new UserError(400, 'Your reason can be up to 1,000 characters.')
  const order = openOrder(req.site)
  await editLead(req.site.id, (lead) => cancelSubscription(lead, { reason, by: 'customer' }))
  await tryTo('Cancellation', notifyCancellation({ client: await readSite(req), order }))
  await sendAll(req, res, 201)
})

portal.delete('/cancellation', pickWebsite, async (req, res) => {
  const wasEnding = Boolean(req.site.cancelRequest)
  await editLead(req.site.id, keepSubscription)
  if (wasEnding) await tryTo('Kept subscription', notifyKept({ client: await readSite(req) }))
  await sendAll(req, res)
})

portal.post('/tickets', async (req, res) => {
  const { ticket, error } = parseNewTicket({
    kind: req.body?.kind,
    subject: req.body?.subject,
    text: req.body?.text,
    leadId: req.client.id,
    from: 'client',
  })
  if (error) throw new UserError(400, error)
  if (!ticket.messages.length) throw new UserError(400, 'Tell us what you need.')
  await openTicket(req, res, ticket)
})
async function openTicket(req, res, ticket) {
  await limit(req, 'ticket', 20)
  await createTicket(ticket)
  await tryTo('Ticket', notifyTicket({ ticket, client: req.site ?? req.client, tickets: await listTickets(req.client.id) }))
  await sendAll(req, res, 201)
}

// ---- My Website: changes and files for their website ----

const requireActive = (websites) => {
  if (!websites.some((s) => s.status === 'won')) throw new UserError(403, 'You can send changes and files once your plan has started.')
}

// Becomes a ticket, so it's answered and tracked like any other request.
portal.post('/edits', pickWebsite, async (req, res) => {
  requireActive([req.site])
  const page = typeof req.body?.page === 'string' ? req.body.page.trim() : ''
  if (page.length > 100) throw new UserError(400, 'The page name can be up to 100 characters.')
  const files = await pickFiles(req.client.id, req.body?.files)
  const words = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!words && !files.length) throw new UserError(400, 'Describe the change, or add files.')
  const launched = req.site.launchedOn || req.site.siteStatus === 'live'
  const { ticket, error } = parseNewTicket({
    kind: launched ? 'update' : 'content',
    subject: `${launched ? 'Change to' : 'Content for'} ${page || 'my website'}`,
    text: words || 'See the attached files.',
    leadId: req.client.id,
    from: 'client',
  })
  if (error) throw new UserError(400, error)
  ticket.siteId = req.site.id
  if (files.length) ticket.messages[0].files = files
  await openTicket(req, res, ticket)
})

portal.post('/files', pickWebsite, async (req, res) => {
  requireActive([req.site])
  await limit(req, 'upload', 500) // a folder can have many
  res.status(201).json(await startUpload(req.client.id, req.body, { siteId: req.site.id, folder: readPath(req.body?.folder) }))
})
portal.post('/files/:id/done', async (req, res) => {
  requireActive(await websitesOf(req.client))
  res.json({ file: await finishUpload(req.client.id, req.params.id) })
})
portal.get('/files/:id/link', async (req, res) => res.json({ url: await fileLink(req.client.id, req.params.id) }))
portal.patch('/files/:id', pickWebsite, async (req, res) => {
  await limit(req, 'organize', 500)
  await changeFile(req.client.id, req.params.id, req.isHere, req.body)
  await sendAll(req, res)
})
portal.delete('/files/:id', async (req, res) => {
  await deleteFile(req.client.id, req.params.id)
  await sendAll(req, res)
})
portal.post('/folders', pickWebsite, async (req, res) => {
  requireActive([req.site])
  await limit(req, 'organize', 500)
  await makeFolder(req.client.id, req.site.id, req.isHere, req.body)
  await sendAll(req, res, 201)
})
portal.patch('/folders', pickWebsite, async (req, res) => {
  await limit(req, 'organize', 500)
  await moveFolder(req.client.id, req.isHere, req.body)
  await sendAll(req, res)
})
portal.post('/folders/delete', pickWebsite, async (req, res) => {
  await limit(req, 'organize', 500)
  await deleteFolder(req.client.id, req.isHere, req.body)
  await sendAll(req, res)
})

// What's on their website's card: the real landing page if it can be shown, then the pictures you uploaded in the admin.
portal.get('/pictures', pickWebsite, async (req, res) => res.json({ pictures: await pictureLinks(req.site) }))
portal.get('/preview', pickWebsite, async (req, res) => {
  await limit(req, 'preview', 60)
  res.json({ ok: await canPreview(req.site.domain) })
})
// ---- Live chat ----

portal.get('/chat', async (req, res) => res.json(await readChat(req.client.id, 'client', req.query)))
portal.post('/chat', async (req, res) => {
  await limit(req, 'chat', 120)
  const { message, email } = await sendChat(req.client.id, 'client', req.body)
  if (email) await tryTo('Chat', notifyChat({ message, client: req.client }))
  res.status(201).json({ message })
})

portal.post('/tickets/:id/messages', async (req, res) => {
  const { message, error } = parseMessage({ text: req.body?.text, from: 'client' })
  if (error) throw new UserError(400, error)
  // The same answer for someone else's ticket as for one that doesn't exist.
  const tickets = await listTickets(req.client.id)
  if (!tickets.some((t) => t.id === req.params.id)) throw new UserError(404, 'Ticket not found.')
  const files = await pickFiles(req.client.id, req.body?.files)
  if (files.length) message.files = files
  await limit(req, 'ticket', 20)
  const ticket = await editTicket(req.params.id, (t) => ({
    messages: [...(t.messages ?? []), message],
    ...(t.status !== 'open' && { status: 'open', closedAt: undefined }),
  }))
  if (!ticket) throw new UserError(404, 'Ticket not found.')
  await tryTo('Ticket', notifyTicket({ ticket, client: req.client, tickets, isReply: true }))
  await sendAll(req, res, 201)
})
