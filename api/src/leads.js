import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { settle } from './billing.js'
import { tidyPhone } from './phone.js'
import { SECTION_ID } from './sections.js'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const text = (v) => (typeof v === 'string' ? v.trim() : '')
const oneLine = (v) => text(v).replace(/\s+/g, ' ') // these go in the email subject

const DATE = /^\d{4}-\d{2}-\d{2}$/
export const isDate = (v) => typeof v === 'string' && DATE.test(v) && !isNaN(Date.parse(v))

// Contact fields, checked the same way on the Get Started form and when you edit them in the admin.
// Each returns { value } or { error }.
const CONTACT = {
  plan: (v) => (oneLine(v).length > 40 ? { error: 'Please choose a plan from the list.' } : { value: oneLine(v) }),
  name: (v) => (oneLine(v) && oneLine(v).length <= 100 ? { value: oneLine(v) } : { error: 'Please add your name.' }),
  // Optional: not everyone has one. The admin shows their own name instead.
  business: (v) => (oneLine(v).length > 120 ? { error: 'That business name is too long (120 characters).' } : { value: oneLine(v) }),
  phone: (v) =>
    tidyPhone(v)
      ? { value: tidyPhone(v) }
      : { error: 'Please check the phone number. For countries outside the US, start with + and the country code.' },
  email: (v) =>
    text(v).length <= 200 && EMAIL.test(text(v))
      ? { value: text(v).toLowerCase() }
      : { error: 'Please add a valid email address.' },
  website: (v) => (text(v).length > 200 ? { error: 'That website address is too long.' } : { value: text(v) }),
}

export const parseContact = (key, value) => CONTACT[key](value)

export function parseLead(body) {
  const lead = {}
  for (const [key, check] of Object.entries(CONTACT)) {
    const { value, error } = check(body?.[key])
    if (error) return { error }
    lead[key] = value
  }
  lead.message = text(body?.message)
  if (!lead.message || lead.message.length > 2000) {
    return { error: 'Tell us a little about the project (up to 2,000 characters).' }
  }
  return { lead }
}

// A lead you add yourself: only a name or a business is needed, and the rest is checked if it's there.
export function parseOwnLead(body) {
  const lead = {}
  for (const [key, check] of Object.entries(CONTACT)) {
    if (!text(body?.[key]) && (key !== 'name' || text(body?.business))) {
      lead[key] = ''
      continue
    }
    const { value, error } = check(body?.[key])
    if (error) return { error: key === 'name' ? 'Add their name or their business (up to 100 characters).' : error }
    lead[key] = value
  }
  lead.message = text(body?.message) || 'Added by you.'
  if (lead.message.length > 2000) return { error: 'Notes can be up to 2,000 characters.' }
  const { sectionId, error } = parseSectionId(body?.sectionId ?? '')
  if (error) return { error }
  return { lead: { ...lead, addedByYou: true, ...(sectionId && { sectionId }) } }
}
const parseSectionId = (id) => (id === '' ? { sectionId: null } : typeof id === 'string' && SECTION_ID.test(id) ? { sectionId: id } : { error: 'Unknown section.' })

// Where you are with each lead, shown and changed on the admin page. "signup" made an account but has no paid plan
// yet (see orders.js); "won" is a paying client;
// "cancelled" is a former client (still counted in gross, no longer in monthly revenue).
export const STATUSES = ['new', 'contacted', 'signup', 'won', 'cancelled', 'lost']

// What the admin page may change on a lead: status, contact fields, fees (whole dollars), the client's
// domain, and dates (followUpOn shows on the Calendar, launchedOn is when their site went live; '' clears a date).
export function parseLeadChanges(body) {
  const changes = {}
  if (body?.status !== undefined) {
    if (!STATUSES.includes(body.status)) return { error: 'Unknown status.' }
    changes.status = body.status
  }
  for (const [key, check] of Object.entries(CONTACT)) {
    if (body?.[key] === undefined) continue
    const { value, error } = check(body[key])
    if (error) return { error }
    changes[key] = value
  }
  for (const key of ['buildFee', 'monthlyFee']) {
    if (body?.[key] === undefined) continue
    if (!Number.isInteger(body[key]) || body[key] < 0 || body[key] > 100000) {
      return { error: 'Fees must be whole dollars between 0 and 100,000.' }
    }
    changes[key] = body[key]
  }
  // Which of your sections it's in (see sections.js); '' takes it out.
  if (body?.sectionId !== undefined) {
    const { sectionId, error } = parseSectionId(body.sectionId)
    if (error) return { error }
    changes.sectionId = sectionId
  }
  // Whether their website is being built, live, paused (e.g. unpaid), or offline for good. Clients see this in their portal.
  if (body?.siteStatus !== undefined) {
    if (!['', 'building', 'live', 'paused', 'offline'].includes(body.siteStatus)) return { error: 'Unknown website status.' }
    changes.siteStatus = body.siteStatus || null
  }
  // What to call the website. Without one, it's the business name (see names.js).
  if (body?.siteName !== undefined) {
    const siteName = text(body.siteName).replace(/\s+/g, ' ')
    if (siteName.length > 120) return { error: 'That website name is too long.' }
    changes.siteName = siteName || null
  }
  if (body?.domain !== undefined) {
    const domain = text(body.domain).toLowerCase()
    if (domain.length > 200) return { error: 'That domain is too long.' }
    changes.domain = domain || null
  }
  for (const key of ['followUpOn', 'launchedOn', 'estimatedStart', 'estimatedLaunch', 'billingStartsOn']) {
    if (body?.[key] === undefined) continue
    if (body[key] === '') changes[key] = null
    else if (isDate(body[key])) changes[key] = body[key]
    else return { error: 'Dates must look like 2027-01-31.' }
  }
  // Correcting when someone became a client or cancelled (e.g. clients from before this admin existed).
  // Stored at midday UTC so the date reads the same in any US time zone.
  for (const [key, field] of [['wonOn', 'wonAt'], ['cancelledOn', 'cancelledAt']]) {
    if (body?.[key] === undefined) continue
    if (!isDate(body[key])) return { error: 'Dates must look like 2027-01-31.' }
    changes[field] = `${body[key]}T12:00:00.000Z`
  }
  // Which terms they're on: true for the current ones, false for the original ones (see billing.js).
  if (body?.managed !== undefined) {
    if (typeof body.managed !== 'boolean') return { error: 'Unknown agreement.' }
    changes.managed = body.managed
  }
  if (!Object.keys(changes).length) return { error: 'Nothing to change.' }
  return { changes }
}

