import { useState } from 'react'
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react'
import { TICKET_KINDS, kindLabel, when } from '../admin/shared.js'
import { FileChips, FilePicker, useUploads } from './files.jsx'
import { Card, Problem, field, label, primary, quiet, useTask } from './ui.jsx'

const STATUS = {
  open: { label: 'With our team', style: 'bg-sky-400/15 text-sky-500' },
  waiting: { label: 'Waiting for you', style: 'bg-accent/15 text-accent' },
  closed: { label: 'Closed', style: 'bg-fg/10 text-muted' },
}
const Badge = ({ status }) => <span className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-medium ${STATUS[status].style}`}>{STATUS[status].label}</span>

function NewTicket({ save, onDone, onCancel }) {
  const { busy, error, run } = useTask()
  return (
    <Card title="New ticket">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const form = Object.fromEntries(new FormData(e.currentTarget))
          run(async () => onDone((await save('/tickets', 'POST', form)).tickets[0]))
        }}
        className="flex flex-col gap-4"
      >
        <label className={label}>
          What is it about?
          <select name="kind" defaultValue="question" className={field}>
            {TICKET_KINDS.filter((k) => k.id !== 'content').map((k) => (
              <option key={k.id} value={k.id}>
                {{ update: 'Change something on my website', fix: 'Something is broken', question: 'A question' }[k.id]}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Subject
          <input name="subject" required maxLength={150} className={field} />
        </label>
        <label className={label}>
          Details
          <textarea name="text" required maxLength={4000} rows={6} placeholder="The more detail, the faster we can help. Which page is it on?" className={`${field} resize-y`} />
        </label>
        <Problem>{error}</Problem>
        <div className="flex gap-3">
          <button type="submit" disabled={busy} className={primary}>
            {busy ? 'Sending…' : 'Send'}
          </button>
          <button type="button" onClick={onCancel} className={quiet}>
            Cancel
          </button>
        </div>
      </form>
    </Card>
  )
}

function Thread({ ticket, save, back, site }) {
  const uploads = useUploads(site?.id)
  const [text, setText] = useState('')
  const { busy, error, run } = useTask()
  return (
    <div>
      <button type="button" onClick={back} className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> All tickets
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{ticket.subject}</h1>
        <Badge status={ticket.status} />
      </div>
      <p className="mt-1 text-sm text-muted">
        {kindLabel(ticket.kind)} · ticket {ticket.id.slice(0, 8).toUpperCase()} · opened {when.format(new Date(ticket.createdAt))}
      </p>
      <ul className="mt-6 flex flex-col gap-4">
        {ticket.messages.map((m) => (
          <li key={m.id} className={`flex ${m.from === 'client' ? 'justify-end' : ''}`}>
            <div className={`max-w-[85%] rounded-3xl px-5 py-4 ${m.from === 'client' ? 'rounded-br-lg bg-accent/15' : 'rounded-bl-lg border border-line bg-surface'}`}>
              <p className="text-xs font-medium text-muted">
                {m.from === 'client' ? 'You' : 'Tabli'} · {when.format(new Date(m.at))}
              </p>
              <p className="mt-1.5 leading-relaxed break-words whitespace-pre-wrap">{m.text}</p>
              <FileChips files={m.files} />
            </div>
          </li>
        ))}
      </ul>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (await run(() => save(`/tickets/${ticket.id}/messages`, 'POST', { text, files: uploads.ids }))) {
            setText('')
            uploads.clear()
          }
        }}
        className="mt-6 flex flex-col gap-3"
      >
        <textarea required maxLength={4000} rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Your reply" placeholder={ticket.status === 'closed' ? 'Reply to open this ticket again…' : 'Write a reply…'} className={`${field} resize-y`} />
        {site && <FilePicker uploads={uploads} />}
        <Problem>{error}</Problem>
        <button type="submit" disabled={busy || uploads.busy} className={`${primary} self-end`}>
          {busy ? 'Sending…' : 'Send reply'}
        </button>
      </form>
    </div>
  )
}

export default function Support({ data, go, save, id }) {
  const [writing, setWriting] = useState(id === 'new') // #support/new, from the dashboard
  const ticket = data.tickets.find((t) => t.id === id)
  if (ticket) {
    // Files in a reply are for the ticket's website, or another active one if that has ended.
    const active = data.websites.filter((w) => w.status === 'won')
    return <Thread key={id} ticket={ticket} save={save} back={() => go('support')} site={active.find((w) => w.id === ticket.siteId) ?? active[0]} />
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Support</h1>
          <p className="mt-1 text-muted">Ask a question, report a problem, or send us changes for your website.</p>
        </div>
        {!writing && (
          <button type="button" onClick={() => setWriting(true)} className={primary}>
            <Plus className="size-4" /> New ticket
          </button>
        )}
      </div>
      {writing && (
        <NewTicket
          save={save}
          onCancel={() => setWriting(false)}
          onDone={(t) => {
            setWriting(false)
            go('support', t.id)
          }}
        />
      )}
      {data.tickets.length ? (
        <ul className="flex flex-col gap-2">
          {data.tickets.map((t) => (
            <li key={t.id}>
              <a href={`#support/${t.id}`} className="flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 transition hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{t.subject}</span>
                  <span className="block text-sm text-muted">
                    {kindLabel(t.kind)} · {when.format(new Date(t.updatedAt))}
                  </span>
                </span>
                <Badge status={t.status} />
                <ChevronRight className="size-5 shrink-0 text-muted" />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        !writing && <p className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">No tickets yet.</p>
      )}
    </div>
  )
}
