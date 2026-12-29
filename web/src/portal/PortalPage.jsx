import { TERMS_DATE } from '../../../api/src/billing.js'
import { useCallback, useEffect, useState } from 'react'
import { CreditCard, LayoutDashboard, LifeBuoy, LogOut, MessageCircle, PanelsTopLeft } from 'lucide-react'
import Logo from '../components/Logo.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import { auth, portal } from './api.js'
import Chat from './Chat.jsx'
import Overview from './Overview.jsx'
import Subscription from './Subscription.jsx'
import Support from './Support.jsx'
import TermsPrompt from './TermsPrompt.jsx'
import Website from './Website.jsx'
import Welcome from './Welcome.jsx'
import { siteName } from '../admin/shared.js'

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, view: Overview },
  { id: 'website', label: 'My Website', short: 'Website', icon: PanelsTopLeft, view: Website },
  { id: 'subscription', label: 'My Subscription', short: 'Subscription', icon: CreditCard, view: Subscription },
  { id: 'chat', label: 'Chat', icon: MessageCircle, view: Chat },
  { id: 'support', label: 'Support', icon: LifeBuoy, view: Support },
]
// The address remembers the tab, and an open ticket: /portal#support/<id>
const readHash = () => {
  const [tab, id] = location.hash.slice(1).split('/')
  return { tab: TABS.some((t) => t.id === tab) ? tab : 'overview', id: id || null }
}

export default function PortalPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [route, setRoute] = useState(readHash)
  const [siteId, setSiteId] = useState(null) // which website they're looking at, if they have several

  const load = useCallback(async () => {
    try {
      setData(await portal())
      setError('')
    } catch (err) {
      if (err.status === 401) return location.replace('/login')
      setError(err.message)
    }
  }, [])

  // Changes we make (an invoice sent, a reply) show up within a minute, or when they come back to the tab.
  useEffect(() => {
    load()
    const refresh = () => document.visibilityState === 'visible' && load()
    const onHash = () => setRoute(readHash())
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('hashchange', onHash)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('hashchange', onHash)
    }
  }, [load])

  const go = (tab, id = null) => {
    location.hash = id ? `${tab}/${id}` : tab
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const site = data && (data.websites.find((w) => w.id === siteId) ?? data.websites[0])
  // Every change answers with everything as it is now.
  async function save(path, method, body) {
    try {
      const next = await portal(`${path}?website=${site.id}`, method, body)
      setData(next)
      return next
    } catch (err) {
      if (err.status === 401) location.replace('/login')
      throw err
    }
  }
  const onChatRead = useCallback(() => setData((d) => (d?.chatUnread ? { ...d, chatUnread: false } : d)), [])
  async function logOut() {
    try {
      await auth('logout', {})
      location.replace('/login')
    } catch (err) {
      setError(err.message)
    }
  }

  if (!data) {
    return (
      <div className="grid min-h-svh place-items-center px-4 text-center text-muted">
        {error ? (
          <p role="alert">
            {error}{' '}
            <button type="button" onClick={load} className="font-medium text-accent">
              Try again
            </button>
          </p>
        ) : (
          <p>Loading…</p>
        )}
      </div>
    )
  }

  if (data.client.needsDetails) return <Welcome account={data.account} save={save} logOut={logOut} />

  // Each tab shows one website: `client` is that one's plan, and `siteTickets` its requests.
  const shown = { ...data, client: site, siteTickets: data.tickets.filter((t) => (t.siteId ?? data.client.id) === site.id) }
  const View = TABS.find((t) => t.id === route.tab).view
  const waiting = data.tickets.filter((t) => t.status === 'waiting').length
  return (
    <div className="mx-auto min-h-svh max-w-5xl px-4 pb-16 sm:px-6">
      <header className="flex h-20 items-center justify-between gap-4">
        <Logo />
        <div className="flex items-center gap-5">
          <span className="hidden sm:block">
            <ThemeToggle />
          </span>
          <button type="button" onClick={logOut} className="inline-flex h-10 items-center gap-2 text-sm font-medium text-muted hover:text-fg">
            <LogOut className="size-4" /> Log out
          </button>
        </div>
      </header>

      <nav aria-label="Your account" className="-mx-4 grid grid-cols-5 border-b border-line px-1 sm:mx-0 sm:flex sm:gap-1 sm:px-0">
        {TABS.map(({ id, label, short, icon: Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={route.tab === id ? 'page' : undefined}
            className={`relative -mb-px flex flex-col items-center gap-1 border-b-2 py-2.5 text-[11px] font-medium transition sm:flex-row sm:gap-2 sm:px-3 sm:py-3.5 sm:text-[15px] md:px-4 ${
              route.tab === id ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'
            }`}
          >
            <Icon className="size-5 sm:size-4" />
            <span className="sm:hidden">{short ?? label}</span>
            <span className="hidden sm:inline">{label}</span>
            {id === 'chat' && data.chatUnread && route.tab !== 'chat' && <span className="absolute top-2 left-1/2 ml-3 size-2 rounded-full bg-accent sm:static sm:ml-0" role="img" aria-label="New messages" />}
            {id === 'support' && waiting > 0 && (
              <span className="absolute top-1 left-1/2 ml-2 rounded-full bg-accent px-1.5 text-xs sm:static sm:ml-0 font-semibold text-white" aria-label={`${waiting} waiting for your reply`}>
                {waiting}
              </span>
            )}
          </a>
        ))}
      </nav>

      <main className="pt-8">
        {error && (
          <p role="alert" className="mb-6 rounded-xl border border-red-400/30 bg-red-400/5 px-4 py-3 text-sm text-red-400">
            {error}
          </p>
        )}
        <TermsPrompt
          websites={data.websites}
          accept={async (w) =>
            setData(await portal(`/terms?website=${w.id}`, 'POST', { agree: true, understand: true, termsDate: TERMS_DATE, plan: w.plan, buildFee: w.buildFee, monthlyFee: w.monthlyFee }))
          }
        />
        {data.websites.length > 1 && ['overview', 'website', 'subscription'].includes(route.tab) && (
          <div role="group" aria-label="Your websites" className="mb-6 flex flex-wrap gap-2">
            {data.websites.map((w) => (
              <button
                key={w.id}
                type="button"
                aria-pressed={w === site}
                onClick={() => setSiteId(w.id)}
                className={`h-10 max-w-full truncate rounded-xl px-4 text-sm font-medium transition ${w === site ? 'bg-invert text-invert-fg' : 'bg-surface text-fg/80 hover:text-fg'}`}
              >
                {siteName(w)}
              </button>
            ))}
          </div>
        )}
        <View key={`${route.tab} ${site.id}`} data={shown} go={go} save={save} id={route.id} onChatRead={onChatRead} />
      </main>
    </div>
  )
}