// A note on a lead or client: a call, a decision, where their logins are kept.
export function parseNote(body) {
  const note = text(body?.text)
  if (!note || note.length > 4000) return { error: 'Write the note (up to 4,000 characters).' }
  return { note: { id: randomUUID(), at: new Date().toISOString(), text: note } }
}

// Where a client's project is. This is what they'll see as "Live status" in their portal.
export const PROGRESS_STAGES = ['kickoff', 'content', 'design', 'building', 'review', 'payment', 'live']
export function parseProgress(body) {
  if (!PROGRESS_STAGES.includes(body?.stage)) return { error: 'Unknown stage.' }
  const note = text(body?.note)
  if (note.length > 1000) return { error: 'The note can be up to 1,000 characters.' }
  return { entry: { id: randomUUID(), stage: body.stage, at: new Date().toISOString(), ...(note && { note }) } }
}

// What happened to one of a client's invoices: 'build' (the build fee), a month like '2027-01', or 'upgrade-TB-ABC234'.
//   { status: 'paid', paidOn: '2027-01-03', ref?: 'Zelle confirmation or Wave invoice number' }
//   { status: 'void', ref?: 'why, e.g. free month' }   (not owed)
//   { status: 'open' }                                  (back to unpaid)
export const INVOICE_ID = /^(build|\d{4}-(0[1-9]|1[0-2])|upgrade-TB-[A-Z2-9]{6})$/
export function parsePayment(body) {
  const ref = text(body?.ref)
  if (ref.length > 100) return { error: 'The note is too long (100 characters).' }
  if (body?.status === 'open') return { payment: null }
  if (body?.status === 'void') return { payment: { status: 'void', at: new Date().toISOString(), ...(ref && { ref }) } }
  if (body?.status === 'paid') {
    if (!isDate(body?.paidOn)) return { error: 'Payment date must look like 2027-01-31.' }
    return { payment: { status: 'paid', paidOn: body.paidOn, ...(ref && { ref }) } }
  }
  return { error: "Status must be 'paid', 'void' or 'open'." }
}

// On AWS, LEADS_TABLE names the DynamoDB table. On your computer, leads go to api/.data/leads.jsonl.
const table = () => process.env.LEADS_TABLE
const localFile = () => process.env.LEADS_FILE || fileURLToPath(new URL('../.data/leads.jsonl', import.meta.url))

