import { ADD_ONS, limitsOf } from './billing.js'
import { amount, buttons, dollars, email, list, notice, quote, rows, words } from './email.js'
import { UserError } from './errors.js'
import { fileSize } from './limits.js'

let ses

// Under npm test, emails land here instead.
export const outbox = []

// Sends an email. On your computer it's also printed in the terminal, and only sent if api/.env has FROM_EMAIL.
// `mustSend` makes a failure an error, here too.
export async function sendEmail({ to, subject, text, html, replyTo, mustSend }) {
  const from = process.env.FROM_EMAIL
  if (process.env.NODE_TEST_CONTEXT) return void outbox.push({ to, subject, text, html, replyTo })
  const onAws = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  if (!onAws || !from || !to) console.log(`\n[email${to ? ` to ${to}` : ''}] ${subject}\n${text}\n`)
  if (!from || !to) {
    if (mustSend) throw new UserError(409, 'Emails aren’t set up on this computer (FROM_EMAIL in api/.env). Copy the link instead.')
    return
  }

  const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2')
  ses ??= new SESv2Client({})
  const sending = ses.send(
    new SendEmailCommand({
      FromEmailAddress: from.includes('<') ? from : `Tabli <${from}>`,
      Destination: { ToAddresses: [to] },
      ...(replyTo && { ReplyToAddresses: [replyTo] }), // so "Reply" in your inbox answers the customer
      Content: {
        Simple: {
          Subject: { Data: subject.replace(/\s+/g, ' ') },
          Body: { Text: { Data: text }, ...(html && { Html: { Data: html } }) },
        },
      },
    }),
  )
  if (mustSend) {
    return void (await sending.catch((err) => {
      console.error('Email failed', err)
      throw new UserError(502, 'The email couldn’t be sent. Try again, or copy the link instead.')
    }))
  }
  if (onAws) return void (await sending)
  await sending.then(
    () => console.log(`[email sent to ${to}]`),
    (err) => console.error(`[email NOT sent to ${to}, use the copy above] ${err.message}`),
  )
}

const day = (iso) => new Date(iso).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: process.env.NOTIFY_TIMEZONE || 'America/Los_Angeles' })
const site = () => process.env.SITE_URL || 'http://localhost:5173'
const time = (iso) => {
  const at = new Date(iso)
  const zone = process.env.NOTIFY_TIMEZONE || 'America/Los_Angeles'
  return `${at.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'long', timeZone: zone })} (${at.toISOString()})`
}

// An email to you made of titled sections, each either rows of [label, value] or a block of text.
async function emailOwner({ subject, eyebrow, heading, sections, link, replyTo }) {
  await sendEmail({
    to: process.env.NOTIFY_EMAIL,
    replyTo,
    subject,
    ...email({
      eyebrow,
      title: heading,
      parts: [
        buttons([['Open in admin', link], ...(replyTo ? [['Reply by email', `mailto:${replyTo}`]] : [])]),
        ...sections.map((s) => (s.rows ? rows(s.title, s.rows) : quote(s.title, s.text))),
      ],
      footer: 'Sent by your Tabli website. Reply to this email to answer the customer.',
    }),
  })
}

// The thing is already saved when we email about it, so a failed email must not show the customer an error.
export async function tryTo(what, promise) {
  try {
    await promise
  } catch (err) {
    console.error(`${what} email failed`, err)
  }
}

