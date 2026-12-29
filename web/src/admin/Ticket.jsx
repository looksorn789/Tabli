import { useState } from 'react'
import { ArrowLeft, Check, Mail, RotateCcw, Trash2 } from 'lucide-react'
import { FileChips } from './Files.jsx'
import { TICKET_KINDS, TICKET_STATUSES, siteName, ticketStatusOf, when, titleOf } from './shared.js'

const field = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[15px] text-fg outline-none focus:border-accent'
const button = 'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition disabled:opacity-50'

// Customers with an account see replies in their portal, but aren't emailed about them. This opens it as an email.
const mailto = (lead, ticket, text) =>
  `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(`Re: ${ticket.subject}`)}&body=${encodeURIComponent(text)}`

// `actions`: change(changes), send({ text, from }), remove(). Each returns the saved ticket (or true), or false.
export default function Ticket({ ticket, lead, back, onOpenLead, actions }) {
  const [text, setText] = useState('')
  const [from, setFrom] = useState('team')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(null) // the reply you just saved, offered as an email
  const status = ticketStatusOf(ticket.status)
  const closed = ticket.status === 'closed'
  const name = lead ? titleOf(lead) : 'Deleted client'

  async function send(closeAfter) {
    if (!text.trim()) return
    setBusy(true)
    const ok = await actions.send({ text, from })
    if (ok && closeAfter) await actions.change({ status: 'closed' })
    setBusy(false)
    if (ok) {
      if (from === 'team' && lead?.email) setSent(text)
      setText('')
    }
  }

  return (
    <div>
      <button type="button" onClick={back} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> Support
      </button>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{ticket.subject}</h1>
            <span className={`rounded-lg px-2.5 py-1 text-sm font-medium ${status.style}`}>{status.label}</span>
          </div>
          <p className="mt-1 text-muted">
            {lead ? (
              <button type="button" onClick={() => onOpenLead(lead)} className="font-medium text-fg hover:text-accent">
                {name}
              </button>
            ) : (
              name
            )}{' '}
            {lead?.sites?.length > 1 && ticket.siteId && `· ${siteName(lead.sites.find((s) => s.id === ticket.siteId) ?? {})} `}· opened {when.format(new Date(ticket.createdAt))}
            {ticket.closedAt && ` · closed ${when.format(new Date(ticket.closedAt))}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Type"
            value={ticket.kind}
            onChange={(e) => actions.change({ kind: e.target.value })}
            className="h-10 rounded-xl bg-surface-2 px-3 text-sm font-medium outline-none"
          >
            {TICKET_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Status"
            value={ticket.status}
            onChange={(e) => actions.change({ status: e.target.value })}
            className={`h-10 rounded-xl border-0 px-3 text-sm font-medium outline-none ${status.style}`}
          >
            {TICKET_STATUSES.map((s) => (
              <option key={s.id} value={s.id} className="bg-surface text-fg">
                {s.label}
              </option>
            ))}
          </select>
          {closed ? (
            <button type="button" onClick={() => actions.change({ status: 'open' })} className={`${button} bg-surface-2 hover:bg-line`}>
              <RotateCcw className="size-4" /> Reopen
            </button>
          ) : (
            <button type="button" onClick={() => actions.change({ status: 'closed' })} className={`${button} bg-invert text-invert-fg`}>
              <Check className="size-4" /> Close ticket
            </button>
          )}
          <button
            type="button"
            onClick={() => confirm('Delete this ticket and all its messages?') && actions.remove()}
            aria-label="Delete ticket"
            className={`${button} px-3 text-red-400 hover:bg-red-400/10`}
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <section aria-label="Messages" className="mt-8 flex flex-col gap-4">
        {ticket.messages?.length ? (
          ticket.messages.map((m) => {
            const mine = m.from === 'team'
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-3xl px-5 py-4 ${mine ? 'rounded-br-lg bg-accent/15' : 'rounded-bl-lg border border-line bg-surface'}`}>
                  <p className="text-xs font-medium text-muted">
                    {mine ? 'You' : lead?.name || 'Client'} · {when.format(new Date(m.at))}
                  </p>
                  <p className="mt-1.5 leading-relaxed whitespace-pre-wrap">{m.text}</p>
                  <FileChips files={m.files} getUrl={actions.fileUrl} />
                </div>
              </div>
            )
          })
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">No messages yet.</p>
        )}
      </section>

      {sent && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/30 bg-sky-400/5 px-5 py-4 text-[15px]">
          <span>
            {lead.accountId
              ? `Saved. ${lead.name} can see it in their portal, but isn't emailed about it.`
              : `Saved. ${lead.name} has no account, so send it by email too.`}
          </span>
          <span className="flex gap-2">
            <a href={mailto(lead, ticket, sent)} className={`${button} bg-invert text-invert-fg`}>
              <Mail className="size-4" /> Email it to {lead.name.split(' ')[0]}
            </a>
            <button type="button" onClick={() => setSent(null)} className={`${button} hover:bg-surface-2`}>
              Dismiss
            </button>
          </span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(false)
        }}
        className="mt-6 rounded-3xl border border-line bg-surface p-5"
      >
        <div role="radiogroup" aria-label="Who is this from" className="mb-3 inline-flex rounded-xl bg-bg p-1 text-sm">
          {[
            ['team', 'Reply as Tabli'],
            ['client', `Log a message from ${lead?.name?.split(' ')[0] || 'the client'}`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={from === id}
              onClick={() => setFrom(id)}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${from === id ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <textarea
          rows={4}
          maxLength={4000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={from === 'team' ? 'Write your reply…' : 'Paste or summarise what they said by email, text or phone…'}
          aria-label="Message"
          className={`${field} resize-y`}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {from === 'team' ? 'Your reply sets the ticket to Waiting on client.' : 'Their message sets the ticket back to Open.'}
          </p>
          <div className="flex gap-2">
            {from === 'team' && !closed && (
              <button type="button" disabled={busy || !text.trim()} onClick={() => send(true)} className={`${button} bg-surface-2 hover:bg-line`}>
                Send and close
              </button>
            )}
            <button type="submit" disabled={busy || !text.trim()} className={`${button} bg-invert text-invert-fg`}>
              {busy ? 'Saving…' : from === 'team' ? 'Send reply' : 'Add message'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
