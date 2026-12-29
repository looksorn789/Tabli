import { randomUUID } from 'node:crypto'
import { UserError } from './errors.js'
import { removeIdentity } from './auth/identity.js'
import { editLead, getLead, listLeads, saveLead } from './leads.js'
import * as store from './store.js'

// A customer's account, and its link to their record on the admin Clients page (a "lead" in the code).
// { id, email, emailVerified, firstName, lastName, leadId, identities: [{ subject, username?, email }], version, createdAt }
// Raising `version` signs the account out everywhere.

export const getAccount = (id) => store.get(`account#${id}`)

// The account for someone who has just proved who they are; made the first time they sign in.
export async function accountFor(person) {
  const { subject, username, email, emailVerified } = person
  if (!email) throw new UserError(400, 'We need an email address for your account. Sign up with your email instead.')

  const known = await store.get(`identity#${subject}`)
  if (known) {
    const account = await getAccount(known.accountId)
    if (account) {
      await noteSignIn(account, person)
      return account
    }
  }

  // The same person signing in another way, such as Google after a password. Only a proven address counts:
  // otherwise anyone could type someone else's address into Facebook and get into their account.
  const owner = await store.get(`email#${email}`)
  if (owner) {
    if (!emailVerified) {
      throw new UserError(409, 'There’s already an account with that email address. Log in with your password or Google.')
    }
    const account = await store.change(`account#${owner.accountId}`, (a) =>
      a ? { ...a, identities: [...a.identities.filter((i) => i.subject !== subject), { subject, username, email }] } : undefined,
    )
    if (account) {
      await store.change(`identity#${subject}`, () => ({ accountId: owner.accountId }))
      await noteSignIn(account, person)
      return account
    }
  }

  const accountId = randomUUID()
  if (emailVerified) {
    const claimed = await store.change(`email#${email}`, (e) => (e && e.accountId !== owner?.accountId ? undefined : { accountId }))
    if (claimed.accountId !== accountId) return accountFor(person) // two sign-ins at the same moment; the other one won
  }
  const account = {
    id: accountId,
    email,
    emailVerified,
    firstName: person.firstName,
    lastName: person.lastName,
    identities: [{ subject, username, email }],
    version: 1,
    createdAt: new Date().toISOString(),
  }
  account.leadId = await clientRecord(account, person)
  // `id` is the record's key in the store, so the plain id is kept separately.
  await store.change(`account#${accountId}`, () => ({ ...account, accountId }))
  await store.change(`identity#${subject}`, () => ({ accountId }))
  return getAccount(accountId)
}

// How the owner of this address signs in, such as ['Google']. Undefined if it has no account.
export async function signInWithOf(email) {
  const owner = await store.get(`email#${email}`)
  const account = owner && (await getAccount(owner.accountId))
  return account ? ((await getLead(account.leadId))?.signInWith ?? ['Email']) : undefined
}

// The ways they sign in, shown on the admin page; the first is how they signed up.
const methodOf = (person) => person.method ?? 'Email'
async function noteSignIn(account, person) {
  const method = methodOf(person)
  if ((await getLead(account.leadId))?.signInWith?.includes(method)) return
  await editLead(account.leadId, (lead) => !lead.signInWith?.includes(method) && { signInWith: [...(lead.signInWith ?? []), method] })
}

// Joins the account to the enquiry or client that already has its email address, or adds a new one.
async function clientRecord(account, person) {
  const signInWith = [methodOf(person)]
  if (account.emailVerified) {
    const rank = (l) => (l.status === 'won' ? 0 : l.status === 'cancelled' ? 1 : 2)
    const matches = (await listLeads()).filter((l) => !l.accountId && l.email === account.email).sort((a, b) => rank(a) - rank(b))
    for (const match of matches) {
      const linked = await editLead(match.id, (lead) =>
        !lead.accountId && {
          accountId: account.id,
          accountAt: account.createdAt,
          signInWith,
          ...(!['won', 'cancelled'].includes(lead.status) && { status: 'signup' }),
        },
      )
      if (linked) return match.id
    }
  }
  const name = `${account.firstName} ${account.lastName}`.trim() || account.email
  const lead = await saveLead({
    status: 'signup',
    accountId: account.id,
    accountAt: account.createdAt,
    signInWith,
    name,
    business: person.business || '',
    // Google only tells us their name, so the portal asks them to check it and add their business.
    ...(person.method && { needsDetails: true }),
    phone: '',
    email: account.email,
    website: '',
    plan: '',
    message: 'Created an account on the website.',
  })
  return lead.id
}

// After a password change: every browser has to log in again.
export async function signOutEverywhere(email) {
  const owner = await store.get(`email#${email}`)
  if (owner) await store.change(`account#${owner.accountId}`, (a) => (a ? { ...a, version: a.version + 1 } : undefined))
}

// Deleting a client on the admin page also deletes their login.
export async function deleteAccount(accountId) {
  const account = await getAccount(accountId)
  if (!account) return
  for (const identity of account.identities) {
    await removeIdentity(identity)
    await store.remove(`identity#${identity.subject}`)
  }
  await store.change(`email#${account.email}`, (e) => (e?.accountId === accountId ? null : undefined))
  await store.remove(`account#${accountId}`)
}

// The step after a first Google sign-up.
export async function saveDetails(account, { firstName, lastName, business }) {
  await store.change(`account#${account.accountId}`, (a) => (a ? { ...a, firstName, lastName } : undefined))
  await editLead(account.leadId, (lead) => ({ name: `${firstName} ${lastName}`, business: business || lead.business || '', needsDetails: null }))
  return getAccount(account.accountId)
}

export const clientOf = (account) => getLead(account.leadId)
