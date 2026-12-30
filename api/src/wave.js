import { LATE, OWNERSHIP, PROMISE, TERMS_DATE, today, limitsOf } from './billing.js'
import { UserError } from './errors.js'
import { INVOICE_ID, editLead, getLead, isDate } from './leads.js'
import { websiteName } from './names.js'
import { invoiceOrder, openOrder } from './orders.js'
import { getSettings, readDoc, writeDoc } from './settings.js'
import { emailInvoice } from './notify.js'

// Making and emailing invoices in Wave from the admin. Wave keeps the invoice itself; we keep its number and link on
// the website's record, as waveInvoices: { build: { id, number, url, amount, at, sentAt } }.
// The API: https://developer.waveapps.com. It refuses text written inside a query, so everything goes in `variables`.

const ENDPOINT = () => process.env.WAVE_API || 'https://gql.waveapps.com/graphql/public'
const ORDER_ID = /^TB-[A-Z2-9]{6}$/

// On your computer the token is WAVE_TOKEN in api/.env. On AWS, deploy.ps1 saves it encrypted in SSM Parameter Store.
let stored
async function token() {
  if (process.env.WAVE_TOKEN) return process.env.WAVE_TOKEN
  if (!process.env.WAVE_TOKEN_PARAM) return null
  if (!stored) {
    const { SSMClient, GetParameterCommand } = await import('@aws-sdk/client-ssm')
    try {
      stored = (await new SSMClient({}).send(new GetParameterCommand({ Name: process.env.WAVE_TOKEN_PARAM, WithDecryption: true }))).Parameter.Value
    } catch (err) {
      if (err.name === 'ParameterNotFound') return null
      throw err
    }
  }
  return stored
}

export const QUERIES = {
  businesses: `query { businesses(page: 1, pageSize: 50, isArchived: false) { edges { node { id name isPersonal } } } }`,
  customer: `query ($business: ID!, $id: ID!) { business(id: $business) { customer(id: $id) { id } } }`,
  customers: `query ($business: ID!, $email: String!) { business(id: $business) { customers(page: 1, pageSize: 5, email: $email, isArchived: false) { edges { node { id email } } } } }`,
  customerCreate: `mutation ($input: CustomerCreateInput!) { customerCreate(input: $input) { didSucceed inputErrors { message } customer { id } } }`,
  products: `query ($business: ID!) { business(id: $business) { products(page: 1, pageSize: 200, isSold: true, isArchived: false) { edges { node { id name } } } } }`,
  accounts: `query ($business: ID!) { business(id: $business) { accounts(page: 1, pageSize: 50, subtypes: [INCOME], isArchived: false) { edges { node { id name } } } } }`,
  productCreate: `mutation ($input: ProductCreateInput!) { productCreate(input: $input) { didSucceed inputErrors { message } product { id } } }`,
  invoices: `query ($business: ID!, $customer: ID!) { business(id: $business) { invoices(page: 1, pageSize: 100, customerId: $customer) { edges { node { id invoiceNumber viewUrl memo total { value } } } } } }`,
  invoicePdf: `query ($business: ID!, $id: ID!) { business(id: $business) { invoice(id: $id) { pdfUrl } } }`,
  invoiceCreate: `mutation ($input: InvoiceCreateInput!) { invoiceCreate(input: $input) { didSucceed inputErrors { message } invoice { id invoiceNumber viewUrl } } }`,
  invoicePatch: `mutation ($input: InvoicePatchInput!) { invoicePatch(input: $input) { didSucceed inputErrors { message } } }`,
  invoiceMarkSent: `mutation ($input: InvoiceMarkSentInput!) { invoiceMarkSent(input: $input) { didSucceed inputErrors { message } } }`,
}

async function wave(name, variables, signal) {
  const key = await token()
  if (!key) throw new UserError(409, 'Wave isn’t connected yet. See Settings.')
  let res, body
  try {
    res = await fetch(ENDPOINT(), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ query: QUERIES[name], variables }),
      signal,
    })
    body = await res.json()
  } catch {
    throw new UserError(502, 'Wave didn’t answer. Try again in a minute. You won’t get the same invoice twice.')
  }
  const problem = body.errors?.[0]
  if (res.status === 401 || problem?.extensions?.code === 'UNAUTHENTICATED') throw new UserError(502, 'Wave didn’t accept the token. Make a new one in Wave (see Settings).')
  if (!res.ok || problem) {
    console.error('Wave', name, res.status, problem?.extensions?.code, problem?.message)
    throw new UserError(502, `Wave couldn’t do that${problem?.message ? `: ${problem.message}` : '.'}`)
  }
  const result = body.data?.[name]
  if (result?.didSucceed === false) throw new UserError(502, `Wave said: ${result.inputErrors?.map((e) => e.message).filter(Boolean).join(' ') || 'something is missing.'}`)
  return body.data
}
const nodes = (connection) => (connection?.edges ?? []).map((e) => e.node)
// Lambda stops us after 15 seconds, so give up before that.
const limit = () => AbortSignal.timeout(13_000)

