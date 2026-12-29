import { useCallback, useState } from 'react'
import { ArrowLeft, Mail } from 'lucide-react'
import ChatBox from '../components/ChatBox.jsx'
import { badgeFor, call, portalLabel, when, titleOf } from './shared.js'

function Conversation({ lead, unread, adminKey, onChange, onOpenLead, back }) {
  const path = `/api/admin/leads/${encodeURIComponent(lead.id)}/chat`
  const load = useCallback((query) => call(path + query, adminKey), [path, adminKey])
  const post = useCallback(
    async (text) => {
      const sent = await call(path, adminKey, { method: 'POST', body: JSON.stringify({ text }) })
      onChange()
      return sent
    },
    [path, adminKey, onChange],
  )
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="mb-3 flex items-center gap-3">
        <button type="button" onClick={back} aria-label="All chats" className="grid size-10 place-items-center rounded-xl text-muted hover:bg-surface lg:hidden">
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpenLead(lead)} className="block max-w-full truncate text-left text-lg font-semibold hover:text-accent">
            {titleOf(lead)}
          </button>
          <p className="truncate text-sm text-muted">
            {lead.name} · {badgeFor(lead).label} · signed up with {portalLabel(lead)}
          </p>
        </div>
        <a href={`mailto:${encodeURIComponent(lead.email)}`} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-surface-2 px-4 text-sm font-medium hover:bg-line">
          <Mail className="size-4" /> Email
        </a>
      </div>
      <ChatBox me="team" load={load} post={post} onRead={unread ? onChange : undefined} empty={`No messages yet. ${lead.name} sees yours in their portal, but isn’t emailed about it.`} className="h-[min(42rem,calc(100svh-16rem))] min-h-80" />
    </div>
  )
}

// Everyone with an account can be messaged: people who wrote, then the rest.
export default function Chats({ chats, leads, selected, onSelect, onOpenLead, adminKey, onChange }) {
  const [search, setSearch] = useState('')
  const byId = Object.fromEntries(chats.map((c) => [c.leadId, c]))
  const people = leads
    .filter((l) => l.accountId && `${l.name} ${l.business} ${l.email}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (byId[b.id]?.lastAt ?? '').localeCompare(byId[a.id]?.lastAt ?? ''))
  const current = selected?.accountId ? selected : null

  return (
    <div>
      <div className={current ? 'hidden lg:block' : ''}>
        <h1 className="text-3xl font-semibold tracking-tight">Chat</h1>
        <p className="mt-1 text-muted">Talk with customers who have a portal account.</p>
      </div>
      <div className="flex gap-6 lg:mt-6">
        <div className={`w-full shrink-0 lg:block lg:w-72 ${current ? 'hidden' : 'mt-6 lg:mt-0'}`}>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Find a customer" placeholder="Find a customer" className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none focus:border-accent" />
          <ul className="mt-3 flex flex-col gap-1">
            {people.map((l) => {
              const chat = byId[l.id]
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(l)}
                    aria-current={current?.id === l.id ? 'true' : undefined}
                    className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition ${current?.id === l.id ? 'bg-surface-2' : 'hover:bg-surface'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${chat?.unread ? 'font-semibold' : 'font-medium'}`}>{titleOf(l)}</span>
                      <span className={`block truncate text-sm ${chat?.unread ? 'text-fg' : 'text-muted'}`}>
                        {chat ? `${chat.lastFrom === 'team' ? 'You: ' : ''}${chat.lastText}` : 'No messages yet'}
                      </span>
                      {chat && <span className="block text-xs text-muted">{when.format(new Date(chat.lastAt))}</span>}
                    </span>
                    {chat?.unread && <span className="size-2.5 shrink-0 rounded-full bg-accent" role="img" aria-label="Unread" />}
                  </button>
                </li>
              )
            })}
          </ul>
          {!people.length && <p className="mt-4 text-center text-muted">{search ? 'Nobody found.' : 'Nobody has an account yet.'}</p>}
        </div>
        {current ? (
          <Conversation key={current.id} lead={current} unread={byId[current.id]?.unread} adminKey={adminKey} onChange={onChange} onOpenLead={onOpenLead} back={() => onSelect(null)} />
        ) : (
          <p className="hidden flex-1 place-items-center rounded-3xl border border-dashed border-line p-10 text-muted lg:grid">Choose someone to chat with.</p>
        )}
      </div>
    </div>
  )
}
