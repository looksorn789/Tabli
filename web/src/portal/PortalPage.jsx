import { TERMS_DATE } from '../../../api/src/billing.js'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Globe, House, LifeBuoy, MessageCircle, Zap } from 'lucide-react'
import Logo from '../components/Logo.jsx'
import { auth, portal } from './api.js'
import Chat from './Chat.jsx'
import { AccountMenu, NeedsBell } from './Menus.jsx'
import Overview from './Overview.jsx'
import Support from './Support.jsx'
import TermsPrompt from './TermsPrompt.jsx'
import { UploadWindow, useUploader } from './uploading.jsx'
import Website from './Website.jsx'
import Welcome from './Welcome.jsx'
import { siteName } from '../admin/shared.js'
import { ofSite } from './site.jsx'

const TABS = [
  { id: 'overview', label: 'Overview', icon: House, view: Overview },
  { id: 'website', label: 'My Website', short: 'Website', icon: Globe, view: Website },
  { id: 'chat', label: 'Chat', icon: MessageCircle, view: Chat },
  { id: 'support', label: 'Support', icon: LifeBuoy, view: Support },
]
// The address remembers the tab, and what's open in it: /portal#support/<ticket>, /portal#website/<website>/subscription,
// /portal#website/<website>/files/<folder>/<folder in it>
const readHash = () => {
  const [tab, id, section, ...rest] = location.hash.slice(1).split('/')
  if (tab === 'subscription') return { tab: 'website', id: id || null, section: 'subscription', path: '' } // it had its own tab once
  let path = ''
  try {
    path = rest.map(decodeURIComponent).join('/')
  } catch {
    // not an address we made
  }
  return { tab: TABS.some((t) => t.id === tab) ? tab : 'overview', id: id || null, section: section || null, path }
}

export default function PortalPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [route, setRoute] = useState(readHash)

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
    const onHash = () => {
      setRoute(readHash())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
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
  const site = data && (data.websites.find((w) => w.id === route.id) ?? data.websites[0])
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
  const uploader = useUploader((file) => setData((d) => ({ ...d, files: [file, ...d.files.filter((f) => f.id !== file.id)] })))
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

  // My Website shows one website: `client` is that one's plan, with its `siteTickets`. The other tabs show everything.
  const shown = route.tab === 'website' ? { ...data, client: site, siteTickets: ofSite(data, site).siteTickets } : data
  const View = TABS.find((t) => t.id === route.tab).view
  // Chat is exactly as tall as the window, so only the messages scroll. So are the cards of several websites.
  const still = route.tab === 'chat' || (route.tab === 'website' && data.websites.length > 1 && !data.websites.some((w) => w.id === route.id))
  const waiting = data.tickets.filter((t) => t.status === 'waiting').length
  return (
    <div className={`portal bg-bg px-4 text-fg sm:px-6 lg:pr-8 lg:pl-72 xl:pr-10 xl:pl-74 ${still ? 'flex h-svh flex-col pb-4' : 'min-h-svh pb-16'}`}>
      {/* Wide screens: everything is in a bar on the left, so the page can use the full width. */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col overflow-y-auto border-r border-line bg-surface/60 px-4 py-7 lg:flex">
        <div className="px-3">
          <Logo />
        </div>
        <nav aria-label="Your account" className="mt-8 flex flex-col gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <div key={id}>
              <a
                href={`#${id}`}
                aria-current={route.tab === id ? 'page' : undefined}
                className={`flex h-12 items-center gap-3.5 rounded-xl border px-3 text-[15px] font-medium transition ${route.tab === id ? 'border-accent/30 bg-gradient-to-r from-accent/30 to-accent/10 text-fg' : 'border-transparent text-muted hover:bg-surface-2/60 hover:text-fg'}`}
              >
                <Icon className={`size-5 ${route.tab === id ? 'text-accent' : ''}`} />
                <span className="flex-1">{label}</span>
                {id === 'chat' && data.chatUnread && route.tab !== 'chat' && <span className="size-2 rounded-full bg-accent" role="img" aria-label="New messages" />}
                {id === 'support' && waiting > 0 && (
                  <span className="rounded-full bg-accent px-2 text-xs leading-5 font-semibold text-white" aria-label={`${waiting} waiting for your reply`}>
                    {waiting}
                  </span>
                )}
              </a>
              {id === 'website' && data.websites.length > 1 && route.tab === 'website' && (
                <div className="mt-1 flex max-h-60 flex-col overflow-y-auto">
                  {data.websites.map((w) => (
                    <a key={w.id} href={`#website/${w.id}`} aria-current={route.id === w.id ? 'page' : undefined} className={`truncate rounded-lg py-2 pr-3 pl-11 text-sm transition ${route.id === w.id ? 'font-medium text-fg' : 'text-muted hover:text-fg'}`}>
                      {siteName(w)}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-4 pt-8">
          <div className="rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/20 to-accent/5 p-4 [@media(max-height:680px)]:hidden">
            <Zap className="size-6 text-accent" />
            <p className="mt-2 font-semibold">Need help?</p>
            <p className="mt-1 text-sm text-muted">Our team is here to assist you.</p>
            <a href="#support/new" className="mt-3 flex h-10 items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/10 text-sm font-medium transition hover:bg-accent/20">
              Contact Support <ArrowRight className="size-4" />
            </a>
          </div>
          <AccountMenu data={data} logOut={logOut} wide />
        </div>
      </aside>

      <header className="flex h-20 shrink-0 items-center justify-between gap-4 lg:hidden">
        <Logo />
        <div className="flex items-center gap-3">
          <NeedsBell data={data} />
          <AccountMenu data={data} logOut={logOut} />
        </div>
      </header>

      <nav aria-label="Your account" className="-mx-4 grid shrink-0 grid-cols-4 border-b border-line px-1 sm:mx-0 sm:flex sm:gap-1 sm:px-0 lg:hidden">
        {TABS.map(({ id, label, short, icon: Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={route.tab === id ? 'page' : undefined}
            className={`relative -mb-px flex flex-col items-center gap-1 border-b-2 py-2.5 text-[11px] font-medium transition sm:flex-row sm:gap-2 sm:px-2.5 sm:py-3.5 sm:text-sm md:px-4 md:text-[15px] ${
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

      <main className={`mx-auto w-full max-w-[100rem] pt-5 sm:pt-8 lg:pt-10 ${still ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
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
        <View key={`${route.tab} ${route.tab === 'website' ? route.id : route.tab === 'overview' ? '' : site.id}`} data={shown} logOut={logOut} go={go} save={save} id={route.id} section={route.section} path={route.path} uploader={uploader} onChatRead={onChatRead} />
      </main>
      <UploadWindow uploader={uploader} />
    </div>
  )
}