async function businesses(signal) {
  const list = nodes((await wave('businesses', {}, signal)).businesses).filter((b) => !b.isPersonal)
  const { businessId } = (await readDoc('wave')) ?? {}
  return { list, chosen: list.find((b) => b.id === businessId) ?? (list.length === 1 ? list[0] : null) }
}

// For the Settings page.
export async function waveStatus() {
  if (!(await token())) return { connected: false }
  try {
    const { list, chosen } = await businesses(limit())
    return { connected: true, businesses: list.map(({ id, name }) => ({ id, name })), businessId: chosen?.id ?? null }
  } catch (err) {
    if (!err.userMessage) throw err
    return { connected: false, error: err.userMessage }
  }
}

export async function chooseBusiness(body) {
  const { list } = await businesses(limit())
  if (!list.some((b) => b.id === body?.businessId)) throw new UserError(400, 'Choose one of your Wave businesses.')
  await writeDoc('wave', { businessId: body.businessId })
  return waveStatus()
}

async function ourBusiness(signal) {
  const { chosen } = await businesses(signal)
  if (!chosen) throw new UserError(409, 'Choose which Wave business to use in Settings first.')
  return chosen
}

async function customerFor(client, business, signal) {
  if (client.waveCustomerId) {
    const found = await wave('customer', { business, id: client.waveCustomerId }, signal).catch((err) => (err.userMessage?.startsWith('Wave couldn’t') ? null : Promise.reject(err)))
    if (found?.business?.customer) return client.waveCustomerId // still in Wave
  }
  const known = client.email && nodes((await wave('customers', { business, email: client.email }, signal)).business?.customers).find((c) => c.email?.toLowerCase() === client.email)
  let id = known?.id
  if (!id) {
    const [firstName, ...rest] = client.name.split(' ')
    const input = { businessId: business, name: client.name, firstName, ...(rest.length && { lastName: rest.join(' ') }), ...(client.email && { email: client.email }), ...(client.phone && { phone: client.phone }) }
    id = (await wave('customerCreate', { input }, signal)).customerCreate.customer.id
  }
  await editLead(client.id, () => ({ waveCustomerId: id }))
  return id
}

// Every line of a Wave invoice belongs to one of your Wave "products". Ours is made the first time.
const PRODUCT = 'Tabli website'
async function productFor(business, signal) {
  const found = nodes((await wave('products', { business }, signal)).business?.products).find((p) => p.name === PRODUCT)
  if (found) return found.id
  const accounts = nodes((await wave('accounts', { business }, signal)).business?.accounts)
  const income = accounts.find((a) => /^sales$/i.test(a.name)) ?? accounts[0]
  if (!income) throw new UserError(409, 'Wave has no income account to put invoices under. Add one in Wave (Accounting, Chart of Accounts).')
  const input = { businessId: business, name: PRODUCT, unitPrice: '0', incomeAccountId: income.id }
  return (await wave('productCreate', { input }, signal)).productCreate.product.id
}

// The key terms, in short. Keep these saying the same as web/src/legal.js. Clients on the original terms (see
// billing.js) own their website, so theirs leaves out the ownership and hosting terms of the current ones.
const keyTerms = (managed, limits) => [
  'Payments are non-refundable once work has started.',
  `If a payment is ${LATE.pause} days late, we may pause your website. At ${LATE.cancel} days late, we may cancel your subscription.`,
  'You can cancel anytime. That stops future billing, but anything already due is still owed.',
  ...(managed ? [...(limits ? [limits] : []), PROMISE, OWNERSHIP] : ['The ownership and monthly billing terms you agreed to when you became a client still apply.']),
]
const termsFor = (managed, site, limits) => [
  'TERMS',
  `By paying this invoice, you agree to our Terms of Service (${TERMS_DATE}): ${site}/terms`,
  `Privacy Policy: ${site}/privacy`,
  ...keyTerms(managed, limits).map((t) => `- ${t}`),
].join('\n')