// Emails you each new "Get started" request. `plan` is the plan they asked about, as it's priced now, and `earlier` are
// this person's enquiries and accounts from before.
export async function notifyNewLead(lead, { plan, earlier = [] } = {}) {
  const [, ready, rest] = lead.message.match(/^(READY TO START[^\n]*)\n*([^]*)$/) ?? [null, null, lead.message]
  const first = lead.name.split(' ')[0]
  const phone = lead.phone.replace(/[^\d+]/g, '')
  const web = lead.website && (/^https?:\/\//i.test(lead.website) ? lead.website : `https://${lead.website}`)
  const limits = plan && limitsOf(plan)
  const re = encodeURIComponent('Your website enquiry with Tabli')
  await sendEmail({
    to: process.env.NOTIFY_EMAIL,
    replyTo: lead.email,
    subject: `${ready ? 'Ready to start' : 'New enquiry'}: ${who(lead)} (${lead.plan || 'plan not chosen'})`,
    ...email({
      eyebrow: ready ? 'New enquiry · ready to start' : 'New website enquiry',
      title: who(lead),
      intro: `${lead.name} ${ready ? `is ready to start${lead.plan ? ` with the ${lead.plan} plan` : ''}.` : lead.plan ? `is asking about the ${lead.plan} plan.` : 'is asking about a website.'}`,
      preview: rest || ready,
      parts: [
        buttons([
          [`Call ${first}`, `tel:${phone}`],
          ['Reply by email', `mailto:${lead.email}?subject=${re}`],
          ['Open in admin', `${site()}/admin#leads/all/${lead.id}`],
        ]),
        ready && notice('They’re ready to start', 'Call them first, agree the details and a launch date, then send the build fee invoice.'),
        quote('What they need', rest || 'They didn’t add a message.'),
        rows('Contact', [
          ['Name', lead.name],
          ['Business', lead.business || 'Not given'],
          ['Phone', lead.phone, `tel:${phone}`],
          ['Email', lead.email, `mailto:${lead.email}`],
          ['Current website', lead.website || 'None', web || undefined],
        ]),
        rows('What it’s worth', plan
          ? [
              ['Plan', plan.name],
              ['Build fee', `${dollars(plan.build.now)} one time`],
              ['Monthly fee', `${dollars(plan.monthly.now)} a month`],
              ['First year', `${dollars(plan.build.now + plan.monthly.now * 12)} with 12 monthly payments`],
              ...(limits ? [['Tell them', limits]] : []),
            ]
          : [['Plan', lead.plan || 'Not sure yet. Help them choose on the call.']]),
        rows('About this enquiry', [
          ['Received', time(lead.createdAt).split(' (')[0]],
          ['Answer by', 'Within one business day, as the website promises'],
          ['Contacted you before', earlier.length ? `Yes, ${earlier.length === 1 ? 'once' : `${earlier.length} times`}. Last on ${day(earlier.map((l) => l.createdAt).sort().at(-1))}` : 'No, this is the first time'],
          ['Enquiry number', lead.id.slice(0, 8).toUpperCase()],
        ]),
      ],
      footer: `Sent from the Get Started form on your website. Reply to this email to answer ${first}.`,
    }),
  })
}

// The invoice email a customer gets. The invoice itself is in Wave; the button opens it. Unlike the emails to you, a
// problem here is an error, as you're waiting to know whether it went out.
export async function emailInvoice({ client, about, invoice, payment, terms }) {
  // Never a link to localhost: invoices sent from your computer are real too.
  const home = process.env.SITE_URL?.startsWith('https://') ? process.env.SITE_URL : 'https://tabli.website'
  const memo = `Invoice ${invoice.number}`
  const due = invoice.due ? new Date(`${invoice.due}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }) : null
  await sendEmail({
    mustSend: true,
    to: client.email,
    replyTo: process.env.NOTIFY_EMAIL,
    subject: `Invoice ${invoice.number} from Tabli: ${dollars(invoice.amount)}${due ? `, due ${due}` : ''}`,
    ...email({
      eyebrow: 'Invoice',
      title: `Invoice ${invoice.number}`,
      intro: `Hi ${client.name.split(' ')[0]}, here is your invoice for ${about}. Thank you for your business.`,
      preview: `${dollars(invoice.amount)} for ${about}. ${due ? `Due ${due}.` : ''}`,
      parts: [
        amount('Amount due', dollars(invoice.amount), due ? `Due ${due}` : 'Due when you receive this'),
        buttons([['View invoice', invoice.url], ['How to pay', `${home}/pay`]]),
        rows('Pay with Zelle', [
          ...(payment?.zelle ? [['Send to', payment.zelle]] : []),
          ...(payment?.zelleName ? [['Name shown', payment.zelleName]] : []),
          ['Amount', dollars(invoice.amount)],
          ['Memo', memo],
        ]),
        notice(`Write “${memo}” in the Zelle memo`, 'It’s how we match the payment to you. Zelle payments can’t be cancelled, so please check the details before you send.'),
        rows('Invoice details', [
          ['Billed to', [client.name, client.business].filter(Boolean).join('\n')],
          ['Website', about],
          ...(invoice.label ? [['For', invoice.label]] : []),
          ['Invoice number', invoice.number],
          ['Invoice date', day(invoice.at)],
          ...(due ? [['Due date', due]] : []),
        ]),
        list('Good to know', terms),
        words('', `Terms of Service: ${home}/terms\nPrivacy Policy: ${home}/privacy`),
      ],
      footer: 'Questions about this invoice? Just reply to this email. Tabli, website design and development.',
    }),
  })
}

const STATUS = { signup: 'Signed up, no paid plan', won: 'Paying client', cancelled: 'Cancelled client' }
// Their page in the admin, opened at the website this is about.
const clientPage = (client) => `${site()}/admin#clients/all/${client.clientId ?? client.id}/${client.id}`
const who = (client) => client.business || client.name
const customerRows = (client) => [
  ['Name', client.name],
  ['Business', client.business || '-'],
  ['Email', client.email],
  ['Phone', client.phone || '-'],
  ['Customer status', STATUS[client.status] ?? client.status],
  ['Plan', client.status === 'signup' ? 'None yet' : client.plan || 'None yet'],
  ['Fees', client.monthlyFee == null ? '-' : `${dollars(client.buildFee ?? 0)} build, ${dollars(client.monthlyFee)}/month`],
  ['Client since', client.wonAt ? client.wonAt.slice(0, 10) : '-'],
  ['Account created', client.accountAt ? time(client.accountAt) : '-'],
  ['Signs in with', client.signInWith?.join(', ') || '-'],
  ['Their website', client.domain || client.website || '-'],
  ['Website status', client.siteStatus || 'Not set'],
  ['Project stage', client.progress?.at(-1)?.stage ?? 'Not started'],
]
const KIND = { update: 'Content update', fix: 'Fix', question: 'Question', content: 'Content for their new website' }
export const ticketNumber = (ticket) => ticket.id.slice(0, 8).toUpperCase()

// A customer opened a ticket, or replied to one. `tickets` are all of that customer's tickets.
export async function notifyTicket({ ticket, client, tickets, isReply }) {
  const kind = KIND[ticket.kind]
  const number = ticketNumber(ticket)
  const message = ticket.messages.at(-1)
  const earlier = ticket.messages.slice(0, -1)
  const others = tickets.filter((t) => t.id !== ticket.id)
  await emailOwner({
    subject: `[Ticket ${number}] ${isReply ? 'Reply' : kind}: ${ticket.subject} (${who(client)})`,
    eyebrow: `Support ticket ${number}`,
    heading: isReply ? `${client.name} replied to a support ticket` : `New support ticket from ${client.name}`,
    replyTo: client.email,
    link: `${site()}/admin#support/all/${ticket.id}`,
    sections: [
      {
        title: 'Ticket',
        rows: [
          ['Ticket number', number],
          ['Subject', ticket.subject],
          ['Type', kind],
          ['Status', ticket.status === 'open' ? 'Open, waiting on you' : ticket.status],
          [isReply ? 'Reply received' : 'Received', time(message.at)],
          ...(isReply ? [['Ticket opened', time(ticket.createdAt)]] : []),
          ['Messages', String(ticket.messages.length)],
        ],
      },
      { title: isReply ? 'Their reply' : 'Their message', text: message.text },
      ...(message.files?.length ? [{ title: 'Files (download them in admin)', text: message.files.map((f) => `${f.name}, ${fileSize(f.size)}`).join('\n') }] : []),
      { title: 'Customer', rows: customerRows(client) },
      {
        title: 'Support history',
        rows: [
          ['Other open tickets', String(others.filter((t) => t.status !== 'closed').length)],
          ['Closed tickets', String(others.filter((t) => t.status === 'closed').length)],
        ],
      },
      ...(earlier.length
        ? [{ title: 'Earlier messages', text: earlier.map((m) => `${m.from === 'team' ? 'Tabli' : client.name}, ${time(m.at)}\n${m.text}`).join('\n\n') }]
        : []),
    ],
  })
}

// A customer wrote in the chat while you weren't there.
export async function notifyChat({ message, client }) {
  await emailOwner({
    subject: `[Chat] ${who(client)}: ${message.text.slice(0, 60)}${message.text.length > 60 ? '…' : ''}`,
    eyebrow: 'Live chat',
    heading: `${client.name} is chatting with you`,
    replyTo: client.email,
    link: `${site()}/admin#chat/all/${client.id}`,
    sections: [
      { title: 'Their message', text: message.text },
      { title: 'Received', text: time(message.at) },
      { title: 'Customer', rows: customerRows(client) },
    ],
  })
}

// Tells the customer we have their order. The invoice comes later, when you email it from the admin.
export async function thankForOrder({ order, client }) {
  const upgrade = order.type === 'upgrade'
  await sendEmail({
    to: client.email,
    replyTo: process.env.NOTIFY_EMAIL,
    subject: `We got your order ${order.id}`,
    ...email({
      eyebrow: 'Order received',
      title: `Thanks, ${client.name.split(' ')[0]}`,
      intro: `We got your ${upgrade ? `request to upgrade to ${order.plan}` : `order for the ${order.plan} plan`}. We’ll email your invoice next, so there’s nothing to pay yet.`,
      parts: [
        buttons([['View your order', `${site()}/portal`]]),
        rows('Your order', [
          ['Order number', order.id],
          ['Plan', upgrade ? `${order.fromPlan} to ${order.plan}` : order.plan],
          ...(order.design ? [['Website type', order.design]] : []),
          ...(order.addOn ? [['With', ADD_ONS[order.addOn]]] : []),
          [upgrade ? 'Upgrade fee (one time)' : 'Setup fee (one time)', dollars(order.oneTime)],
          ['Monthly fee', `${dollars(order.monthly)} a month`],
          ...(order.limits ? [['Not included', order.limits]] : []),
        ]),
        list('What happens next', ['We email you an invoice with how to pay.', 'You pay it with Zelle.', upgrade ? 'Your upgrade starts.' : 'Your website goes into our build queue.']),
      ],
      footer: 'Questions, or didn’t place this order? Just reply to this email.',
    }),
  })
}

// A customer asked for an invoice, for their first plan or an upgrade.
export async function notifyOrder({ order, client }) {
  const upgrade = order.type === 'upgrade'
  await emailOwner({
    subject: `[Order ${order.id}] Invoice requested: ${upgrade ? `upgrade to ${order.plan}` : order.plan}, ${dollars(order.oneTime)} (${who(client)})`,
    eyebrow: `Invoice requested · order ${order.id}`,
    heading: upgrade ? `${client.name} wants to upgrade` : `${client.name} chose a plan`,
    replyTo: client.email,
    link: `${clientPage(client)}`,
    sections: [
      { title: 'What to do now', text: `Open it in the admin, make the ${dollars(order.oneTime)} Wave invoice there, then press Email to client. They don’t get an invoice until you do.` },
      {
        title: 'Order',
        rows: [
          ['Order number', order.id],
          ['Requested', time(order.createdAt)],
          ['Plan', upgrade ? `${order.fromPlan} to ${order.plan}` : order.plan],
          [upgrade ? 'Upgrade fee (one time)' : 'Setup fee (one time)', dollars(order.oneTime)],
          ['Monthly fee', `${dollars(order.monthly)}/month`],
          ...(order.design ? [['Website type', order.design]] : []),
          ...(order.addOn ? [['They chose', ADD_ONS[order.addOn]]] : []),
          ...(order.limits ? [['Not included', order.limits]] : []),
          ['Agreed to the terms', time(order.createdAt)],
          ...(order.agreement ? [['Also agreed to', order.agreement]] : []),
        ],
      },
      ...(order.notes ? [{ title: 'Their notes', text: order.notes }] : []),
      { title: 'Customer', rows: customerRows(client) },
    ],
  })
}

// A customer cancelled. `order` is an upgrade they hadn't paid for, now cancelled too.
export async function notifyCancellation({ client, order }) {
  const { at, reason, endsOn } = client.cancelRequest
  const todo = [
    `Take their website offline after ${endsOn}. The admin calendar has a reminder.`,
    'Stop any repeating invoice for them in Wave.',
    ...(order?.invoiceNumber ? [`Cancel ${order.invoiceNumber} in Wave: it was for an upgrade they won't be taking.`] : []),
  ]
  await emailOwner({
    subject: `Subscription cancelled: ${who(client)} (${client.plan}), ends ${endsOn}`,
    eyebrow: 'Subscription cancelled',
    heading: `${client.name} cancelled their subscription`,
    replyTo: client.email,
    link: `${clientPage(client)}`,
    sections: [
      { title: 'What to do', text: todo.join('\n') },
      { title: 'Cancellation', rows: [['Received', time(at)], ['Last day of service', endsOn], ['They can undo it until', endsOn]] },
      { title: 'Their reason', text: reason || 'They didn’t give one.' },
      { title: 'Customer', rows: customerRows(client) },
    ],
  })
}

export async function notifyKept({ client }) {
  await emailOwner({
    subject: `Subscription kept: ${who(client)} (${client.plan})`,
    eyebrow: 'Subscription kept',
    heading: `${client.name} changed their mind and is staying`,
    replyTo: client.email,
    link: `${clientPage(client)}`,
    sections: [
      { title: 'What to do', text: 'Keep their website online. If you stopped their invoices in Wave, start them again.' },
      { title: 'Customer', rows: customerRows(client) },
    ],
  })
}
