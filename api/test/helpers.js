import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Starts the API with empty, temporary storage. Call before anything imports ../src.
export async function startApi() {
  const dir = await mkdtemp(join(tmpdir(), 'tabli-'))
  for (const [key, file] of Object.entries({
    LEADS_FILE: 'leads.jsonl', TICKETS_FILE: 'tickets.jsonl', SETTINGS_FILE: 'settings.json', SECTIONS_FILE: 'sections.json', WAVE_FILE: 'wave.json',
    ACCOUNTS_FILE: 'accounts.json', PORTAL_FILE: 'portal.json', FILES_DIR: 'uploads', SESSION_SECRET_FILE: 'secret',
  })) process.env[key] = join(dir, file)
  for (const key of ['LEADS_TABLE', 'TICKETS_TABLE', 'SETTINGS_TABLE', 'ACCOUNTS_TABLE', 'PORTAL_TABLE', 'FILES_BUCKET']) delete process.env[key]
  delete process.env.WAVE_TOKEN
  process.env.ADMIN_PASSWORD = 'correct horse battery staple'
  const { app } = await import('../src/app.js')
  const { outbox } = await import('../src/notify.js')
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s))
  })
  const base = `http://127.0.0.1:${server.address().port}`

  const admin = async (method, path, body) => {
    const res = await fetch(`${base}/api/admin${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-admin-key': process.env.ADMIN_PASSWORD },
      body: body && JSON.stringify(body),
    })
    return { status: res.status, body: await res.json() }
  }
  const code = (email) => outbox.findLast((m) => m.to === email && /^\d{6} /.test(m.subject)).subject.slice(0, 6)

  return { base, outbox, admin, code, stop: async () => (server.close(), rm(dir, { recursive: true, force: true })) }
}

// A pretend web browser: it keeps cookies, and sends each one only to the paths it's for.
export function browser(base) {
  const jar = new Map()
  const call = async (method, path, body, headers = { 'x-tabli': '1' }) => {
    const cookie = [...jar].filter(([, c]) => path.startsWith(c.path)).map(([name, c]) => `${name}=${c.value}`).join('; ')
    const res = await fetch(`${base}${path}`, {
      method,
      redirect: 'manual',
      headers: { 'content-type': 'application/json', cookie, ...headers },
      body: body && JSON.stringify(body),
    })
    for (const line of res.headers.getSetCookie()) {
      const [, name, value, rest] = line.match(/^([^=]+)=([^;]*);?(.*)$/)
      if (value) jar.set(name, { value, path: rest.match(/Path=([^;]+)/)[1], raw: line })
      else jar.delete(name)
    }
    return { status: res.status, location: res.headers.get('location'), body: await res.json().catch(() => null) }
  }
  return { jar, call }
}

export async function signUp(api, email, password = 'a fine password', names = { firstName: 'Ana', lastName: 'Diaz', business: 'Taco Spot' }) {
  const b = browser(api.base)
  await b.call('POST', '/api/auth/signup', { email, password, ...names })
  const res = await b.call('POST', '/api/auth/verify', { email, password, code: api.code(email) })
  if (res.status !== 200) throw new Error(JSON.stringify(res))
  return b
}

export const PLANS = [
  { name: 'Basic', for: '', build: { now: 300 }, monthly: { now: 30 }, updatesPerMonth: 1, features: ['Up to 5 pages'] },
  { name: 'Standard', for: '', build: { now: 500 }, monthly: { now: 40 }, updatesPerMonth: 2, features: ['Up to 8 pages'] },
  { name: 'Pro', for: '', build: { now: 650 }, monthly: { now: 50 }, updatesPerMonth: 2, features: ['Unlimited pages'] },
]
