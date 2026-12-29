import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { replaceFile } from './replace.js'

// Chat messages and uploaded files' details, as rows in groups. Each row has a group (`pk`) and an id within it
// (`sk`) that rows are sorted by:
//   chat#<lead>   one row per message, by time
//   inbox         one row per conversation: who wrote last, and who has read it
//   files#<lead>  one row per uploaded file
//   folders#<lead>  one row per folder they made for them
// On AWS they're in PORTAL_TABLE; on your computer, api/.data/portal.json.
//
// `expires` (seconds since 1970) makes a row vanish: ignored from then on, and later deleted by DynamoDB.

const table = () => process.env.PORTAL_TABLE
const localFile = () => process.env.PORTAL_FILE || fileURLToPath(new URL('../.data/portal.json', import.meta.url))
const live = (row) => Boolean(row) && (!row.expires || row.expires > Date.now() / 1000)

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
    if (err.code === 'ENOENT') return []
    throw err
  }
}
let queue = Promise.resolve() // local changes happen one at a time
function changeLocal(edit) {
  const job = queue.then(async () => {
    const next = edit(await readLocal())
    await mkdir(dirname(localFile()), { recursive: true })
    await writeFile(`${localFile()}.tmp`, JSON.stringify(next, null, 1))
    await replaceFile(`${localFile()}.tmp`, localFile())
  })
  queue = job.catch(() => {})
  return job
}
const is = (pk, sk) => (row) => row.pk === pk && row.sk === sk

export async function getRow(pk, sk) {
  let row
  if (table()) {
    const { client, GetCommand } = await db()
    row = (await client.send(new GetCommand({ TableName: table(), Key: { pk, sk }, ConsistentRead: true }))).Item
  } else row = (await readLocal()).find(is(pk, sk))
  return live(row) ? row : null
}

export async function putRow(row) {
  if (table()) {
    const { client, PutCommand } = await db()
    await client.send(new PutCommand({ TableName: table(), Item: row }))
  } else await changeLocal((rows) => [...rows.filter((r) => !is(row.pk, row.sk)(r)), row])
  return row
}

// Sets only these fields, so two changes at once don't undo each other. Makes the row if there isn't one.
export async function patchRow(pk, sk, fields) {
  if (table()) {
    const { client, UpdateCommand } = await db()
    const names = Object.keys(fields)
    await client.send(
      new UpdateCommand({
        TableName: table(),
        Key: { pk, sk },
        UpdateExpression: `SET ${names.map((_, i) => `#f${i} = :v${i}`).join(', ')}`,
        ExpressionAttributeNames: Object.fromEntries(names.map((n, i) => [`#f${i}`, n])),
        ExpressionAttributeValues: Object.fromEntries(names.map((n, i) => [`:v${i}`, fields[n]])),
      }),
    )
  } else await changeLocal((rows) => [...rows.filter((r) => !is(pk, sk)(r)), { ...rows.find(is(pk, sk)), pk, sk, ...fields }])
}

export async function removeRow(pk, sk) {
  if (table()) {
    const { client, DeleteCommand } = await db()
    await client.send(new DeleteCommand({ TableName: table(), Key: { pk, sk } }))
  } else await changeLocal((rows) => rows.filter((r) => !is(pk, sk)(r)))
}

// A group's rows in order. `from` and `before` narrow it by id; `last` keeps only that many from the end.
export async function listRows(pk, { from = ' ', before = '~', last = Infinity } = {}) {
  let rows = []
  if (table()) {
    const { client, QueryCommand } = await db()
    let ExclusiveStartKey
    do {
      const page = await client.send(
        new QueryCommand({
          TableName: table(),
          KeyConditionExpression: 'pk = :pk AND sk BETWEEN :from AND :before',
          ExpressionAttributeValues: { ':pk': pk, ':from': from, ':before': before },
          ConsistentRead: true,
          ScanIndexForward: false,
          ...(last < Infinity && { Limit: last + 1 }), // one more, as `before` itself is left out below
          ExclusiveStartKey,
        }),
      )
      rows.push(...page.Items)
      ExclusiveStartKey = page.LastEvaluatedKey
    } while (ExclusiveStartKey && rows.length <= last)
    rows.reverse()
  } else rows = (await readLocal()).filter((r) => r.pk === pk && r.sk >= from).sort((a, b) => (a.sk < b.sk ? -1 : 1))
  rows = rows.filter((r) => r.sk < before && live(r))
  return last < Infinity ? rows.slice(-last) : rows
}
