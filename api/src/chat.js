import { randomUUID } from 'node:crypto'
import { UserError } from './errors.js'
import { MAX_CHAT } from './limits.js'
import { getRow, listRows, patchRow, putRow, removeRow } from './rows.js'

// Live chat: one conversation per customer. Whoever has it open asks for new messages every few seconds.
// `side` is who's asking: 'client' (the customer) or 'team' (you).

const PAGE = 50
const OVERLAP = 10_000 // asks again for the last 10 seconds, so messages sent at the same moment aren't missed
const AWAY = 45_000 // you count as away this long after your chat page last asked
const QUIET = 10 * 60_000 // while you're away, at most one email per conversation this often

const group = (leadId) => `chat#${leadId}`
const view = ({ sk, at, from, text }) => ({ id: sk, at, from, text })
const older = (iso, ms) => !iso || Date.now() - new Date(iso) > ms
export const unreadBy = (side, c) => (side === 'team' ? (c?.clientAt ?? '') > (c?.teamRead ?? '') : (c?.teamAt ?? '') > (c?.clientRead ?? ''))

// The newest messages, those since `after` (a message's time), or the page before `before` (a message's id).
export async function readChat(leadId, side, { after, before } = {}) {
  const since = after && new Date(after)
  if (since && Number.isNaN(since.getTime())) throw new UserError(400, 'Invalid time.')
  const [rows, state] = await Promise.all([
    listRows(group(leadId), since ? { from: new Date(since - OVERLAP).toISOString() } : { last: PAGE + 1, ...(typeof before === 'string' && before && { before }) }),
    getRow('inbox', leadId),
  ])
  const messages = (since ? rows : rows.slice(-PAGE)).map(view)

  // Opening it marks what they wrote as read.
  const seen = {}
  const newest = messages.findLast((m) => m.from !== side)?.at
  if (!before && newest && newest > (state?.[`${side}Read`] ?? '')) seen[`${side}Read`] = newest
  if (side === 'team' && state && older(state.teamSeen, 20_000)) seen.teamSeen = new Date().toISOString()
  if (Object.keys(seen).length) await patchRow('inbox', leadId, seen)

  return { messages, readAt: state?.[side === 'team' ? 'clientRead' : 'teamRead'] ?? null, ...(!since && { more: rows.length > PAGE }) }
}

// Saves a message. `email` in the answer says whether you should be emailed about it.
export async function sendChat(leadId, side, body) {
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text || text.length > MAX_CHAT) throw new UserError(400, `Write a message (up to ${MAX_CHAT.toLocaleString('en-US')} characters).`)
  const state = await getRow('inbox', leadId)
  const at = new Date().toISOString()
  const row = await putRow({ pk: group(leadId), sk: `${at}#${randomUUID().slice(0, 8)}`, at, from: side, text })
  const already = state?.emailed && !older(state.emailed, QUIET) && state.emailed > (state.teamSeen ?? '')
  const email = side === 'client' && older(state?.teamSeen, AWAY) && !already
  await patchRow('inbox', leadId, { [`${side}At`]: at, lastAt: at, lastFrom: side, lastText: text.slice(0, 120), ...(email && { emailed: at }) })
  return { message: view(row), email }
}

export const chatUnread = async (leadId) => unreadBy('client', await getRow('inbox', leadId))

// Every conversation for the admin, newest first.
export async function listChats() {
  const rows = (await listRows('inbox')).filter((c) => c.lastAt)
  return rows
    .sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1))
    .map((c) => ({ leadId: c.sk, lastAt: c.lastAt, lastFrom: c.lastFrom, lastText: c.lastText, unread: unreadBy('team', c) }))
}

// Gives one client's conversation to another, keeping the newest of each time if both have one.
export async function moveChat(from, to) {
  const [mine, theirs] = await Promise.all([getRow('inbox', from), getRow('inbox', to)])
  for (const row of await listRows(group(from))) {
    await putRow({ ...row, pk: group(to) })
    await removeRow(row.pk, row.sk)
  }
  if (!mine) return
  const { pk, sk, ...state } = (mine.lastAt ?? '') >= (theirs?.lastAt ?? '') ? { ...theirs, ...mine } : { ...mine, ...theirs }
  for (const key of ['clientAt', 'teamAt', 'clientRead', 'teamRead', 'teamSeen', 'emailed']) {
    const newest = [mine[key], theirs?.[key]].filter(Boolean).sort().at(-1)
    if (newest) state[key] = newest
  }
  await patchRow('inbox', to, state)
  await removeRow('inbox', from)
}

export async function deleteChat(leadId) {
  for (const row of await listRows(group(leadId))) await removeRow(row.pk, row.sk)
  await removeRow('inbox', leadId)
}