let dynamo
async function db() {
  const lib = await import('@aws-sdk/lib-dynamodb')
  if (!dynamo) {
    const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
    // Fields left undefined (like doneAt on an open request) are skipped instead of being an error.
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

export async function saveLead(lead) {
  const item = { id: randomUUID(), createdAt: new Date().toISOString(), status: 'new', ...lead }

  if (table()) {
    const { client, PutCommand } = await db()
    await client.send(new PutCommand({ TableName: table(), Item: item }))
  } else {
    await mkdir(dirname(localFile()), { recursive: true })
    await appendFile(localFile(), JSON.stringify(item) + '\n')
  }
  return item
}

// Newest first. A full scan is fine for hundreds of leads; it costs fractions of a cent.
export async function listLeads() {
  let items = []
  if (table()) {
    const { client, ScanCommand } = await db()
    let ExclusiveStartKey
    do {
      const page = await client.send(new ScanCommand({ TableName: table(), ExclusiveStartKey }))
      items.push(...page.Items)
      ExclusiveStartKey = page.LastEvaluatedKey
    } while (ExclusiveStartKey)
  } else {
    items = await readLocal()
  }
  return items
    .map((lead) => settle({ status: 'new', ...lead }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// Applies changes from parseLeadChanges. Becoming a client records wonAt (kept if they were a client
// before); cancelling records cancelledAt. Returns false when there is no lead with that id.
export async function updateLead(id, changes) {
  const now = new Date().toISOString()

  if (table()) {
    const { client, UpdateCommand } = await db()
    // Placeholders for every name, because "status" is a reserved word in DynamoDB.
    const names = {}
    const values = { ':t': now }
    const sets = ['updatedAt = :t']
    const removes = []
    for (const [key, value] of Object.entries(changes)) {
      names[`#${key}`] = key
      if (value === null) {
        removes.push(`#${key}`)
        continue
      }
      values[`:${key}`] = value
      sets.push(`#${key} = :${key}`)
    }
    // Automatic dates, unless this change sets the date itself.
    if (changes.status === 'won') {
      if (!changes.wonAt) sets.push('wonAt = if_not_exists(wonAt, :t)')
      if (!changes.cancelledAt) removes.push('cancelledAt')
    }
    if (changes.status === 'cancelled' && !changes.cancelledAt) sets.push('cancelledAt = :t')
    try {
      await client.send(
        new UpdateCommand({
          TableName: table(),
          Key: { id },
          UpdateExpression: `SET ${sets.join(', ')}${removes.length ? ` REMOVE ${removes.join(', ')}` : ''}`,
          ConditionExpression: 'attribute_exists(id)',
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
        }),
      )
      return true
    } catch (err) {
      if (err.name === 'ConditionalCheckFailedException') return false
      throw err
    }
  }

  return inTurn(async () => {
    const leads = await readLocal()
    const lead = leads.find((l) => l.id === id)
    if (!lead) return false
    Object.assign(lead, changes, { updatedAt: now })
    for (const [key, value] of Object.entries(changes)) if (value === null) delete lead[key]
    if (changes.status === 'won') {
      lead.wonAt ??= now
      if (!changes.cancelledAt) delete lead.cancelledAt
    }
    if (changes.status === 'cancelled' && !changes.cancelledAt) lead.cancelledAt = now
    await writeLocal(leads)
    return true
  })
}

// Two changes at the same moment would undo each other, so on your computer they take turns.
let last = Promise.resolve()
const inTurn = (change) => (last = last.then(change, change))
const writeLocal = (leads) => writeFile(localFile(), leads.map((l) => JSON.stringify(l) + '\n').join(''))

export async function getLead(id) {
  if (table()) {
    const { client, GetCommand } = await db()
    return settle((await client.send(new GetCommand({ TableName: table(), Key: { id } }))).Item) ?? null
  }
  return settle((await readLocal()).find((l) => l.id === id)) ?? null
}

// Removes a lead for good (spam, duplicates). Returns false when there is no such lead.
export async function deleteLead(id) {
  if (table()) {
    const { client, DeleteCommand } = await db()
    try {
      await client.send(new DeleteCommand({ TableName: table(), Key: { id }, ConditionExpression: 'attribute_exists(id)' }))
      return true
    } catch (err) {
      if (err.name === 'ConditionalCheckFailedException') return false
      throw err
    }
  }
  return inTurn(async () => {
    const leads = await readLocal()
    if (!leads.some((l) => l.id === id)) return false
    await writeLocal(leads.filter((l) => l.id !== id))
    return true
  })
}

// Reads a lead, lets `edit(lead)` return the fields to replace (like { requests: [...] }), and saves them.
// Returns false when there is no such lead, or when `edit` returns false (e.g. no such request).
// If someone else changed the lead in between (a customer and you at once), it's read and edited again.
export async function editLead(id, edit, tries = 5) {
  const now = new Date().toISOString()
  if (table()) {
    const { client, GetCommand, UpdateCommand } = await db()
    const { Item } = await client.send(new GetCommand({ TableName: table(), Key: { id }, ConsistentRead: true }))
    if (!Item) return false
    const fields = edit(settle(Item))
    if (!fields) return false
    const names = {}
    const values = { ':t': now, ...(Item.updatedAt && { ':before': Item.updatedAt }) }
    const sets = ['updatedAt = :t']
    for (const [key, value] of Object.entries(fields)) {
      names[`#${key}`] = key
      values[`:${key}`] = value
      sets.push(`#${key} = :${key}`)
    }
    try {
      await client.send(
        new UpdateCommand({
          TableName: table(),
          Key: { id },
          UpdateExpression: `SET ${sets.join(', ')}`,
          ConditionExpression: `attribute_exists(id) AND ${Item.updatedAt ? 'updatedAt = :before' : 'attribute_not_exists(updatedAt)'}`,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: values,
        }),
      )
      return true
    } catch (err) {
      if (err.name !== 'ConditionalCheckFailedException' || tries <= 1) throw err
      return editLead(id, edit, tries - 1)
    }
  }

  return inTurn(async () => {
    const leads = await readLocal()
    const lead = leads.find((l) => l.id === id)
    if (!lead) return false
    const fields = edit(settle(lead))
    if (!fields) return false
    Object.assign(lead, fields, { updatedAt: now })
    await writeLocal(leads)
    return true
  })
}