// What customers write in Zelle, so you can tell whose payment it is.
const zelleMemo = (number) => `Invoice ${number}`

async function memoFor(reference, managed, planName, number) {
  const settings = await getSettings()
  const payment = settings?.payment
  const limits = limitsOf(settings?.plans.find((p) => p.name === planName) ?? { name: planName })
  // Never a link to localhost: invoices made from your computer are real too.
  const site = process.env.SITE_URL?.startsWith('https://') ? process.env.SITE_URL : 'https://tabli.website'
  return [
    number && `>>> WRITE THIS IN YOUR ZELLE MEMO: ${zelleMemo(number)} <<<`,
    payment?.zelle && `Pay by Zelle to ${payment.zelle}${payment.zelleName ? ` (${payment.zelleName})` : ''}.`,
    'We match payments by the invoice number, so please don’t leave it out.',
    `How to pay: ${site}/pay`,
    '',
    termsFor(managed, site, limits),
    '',
    reference,
  ].filter((line) => typeof line === 'string').join('\n')
}

// What an invoice is for. An order's figures come from the order; the others are worked out by the admin page, which
// lists the invoices (see invoicesFor in web/src/admin/shared.js).
function wanted(site, id, body) {
  if (ORDER_ID.test(id)) {
    const order = openOrder(site)
    if (order?.id !== id) throw new UserError(409, 'That order isn’t waiting for an invoice.')
    return { label: order.type === 'upgrade' ? `Upgrade from ${order.fromPlan} to ${order.plan}` : `${order.plan} website setup`, amount: order.oneTime, due: null }
  }
  if (!INVOICE_ID.test(id)) throw new UserError(404, 'Invoice not found.')
  if (['paid', 'void'].includes(site.payments?.[id]?.status)) throw new UserError(409, 'That invoice is already paid or void.')
  const label = typeof body?.label === 'string' ? body.label.trim() : ''
  if (!label || label.length > 200 || !isDate(body.due) || !Number.isInteger(body.amount) || body.amount > 100000) throw new UserError(400, 'That invoice isn’t complete.')
  return { label, amount: body.amount, due: body.due }
}

const BUSY = 60_000 // someone (perhaps a double click) is already making it
const put = (id, value) => (lead) => {
  const rest = { ...lead.waveInvoices }
  delete rest[id]
  return { waveInvoices: value ? { ...rest, [id]: value } : rest }
}

export async function makeInvoice(siteId, id, body) {
  const site = await getLead(siteId)
  if (!site) throw new UserError(404, 'Client not found.')
  const client = site.clientId ? await getLead(site.clientId) : site
  if (!client) throw new UserError(404, 'Client not found.')
  const { label, amount, due } = wanted(site, id, body)
  if (amount <= 0) throw new UserError(400, 'There’s nothing to invoice: the amount is $0.')
  if (!client.name) throw new UserError(400, 'Add their full name first.')

  await editLead(siteId, (lead) => {
    const now = lead.waveInvoices?.[id]
    if (now?.id) throw new UserError(409, 'That invoice is already in Wave.')
    if (now?.making && Date.now() - Date.parse(now.making) < BUSY) throw new UserError(409, 'That invoice is being made. Refresh in a minute.')
    return put(id, { making: new Date().toISOString() })(lead)
  })
  try {
    const signal = limit()
    const business = (await ourBusiness(signal)).id
    const customerId = await customerFor(client, business, signal)
    // The reference is on the invoice. If Wave made one but its answer never reached us, it's found here instead of
    // being made again.
    const reference = `Reference: ${siteId.slice(0, 8)}/${id}`
    const managed = site.managed || ORDER_ID.test(id)
    const planName = ORDER_ID.test(id) ? openOrder(site)?.plan : site.plan
    const memo = await memoFor(reference, managed, planName)
    let invoice = nodes((await wave('invoices', { business, customer: customerId }, signal)).business?.invoices).find((i) => i.memo?.includes(reference))
    if (!invoice) {
      const productId = await productFor(business, signal)
      const input = {
        businessId: business,
        customerId,
        status: 'SAVED', // not a draft, so its link works for the customer
        invoiceDate: due && due < today() ? due : today(),
        dueDate: due ?? today(),
        memo,
        items: [{ productId, description: `${websiteName(site)}: ${label}`, quantity: '1', unitPrice: String(amount) }],
      }
      invoice = (await wave('invoiceCreate', { input }, signal)).invoiceCreate.invoice
    }
    // Wave numbers an invoice as it makes it, so only now can the number go in big letters at the top and in the notes.
    // The invoice is fine without this, as Wave also prints the number itself.
    const title = { id: invoice.id, title: zelleMemo(invoice.invoiceNumber), subhead: `Zelle memo: ${zelleMemo(invoice.invoiceNumber)}` }
    await wave('invoicePatch', { input: { ...title, memo: await memoFor(reference, managed, planName, invoice.invoiceNumber) } }, signal).catch((err) =>
      console.error('Could not put the number at the top of Wave invoice', invoice.invoiceNumber, err.message),
    )
    const made = {
      id: invoice.id,
      number: invoice.invoiceNumber,
      url: invoice.viewUrl?.startsWith('https://') ? invoice.viewUrl : null,
      label,
      ...(due && { due }),
      amount: invoice.total ? Math.round(Number(invoice.total.value.replace(/,/g, ''))) : amount,
      at: new Date().toISOString(),
    }
    await editLead(siteId, put(id, made))
    return made
  } catch (err) {
    await editLead(siteId, put(id, null))
    throw err
  }
}

