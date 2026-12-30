import express from 'express'
import { deleteAccount } from './accounts.js'
import { dayOf, oneEach, today } from './billing.js'
import { deleteChat, listChats, readChat, sendChat } from './chat.js'
import { deleteFile, deleteFiles, fileLink, listFiles, localFiles, pictureLinks, startPicture } from './files.js'
import { requireAdmin } from './admin.js'
import { auth } from './auth/routes.js'
import {
  INVOICE_ID,
  deleteLead,
  editLead,
  getLead,
  listLeads,
  parseLead,
  parseLeadChanges,
  parseNote,
  parseOwnLead,
  parsePayment,
  parseProgress,
  saveLead,
  updateLead,
} from './leads.js'
import {
  applyTicketChanges,
  createTicket,
  deleteTickets,
  editTicket,
  listTickets,
  parseMessage,
  parseNewTicket,
  parseTicketChanges,
} from './tickets.js'
import { linkAccount, unlinkAccount } from './linking.js'
import { notifyNewLead } from './notify.js'
import { cancelOrder, cancelSubscription, invoiceOrder, keepSubscription, payOrder, reconcileOrder } from './orders.js'
import { portal } from './portal.js'
import { canPreview } from './preview.js'
import { addPicture, addWebsite, arrangePictures, forgetWebsites, listEveryone } from './websites.js'
import { chooseBusiness, forgetInvoice, makeInvoice, sendInvoice, waveStatus } from './wave.js'
import { getSections, saveSections } from './sections.js'
import { getSettings, parseSettings, saveSettings } from './settings.js'

export const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '20kb' }))

app.get('/api/health', (req, res) => res.json({ ok: true }))

// Plans, prices and payment details for the website. { settings: null } means "use the built-in defaults".
app.get('/api/settings', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60')
  res.json({ settings: await getSettings() })
})

// "Book a call" form on the landing page.
app.post('/api/leads', async (req, res) => {
  // Bots fill in the hidden field. Answer as if it worked so they don't retry.
  if (req.body?.nickname) return res.status(201).json({ ok: true })

  const { lead, error } = parseLead(req.body)
  if (error) return res.status(400).json({ error })

  const saved = await saveLead(lead)
  // The request is already saved, so a failed email shouldn't show the visitor an error.
  try {
    const earlier = (await listLeads()).filter((l) => l.email === saved.email && l.id !== saved.id)
    const plan = (await getSettings())?.plans.find((p) => p.name === saved.plan)
    await notifyNewLead(saved, { plan, earlier })
  } catch (err) {
    console.error('Lead email failed', err)
  }
  res.status(201).json({ ok: true })
})

// Customer accounts, and what customers can do once they're logged in.
app.use('/api/auth', auth)
app.use('/api/portal', portal)
app.use('/api/local-files', localFiles)

// ---- Admin: everything about leads and clients ----

const notFound = (res, what = 'Lead') => res.status(404).json({ error: `${what} not found.` })

app.get('/api/admin/leads', requireAdmin, async (req, res) => {
  res.json({ leads: await listEveryone() })
})

// A lead you add yourself. Unlike the website's form, this doesn't email you.
app.post('/api/admin/leads', requireAdmin, async (req, res) => {
  const { lead, error } = parseOwnLead(req.body)
  if (error) return res.status(400).json({ error })
  const { id } = await saveLead(lead)
  res.status(201).json({ id })
})

// Your own sections on the Leads page.
app.get('/api/admin/sections', requireAdmin, async (req, res) => res.json({ sections: await getSections() }))
app.put('/api/admin/sections', requireAdmin, async (req, res) => res.json({ sections: await saveSections(req.body?.sections) }))

// Status, contact details, plan, fees, domain and dates.
app.patch('/api/admin/leads/:id', requireAdmin, async (req, res) => {
  const { changes, error } = parseLeadChanges(req.body)
  if (error) return res.status(400).json({ error })
  const lead = await getLead(req.params.id)
  if (!lead) return notFound(res)
  // Correcting the date of a cancellation that took effect by itself.
  if (changes.cancelledAt && lead.status === 'cancelled') changes.status ??= 'cancelled'
  if (changes.status) changes.cancelRequest = null // ending it now, or restarting, replaces a planned end
  if (changes.status === 'won') {
    if (!lead.wonAt) changes.managed ??= true // new clients are on the current terms
    // They don't owe the months they were away.
    if (lead.status === 'cancelled') changes.gaps = [...(lead.gaps ?? []), { from: dayOf(lead.cancelledAt), to: today() }]
  }
  if (!(await updateLead(req.params.id, changes))) return notFound(res)
  res.json({ ok: true })
})

// Plan orders: invoice sent, payment confirmed, noted in Wave, or cancelled.
const orderSteps = {
  invoice: invoiceOrder,
  pay: payOrder,
  reconcile: reconcileOrder,
  cancel: (lead, order) => cancelOrder(lead, order, 'team'),
}
app.post('/api/admin/leads/:id/orders/:order/:step', requireAdmin, async (req, res) => {
  const step = Object.hasOwn(orderSteps, req.params.step) && orderSteps[req.params.step]
  if (!step) return notFound(res, 'Step')
  if (!(await editLead(req.params.id, (lead) => step(lead, req.params.order, req.body)))) return notFound(res)
  res.json({ ok: true })
})

