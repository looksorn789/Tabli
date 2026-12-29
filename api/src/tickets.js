import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// Support tickets: one per request from a client, each with a thread of messages.
// They live in their own table, keyed by ticket id with an index on leadId, so a client portal can later
// load just one client's tickets. On your computer they go to api/.data/tickets.jsonl.
//
// { id, leadId, kind, subject, status, createdAt, updatedAt, closedAt?, messages: [{ id, at, from, text, files? }] }
// `siteId` says which website it's about, when they asked from one (see websites.js).

export const TICKET_STATUSES = ['open', 'waiting', 'closed'] // waiting = waiting on the client
export const TICKET_KINDS = ['update', 'fix', 'question', 'content'] // "update" counts against the plan's monthly allowance;
// "content" is text and photos sent while we're still building their website, which doesn't
const FROM = ['team', 'client'] // team = you; client = something they said (logged by you, or by them later)

const text = (v) => (typeof v === 'string' ? v.trim() : '')

function parseMessage(body) {
  const message = text(body?.text)
  if (!message || message.length > 4000) return { error: 'Write the message (up to 4,000 characters).' }
  const from = body?.from ?? 'team'
  if (!FROM.includes(from)) return { error: "From must be 'team' or 'client'." }
  return { message: { id: randomUUID(), at: new Date().toISOString(), from, text: message } }
}

export function parseNewTicket(body) {
  const leadId = text(body?.leadId)
  if (!leadId) return { error: 'Choose a client.' }
  const kind = body?.kind ?? 'update'
  if (!TICKET_KINDS.includes(kind)) return { error: 'Unknown ticket type.' }
  const subject = text(body?.subject)
  if (!subject || subject.length > 150) return { error: 'Give the ticket a subject (up to 150 characters).' }
  const now = new Date().toISOString()
  const ticket = { id: randomUUID(), leadId, kind, subject, status: 'open', createdAt: now, updatedAt: now, messages: [] }
  if (text(body?.text)) {
    const { message, error } = parseMessage({ text: body.text, from: body.from ?? 'client' })
    if (error) return { error }
    ticket.messages.push(message)
  }
  return { ticket }
}

export function parseTicketChanges(body) {
  const changes = {}
  if (body?.status !== undefined) {
    if (!TICKET_STATUSES.includes(body.status)) return { error: 'Unknown status.' }
    changes.status = body.status
  }
  if (body?.kind !== undefined) {
    if (!TICKET_KINDS.includes(body.kind)) return { error: 'Unknown ticket type.' }
    changes.kind = body.kind
  }
  if (body?.subject !== undefined) {
    const subject = text(body.subject)
    if (!subject || subject.length > 150) return { error: 'Give the ticket a subject (up to 150 characters).' }
    changes.subject = subject
  }
  if (!Object.keys(changes).length) return { error: 'Nothing to change.' }
  return { changes }
}

export { parseMessage }

// ---- storage ----

const table = () => process.env.TICKETS_TABLE
const localFile = () => process.env.TICKETS_FILE || fileURLToPath(new URL('../.data/tickets.jsonl', import.meta.url))

let dynamo
async function db() {
  const lib = await import('@aws-sdk/lib-dynamodb')
  if (!dynamo) {
    const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
    dynamo = lib.DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } })
  }
  return { client: dynamo, ...lib }
}

async function readLocal() {
  const content = await readFile(localFile(), 'utf8').catch((err) => (err.code === 'ENOENT' ? '' : Promise.reject(err)))
  return content
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}
const writeLocal = (tickets) => writeFile(localFile(), tickets.map((t) => JSON.stringify(t) + '\n').join(''))

export async function createTicket(ticket) {
  if (table()) {
    const { client, PutCommand } = await db()
    await client.send(new PutCommand({ TableName: table(), Item: ticket }))
  } else {
    await mkdir(dirname(localFile()), { recursive: true })
    await appendFile(localFile(), JSON.stringify(ticket) + '\n')
  }
  return ticket
}

// Newest activity first. With `leadId`, only that client's tickets (the client portal's query).
export async function listTickets(leadId) {
  let items = []
  if (table()) {
    const { client, ScanCommand, QueryCommand } = await db()
    let ExclusiveStartKey
    do {
      const page = await client.send(
        leadId
          ? new QueryCommand({
              TableName: table(),
              IndexName: 'byLead',
              KeyConditionExpression: 'leadId = :l',
              ExpressionAttributeValues: { ':l': leadId },
              ExclusiveStartKey,
            })
          : new ScanCommand({ TableName: table(), ExclusiveStartKey }),
      )
      items.push(...page.Items)
      ExclusiveStartKey = page.LastEvaluatedKey
    } while (ExclusiveStartKey)
  } else {
    items = (await readLocal()).filter((t) => !leadId || t.leadId === leadId)
  }
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

// Reads a ticket, lets `edit(ticket)` return the fields to replace, saves them with a new updatedAt.
// Returns the updated ticket, or null when there is no such ticket.
export async function editTicket(id, edit, now = new Date().toISOString()) {
  if (table()) {
    const { client, GetCommand, PutCommand } = await db()
    const { Item } = await client.send(new GetCommand({ TableName: table(), Key: { id } }))
    if (!Item) return null
    const ticket = { ...Item, ...edit(Item), updatedAt: now }
    await client.send(new PutCommand({ TableName: table(), Item: ticket, ConditionExpression: 'attribute_exists(id)' }))
    return ticket
  }
  const tickets = await readLocal()
  const i = tickets.findIndex((t) => t.id === id)
  if (i < 0) return null
  tickets[i] = { ...tickets[i], ...edit(tickets[i]), updatedAt: now }
  await writeLocal(tickets)
  return tickets[i]
}

// Gives one client's tickets to another. Their dates stay as they were.
// With `siteId`, they're marked as about that website.
export async function moveTickets(from, to, siteId) {
  for (const t of await listTickets(from)) await editTicket(t.id, (old) => ({ leadId: to, ...(siteId && { siteId: old.siteId ?? siteId }) }), t.updatedAt)
}

// Status changes record when a ticket was closed, and clear it when reopened.
export const applyTicketChanges = (changes) => (ticket) => ({
  ...changes,
  ...(changes.status === 'closed' && ticket.status !== 'closed' && { closedAt: new Date().toISOString() }),
  ...(changes.status && changes.status !== 'closed' && { closedAt: undefined }),
})

export async function deleteTickets(match) {
  if (table()) {
    const { client, DeleteCommand } = await db()
    const doomed = (await listTickets()).filter(match)
    for (const t of doomed) await client.send(new DeleteCommand({ TableName: table(), Key: { id: t.id } }))
    return doomed.length
  }
  const tickets = await readLocal()
  const keep = tickets.filter((t) => !match(t))
  if (keep.length !== tickets.length) await writeLocal(keep)
  return tickets.length - keep.length
}
