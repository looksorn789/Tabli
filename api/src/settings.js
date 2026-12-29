import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tidyPhone } from './phone.js'

// Business settings you edit on the admin Settings page: plans and prices, the pricing notes and Zelle details.
// The website reads them from GET /api/settings. Until they're first saved, it uses the defaults in web/src/config.js.
// On AWS they're one item in SETTINGS_TABLE; on your computer, api/.data/settings.json.

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const isDollars = (v) => Number.isInteger(v) && v >= 0 && v <= 100000

function parsePlan(p, i) {
  const at = `Plan ${i + 1}`
  const name = text(p?.name)
  if (!name || name.length > 40) return { error: `${at}: the name must be 1 to 40 characters.` }
  const tagline = text(p?.for)
  if (tagline.length > 150) return { error: `${name}: the description is too long (150 characters).` }
  const price = {}
  for (const key of ['build', 'monthly']) {
    const { now, was } = p?.[key] ?? {}
    if (!isDollars(now)) return { error: `${name}: the ${key} price must be whole dollars.` }
    if (was !== undefined && was !== null && !isDollars(was)) {
      return { error: `${name}: the regular ${key} price must be whole dollars, or left empty.` }
    }
    price[key] = was === undefined || was === null ? { now } : { was, now }
  }
  if (!Array.isArray(p?.features) || p.features.length > 12) return { error: `${name}: up to 12 features.` }
  const features = p.features.map(text).filter(Boolean)
  if (features.some((f) => f.length > 80)) return { error: `${name}: each feature can be up to 80 characters.` }
  const featured = text(p?.featured)
  if (featured.length > 30) return { error: `${name}: the badge is too long (30 characters).` }
  const notIncluded = text(p?.notIncluded)
  if (notIncluded.length > 200) return { error: `${name}: what it doesn’t include can be up to 200 characters.` }
  if (!Number.isInteger(p?.updatesPerMonth) || p.updatesPerMonth < 0 || p.updatesPerMonth > 100) {
    return { error: `${name}: content updates per month must be a whole number.` }
  }
  return {
    plan: { name, for: tagline, ...price, updatesPerMonth: p.updatesPerMonth, ...(featured && { featured }), features, ...(typeof p.notIncluded === 'string' && { notIncluded }) },
  }
}

export function parseSettings(body) {
  if (!Array.isArray(body?.plans) || body.plans.length < 1 || body.plans.length > 6) {
    return { error: 'Have between 1 and 6 plans.' }
  }
  const plans = []
  for (const [i, p] of body.plans.entries()) {
    const { plan, error } = parsePlan(p, i)
    if (error) return { error }
    plans.push(plan)
  }
  if (new Set(plans.map((p) => p.name.toLowerCase())).size !== plans.length) return { error: 'Each plan needs a different name.' }

  const pricingPromo = text(body.pricingPromo)
  const pricingNote = text(body.pricingNote)
  if (pricingPromo.length > 150 || pricingNote.length > 150) return { error: 'The pricing notes can be up to 150 characters.' }

  const zelle = tidyPhone(body.payment?.zelle) // only ever a phone number: you don't take Zelle by email
  const zelleName = text(body.payment?.zelleName)
  if (!zelle) return { error: 'Add the phone number you use for Zelle.' }
  if (zelleName.length > 100) return { error: 'The Zelle name is too long.' }

  return { settings: { plans, pricingPromo, pricingNote, payment: { zelle, zelleName: zelleName || null } } }
}

// 'site' is the website's settings; 'sections' is your sections on the Leads page (see sections.js); 'wave' is which
// of your Wave businesses to use (see wave.js).
const localFile = (id) =>
  id === 'site'
    ? process.env.SETTINGS_FILE || fileURLToPath(new URL('../.data/settings.json', import.meta.url))
    : id === 'wave' ? process.env.WAVE_FILE || fileURLToPath(new URL('../.data/wave.json', import.meta.url))
    : process.env.SECTIONS_FILE || fileURLToPath(new URL('../.data/sections.json', import.meta.url))

let dynamo
async function db() {
  const lib = await import('@aws-sdk/lib-dynamodb')
  if (!dynamo) {
    const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
    dynamo = lib.DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } })
  }
  return { client: dynamo, ...lib }
}

// Returns what was saved, or null if nothing ever was.
export async function readDoc(id) {
  if (process.env.SETTINGS_TABLE) {
    const { client, GetCommand } = await db()
    const { Item } = await client.send(new GetCommand({ TableName: process.env.SETTINGS_TABLE, Key: { id } }))
    return Item?.settings ?? null
  }
  try {
    return JSON.parse(await readFile(localFile(id), 'utf8'))
  } catch (err) {
    if (err.code === 'ENOENT') return null
    throw err
  }
}

export async function writeDoc(id, settings) {
  if (process.env.SETTINGS_TABLE) {
    const { client, PutCommand } = await db()
    await client.send(
      new PutCommand({ TableName: process.env.SETTINGS_TABLE, Item: { id, settings, updatedAt: new Date().toISOString() } }),
    )
    return
  }
  await mkdir(dirname(localFile(id)), { recursive: true })
  await writeFile(localFile(id), JSON.stringify(settings, null, 2))
}

export const getSettings = () => readDoc('site')
export const saveSettings = (settings) => writeDoc('site', settings)