export async function sendInvoice(siteId, id) {
  const site = await getLead(siteId)
  const made = site?.waveInvoices?.[id]
  if (!made?.id) throw new UserError(404, 'Make the invoice in Wave first.')
  const client = site.clientId ? await getLead(site.clientId) : site
  if (!client?.email) throw new UserError(400, 'They have no email address yet. Add it on Overview, or copy the link instead.')
  if (!made.url) throw new UserError(409, 'Wave didn’t give this invoice a link. Send it from Wave instead.')
  const order = site.orders?.find((o) => o.id === id)
  const managed = Boolean(site.managed || order)
  const settings = await getSettings()
  const planName = order?.plan ?? site.plan
  const limits = managed ? limitsOf(settings?.plans.find((p) => p.name === planName) ?? { name: planName }) : ''
  await emailInvoice({ client, about: websiteName(site), invoice: made, payment: settings?.payment, terms: keyTerms(managed, limits) })
  // It's with the customer now, so Wave not hearing about it is no reason to say it failed.
  await wave('invoiceMarkSent', { input: { invoiceId: made.id, sendMethod: 'SHARED_LINK' } }, limit()).catch((err) =>
    console.error('Could not mark Wave invoice', made.number, 'as sent', err.message),
  )
  await editLead(siteId, (lead) => ({
    ...put(id, { ...lead.waveInvoices?.[id], sentAt: new Date().toISOString() })(lead),
    // An order's next step is waiting for the payment.
    ...(openOrder(lead)?.id === id && invoiceOrder(lead, id, { invoiceNumber: made.number })),
  }))
}

// What a client sees of a website's Wave invoices: only the number and link of each. An order's shows once you've sent it.
export function shownInvoices(site) {
  const early = (key) => site.orders?.some((o) => o.id === key && o.status === 'awaiting_invoice')
  return Object.fromEntries(Object.entries(site.waveInvoices ?? {}).filter(([key, i]) => i.id && !early(key)).map(([key, { number, url }]) => [key, { key, number, url }]))
}

// The invoice's PDF from Wave, for the client's portal. `id` is one of `shownInvoices`.
const MAX_PDF = 4 * 1024 * 1024 // Lambda can't send much more
export async function invoicePdf(site, id) {
  if (!Object.hasOwn(shownInvoices(site), id)) throw new UserError(404, 'That invoice has no PDF. Message us and we’ll send you a copy.')
  const made = site.waveInvoices[id]
  try {
    const signal = limit()
    const business = (await ourBusiness(signal)).id
    const { pdfUrl } = (await wave('invoicePdf', { business, id: made.id }, signal)).business.invoice
    const res = await fetch(pdfUrl, { signal }) // the address works by itself, so the token isn't sent along
    const pdf = Buffer.from(await res.arrayBuffer())
    if (!res.ok || !pdf.subarray(0, 5).equals(Buffer.from('%PDF-')) || pdf.length > MAX_PDF) throw new Error(`Not a PDF we can send: ${res.status}, ${pdf.length} bytes`)
    return { pdf, number: made.number }
  } catch (err) {
    console.error('Could not get the PDF of Wave invoice', made.number, err.message) // our setup isn't the client's concern
    throw new UserError(502, 'We couldn’t get that invoice just now. Try again in a minute, or message us for a copy.')
  }
}

// Only forgets it here, e.g. after deleting it in Wave.
export async function forgetInvoice(siteId, id) {
  if (!(await editLead(siteId, put(id, null)))) throw new UserError(404, 'Client not found.')
}