// Cancelling for a customer who asked by phone or email, at the end of the month they've paid for, and undoing it.
app.post('/api/admin/leads/:id/cancellation', requireAdmin, async (req, res) => {
  if (!(await editLead(req.params.id, (lead) => cancelSubscription(lead, { by: 'team' })))) return notFound(res)
  res.status(201).json({ ok: true })
})
app.delete('/api/admin/leads/:id/cancellation', requireAdmin, async (req, res) => {
  if (!(await editLead(req.params.id, keepSubscription))) return notFound(res)
  res.json({ ok: true })
})

// Whether a website can be shown in the preview on its card.
app.get('/api/admin/leads/:id/preview', requireAdmin, async (req, res) => {
  const lead = await getLead(req.params.id)
  if (!lead) return notFound(res)
  res.json({ ok: await canPreview(lead.domain) })
})

// The pictures on that card, shown one below the other after the real landing page.
app.get('/api/admin/leads/:id/pictures', requireAdmin, async (req, res) => {
  const lead = await getLead(req.params.id)
  if (!lead) return notFound(res)
  res.json({ pictures: await pictureLinks(lead) })
})
app.post('/api/admin/leads/:id/pictures', requireAdmin, async (req, res) => {
  if (!(await getLead(req.params.id))) return notFound(res)
  res.status(201).json(await startPicture(req.params.id, req.body))
})
app.post('/api/admin/leads/:id/pictures/:file/done', requireAdmin, async (req, res) => {
  if (!(await addPicture(req.params.id, req.params.file))) return notFound(res)
  res.json({ ok: true })
})
app.put('/api/admin/leads/:id/pictures', requireAdmin, async (req, res) => {
  if (!(await arrangePictures(req.params.id, req.body?.ids))) return notFound(res)
  res.json({ ok: true })
})

// Invoices in Wave (see wave.js). `invoice` is one of a website's invoices, or an order's number.
app.get('/api/admin/wave', requireAdmin, async (req, res) => res.json(await waveStatus()))
app.put('/api/admin/wave', requireAdmin, async (req, res) => res.json(await chooseBusiness(req.body)))
app.post('/api/admin/leads/:id/wave/:invoice', requireAdmin, async (req, res) => res.status(201).json(await makeInvoice(req.params.id, req.params.invoice, req.body)))
app.post('/api/admin/leads/:id/wave/:invoice/send', requireAdmin, async (req, res) => {
  await sendInvoice(req.params.id, req.params.invoice)
  res.json({ ok: true })
})
app.delete('/api/admin/leads/:id/wave/:invoice', requireAdmin, async (req, res) => {
  await forgetInvoice(req.params.id, req.params.invoice)
  res.json({ ok: true })
})

// Another website for a client. After that, its record works like any other here.
app.post('/api/admin/leads/:id/websites', requireAdmin, async (req, res) => {
  const { id } = await addWebsite(req.params.id, req.body)
  res.status(201).json({ id })
})

// Joining a plan's record to an account that signed up with another email address, and undoing a wrong one.
app.post('/api/admin/leads/:id/link', requireAdmin, async (req, res) => {
  await linkAccount(req.params.id, req.body?.account)
  res.status(201).json({ ok: true })
})
app.delete('/api/admin/leads/:id/link', requireAdmin, async (req, res) => {
  await unlinkAccount(req.params.id)
  res.json({ ok: true })
})

// Deleting someone also deletes their login, support tickets, chat and files.
app.delete('/api/admin/leads/:id', requireAdmin, async (req, res) => {
  const lead = await getLead(req.params.id)
  if (!lead) return notFound(res)
  if (lead.accountId) await deleteAccount(lead.accountId)
  await forgetWebsites(lead)
  if (!(await deleteLead(req.params.id))) return notFound(res)
  await deleteTickets((t) => t.leadId === req.params.id)
  await deleteChat(req.params.id)
  await deleteFiles(req.params.id)
  res.json({ ok: true })
})

// Live chat with customers who have an account.
app.get('/api/admin/chats', requireAdmin, async (req, res) => res.json({ chats: await listChats() }))
app.get('/api/admin/leads/:id/chat', requireAdmin, async (req, res) => res.json(await readChat(req.params.id, 'team', req.query)))
app.post('/api/admin/leads/:id/chat', requireAdmin, async (req, res) => {
  const lead = await getLead(req.params.id)
  if (!lead) return notFound(res)
  if (!lead.accountId) return res.status(409).json({ error: 'They have no account yet, so they can’t see the chat.' })
  const { message } = await sendChat(lead.id, 'team', req.body)
  res.status(201).json({ message })
})

