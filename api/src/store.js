import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { replaceFile } from './replace.js'

// Small key-value records for customer accounts, told apart by the start of their id:
//   account#<id>      who they are, and which client (lead) they belong to
//   email#<address>   a proven email address -> account id
//   identity#<...>    a way of signing in (password, Google, Facebook) -> account id
//   session#<id>      one signed-in browser
//   throttle#<...>    counts attempts, to slow down guessing
//   user#<address>    passwords, ONLY on your computer (on AWS, Cognito keeps them)
// On AWS they're in ACCOUNTS_TABLE; on your computer, api/.data/accounts.json.
//
// `expires` (seconds since 1970) makes a record vanish: ignored from then on, and later deleted by DynamoDB.

const table = () => process.env.ACCOUNTS_TABLE
const localFile = () => process.env.ACCOUNTS_FILE || fileURLToPath(new URL('../.data/accounts.json', import.meta.url))
const live = (item) => (item && (!item.expires || item.expires > Date.now() / 1000) ? item : null)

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
  try {
    return JSON.parse(await readFile(localFile(), 'utf8'))
  } catch (err) {
    if (err.code === 'ENOENT') return {}
    throw err
  }
}

async function read(id) {
  if (!table()) return (await readLocal())[id]
  const { client, GetCommand } = await db()
  return (await client.send(new GetCommand({ TableName: table(), Key: { id }, ConsistentRead: true }))).Item
}

export const get = async (id) => live(await read(id))

let queue = Promise.resolve() // local changes happen one at a time

// The only way to write. `edit(item or null)` returns the new item, null to delete it, or undefined to leave it.
// If someone else changed the record in between, it's read and edited again, so no change is ever lost.
export async function change(id, edit) {
  if (!table()) {
    const job = queue.then(async () => {
      const all = await readLocal()
      const next = await edit(live(all[id]))
      if (next === undefined) return live(all[id])
      if (next === null) delete all[id]
      else all[id] = { ...next, id }
      await mkdir(dirname(localFile()), { recursive: true })
      await writeFile(`${localFile()}.tmp`, JSON.stringify(all, null, 1))
      await replaceFile(`${localFile()}.tmp`, localFile())
      return next && all[id]
    })
    queue = job.catch(() => {})
    return job
  }

  const { client, PutCommand, DeleteCommand } = await db()
  for (let attempt = 0; attempt < 6; attempt++) {
    const before = await read(id)
    const next = await edit(live(before))
    if (next === undefined) return live(before)
    if (next === null && !before) return null
    const condition = before
      ? { ConditionExpression: 'rev = :r', ExpressionAttributeValues: { ':r': before.rev } }
      : { ConditionExpression: 'attribute_not_exists(id)' }
    try {
      if (next === null) {
        await client.send(new DeleteCommand({ TableName: table(), Key: { id }, ...condition }))
        return null
      }
      const item = { ...next, id, rev: (before?.rev ?? 0) + 1 }
      await client.send(new PutCommand({ TableName: table(), Item: item, ...condition }))
      return item
    } catch (err) {
      if (err.name !== 'ConditionalCheckFailedException') throw err
    }
  }
  throw new Error(`Too many people changing ${id.split('#')[0]} at once`)
}

export const remove = (id) => change(id, () => null)

export const inSeconds = (seconds) => Math.floor(Date.now() / 1000) + seconds

// Counts an attempt. Returns false once there have been more than `limit` within `seconds`.
export async function allow(name, limit, seconds) {
  const item = await change(`throttle#${name}`, (t) =>
    t ? (t.count > limit ? undefined : { ...t, count: t.count + 1 }) : { count: 1, expires: inSeconds(seconds) },
  )
  return item.count <= limit
}
export const forgive = (name) => remove(`throttle#${name}`)
