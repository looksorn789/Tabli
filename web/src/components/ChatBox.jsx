import { useCallback, useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { MAX_CHAT } from '../../../api/src/limits.js'

const FAST = 3000 // asks for new messages this often during a conversation
const SLOW = 10_000 // and this often once it's been quiet for a while
const QUIET = 2 * 60_000

const clock = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })
const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
const merge = (a, b) => [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => (x.id < y.id ? -1 : 1))

// One conversation, for the portal and the admin. `me` is 'client' or 'team'.
// `load(query)` reads messages, `post(text)` sends one, and `onRead()` runs when new ones have been seen.
// Both functions must stay the same between renders (useCallback).
export default function ChatBox({ me, load, post, onRead, empty, className = '' }) {
  const [messages, setMessages] = useState(null)
  const [readAt, setReadAt] = useState(null)
  const [more, setMore] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const newest = useRef(null)
  const lastActive = useRef(Date.now())
  const list = useRef(null)
  const atEnd = useRef(true)

  const add = useCallback((found) => {
    if (found.length && found.at(-1).at > (newest.current ?? '')) {
      newest.current = found.at(-1).at
      lastActive.current = Date.now()
    }
    setMessages((old) => merge(old ?? [], found))
  }, [])

  // Only asks while the page is in front, so messages aren't marked read when nobody is looking.
  useEffect(() => {
    let timer
    let stopped = false
    let asking = false
    async function ask() {
      clearTimeout(timer)
      if (stopped || asking || document.visibilityState !== 'visible') return
      asking = true
      try {
        const first = !newest.current
        const answer = await load(first ? '' : `?after=${encodeURIComponent(newest.current)}`)
        if (stopped) return
        add(answer.messages)
        setReadAt(answer.readAt)
        if (answer.more !== undefined) setMore(answer.more)
        setOffline(false)
        onRead?.()
      } catch {
        if (!stopped) setOffline(true)
      } finally {
        asking = false
      }
      if (!stopped) timer = setTimeout(ask, Date.now() - lastActive.current > QUIET ? SLOW : FAST)
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [load, onRead, add])

  // Follow new messages, unless they've scrolled up to read older ones.
  useEffect(() => {
    if (atEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [messages])

  async function loadEarlier() {
    setError('')
    const box = list.current
    const before = box.scrollHeight - box.scrollTop
    try {
      const answer = await load(`?before=${encodeURIComponent(messages[0].id)}`)
      atEnd.current = false
      setMessages((old) => merge(answer.messages, old))
      setMore(answer.more)
      requestAnimationFrame(() => (box.scrollTop = box.scrollHeight - before))
    } catch (err) {
      setError(err.message)
    }
  }

  async function submit(e) {
    e?.preventDefault()
    if (!text.trim() || sending) return
    setSending(true)
    setError('')
    try {
      const { message } = await post(text)
      atEnd.current = true
      add([message])
      setText('')
    } catch (err) {
      setError(err.message) // their words stay in the box to try again
    } finally {
      setSending(false)
    }
  }

  const lastMine = messages?.findLast((m) => m.from === me)
  return (
    <section aria-label="Chat" className={`flex flex-col overflow-hidden rounded-3xl border border-line bg-surface ${className}`}>
      <div
        ref={list}
        role="log"
        tabIndex={0}
        aria-label="Messages"
        onScroll={(e) => {
          const b = e.currentTarget
          atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-inset sm:p-5"
      >
        {more && (
          <button type="button" onClick={loadEarlier} className="mx-auto mb-4 block text-sm font-medium text-accent hover:underline">
            Earlier messages
          </button>
        )}
        {!messages && <p className="text-center text-muted">{offline ? 'Can’t connect. Trying again…' : 'Loading…'}</p>}
        {messages?.length === 0 && <p className="grid h-full place-items-center text-center text-muted">{empty}</p>}
        <ul className="flex flex-col gap-2">
          {messages?.map((m, i) => {
            const mine = m.from === me
            const day = dayName.format(new Date(m.at))
            return (
              <li key={m.id} className="flex flex-col">
                {(!i || dayName.format(new Date(messages[i - 1].at)) !== day) && <p className="my-3 text-center text-xs text-muted">{day}</p>}
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 sm:max-w-[70%] ${mine ? 'self-end rounded-br-md bg-violet-600 text-white' : 'self-start rounded-bl-md bg-surface-2'}`}>
                  <p className="leading-relaxed break-words whitespace-pre-wrap">{m.text}</p>
                </div>
                <p className={`mt-1 text-xs text-muted ${mine ? 'self-end' : ''}`}>
                  <span className="sr-only">{mine ? 'You, ' : me === 'client' ? 'Tabli, ' : 'Customer, '}</span>
                  {clock.format(new Date(m.at))}
                  {m === lastMine && readAt >= m.at && ' · Seen'}
                </p>
              </li>
            )
          })}
        </ul>
      </div>
      <form onSubmit={submit} className="border-t border-line p-3">
        {(error || (offline && messages)) && (
          <p role="alert" className="mb-2 px-1 text-sm text-red-400">
            {error || 'Connection lost. Trying again…'}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            rows={1}
            maxLength={MAX_CHAT}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
            }}
            aria-label="Message"
            placeholder="Write a message…"
            className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
          />
          <button type="submit" disabled={sending || !text.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-600 text-white transition hover:bg-violet-700 disabled:opacity-50">
            <Send className="size-5" />
          </button>
        </div>
      </form>
    </section>
  )
}