// Files they uploaded.
app.get('/api/admin/leads/:id/files', requireAdmin, async (req, res) => res.json({ files: await listFiles(req.params.id) }))
app.get('/api/admin/leads/:id/files/:file/link', requireAdmin, async (req, res) => res.json({ url: await fileLink(req.params.id, req.params.file) }))
app.delete('/api/admin/leads/:id/files/:file', requireAdmin, async (req, res) => {
  await deleteFile(req.params.id, req.params.file)
  res.json({ ok: true })
})

// Support tickets, each with a thread of messages.
app.get('/api/admin/tickets', requireAdmin, async (req, res) => {
  res.json({ tickets: await listTickets() })
})

app.post('/api/admin/tickets', requireAdmin, async (req, res) => {
  const { ticket, error } = parseNewTicket(req.body)
  if (error) return res.status(400).json({ error })
  if (!(await getLead(ticket.leadId))) return notFound(res, 'Client')
  res.status(201).json({ ticket: await createTicket(ticket) })
})

// Status (open, waiting on the client, closed), type and subject.
app.patch('/api/admin/tickets/:id', requireAdmin, async (req, res) => {
  const { changes, error } = parseTicketChanges(req.body)
  if (error) return res.status(400).json({ error })
  const ticket = await editTicket(req.params.id, applyTicketChanges(changes))
  if (!ticket) return notFound(res, 'Ticket')
  res.json({ ticket })
})

// A reply from you ("team"), or something the client said that you're logging ("client").
// Your reply moves an open ticket to "waiting on client"; their message reopens it.
app.post('/api/admin/tickets/:id/messages', requireAdmin, async (req, res) => {
  const { message, error } = parseMessage(req.body)
  if (error) return res.status(400).json({ error })
  const ticket = await editTicket(req.params.id, (t) => ({
    messages: [...(t.messages ?? []), message],
    ...(message.from === 'client' && t.status !== 'open' && { status: 'open', closedAt: undefined }),
    ...(message.from === 'team' && t.status === 'open' && { status: 'waiting' }),
  }))
  if (!ticket) return notFound(res, 'Ticket')
  res.status(201).json({ ticket })
})

app.delete('/api/admin/tickets/:id', requireAdmin, async (req, res) => {
  if (!(await deleteTickets((t) => t.id === req.params.id))) return notFound(res, 'Ticket')
  res.json({ ok: true })
})

// Live status: move a client's project to a stage (with an optional note to them). Each move is kept as history.
app.post('/api/admin/leads/:id/progress', requireAdmin, async (req, res) => {
  const { entry, error } = parseProgress(req.body)
  if (error) return res.status(400).json({ error })
  const found = await editLead(req.params.id, (lead) => ({
    progress: oneEach([...(lead.progress ?? []), entry]),
    // Launching starts monthly billing for managed clients (see billing.js).
    ...(entry.stage === 'live' && { siteStatus: 'live', ...(!lead.launchedOn && { launchedOn: today() }) }),
  }))
  if (!found) return notFound(res)
  res.status(201).json({ entry })
})

// Notes.
app.post('/api/admin/leads/:id/notes', requireAdmin, async (req, res) => {
  const { note, error } = parseNote(req.body)
  if (error) return res.status(400).json({ error })
  if (!(await editLead(req.params.id, (lead) => ({ notes: [...(lead.notes ?? []), note] })))) return notFound(res)
  res.status(201).json({ note })
})

app.delete('/api/admin/leads/:id/notes/:noteId', requireAdmin, async (req, res) => {
  const found = await editLead(req.params.id, (lead) => {
    const list = lead.notes ?? []
    return list.some((n) => n.id === req.params.noteId) && { notes: list.filter((n) => n.id !== req.params.noteId) }
  })
  if (!found) return notFound(res, 'Note')
  res.json({ ok: true })
})

// Invoices: mark one paid, void or open again. The invoices themselves are worked out from the client's fees.
app.put('/api/admin/leads/:id/invoices/:invoice', requireAdmin, async (req, res) => {
  if (!INVOICE_ID.test(req.params.invoice)) return res.status(400).json({ error: 'Unknown invoice.' })
  const { payment, error } = parsePayment(req.body)
  if (error) return res.status(400).json({ error })
  const found = await editLead(req.params.id, (lead) => {
    const payments = { ...(lead.payments ?? {}) }
    if (payment) payments[req.params.invoice] = payment
    else delete payments[req.params.invoice]
    return { payments }
  })
  if (!found) return notFound(res)
  res.json({ ok: true })
})

// Settings page: change plans, prices and payment details. The website shows them within a minute.
app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  const { settings, error } = parseSettings(req.body)
  if (error) return res.status(400).json({ error })
  await saveSettings(settings)
  res.json({ settings })
})

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }))

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.userMessage) return res.status(err.status).json({ error: err.userMessage, code: err.code })
  const status = err.status || 500
  if (status >= 500) console.error(err)
  res
    .status(status)
    .json({ error: status === 413 ? 'That is too much to save at once.' : status < 500 ? 'Invalid request.' : 'Something went wrong. Please try again.' })
})
