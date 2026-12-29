import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronDown,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  RefreshCw,
  Settings as SettingsIcon,
  Users,
  X,
} from 'lucide-react'
import Logo from '../components/Logo.jsx'
import Calendar from './Calendar.jsx'
import Chats from './Chats.jsx'
import Dashboard from './Dashboard.jsx'
import LeadDetail from './LeadDetail.jsx'
import CustomSections from './CustomSections.jsx'
import LeadList from './LeadList.jsx'
import { SECTIONS as LEAD_SECTIONS, litSection, poolFor } from './filters.js'
import Settings from './Settings.jsx'
import Support, { TICKET_SECTIONS } from './Support.jsx'
import Ticket from './Ticket.jsx'
import { ALL_SITES } from './Websites.jsx'
import { call, groupClients, isClient, session, needsYou, notLinked, onClientsPage } from './shared.js'
import { uploadPicture } from '../upload.js'
import { loadSettings, setLoadedSettings } from '../useSettings.js'

// Pages in the navigation. Leads, Clients and Support open to show their sections.
const PAGES = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads', icon: Inbox },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'support', label: 'Support', icon: LifeBuoy },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
]
const SECTIONS = { ...LEAD_SECTIONS, support: TICKET_SECTIONS }
// On phones, these four sit in the bottom bar; the rest are under More.
const BOTTOM_BAR = ['dashboard', 'leads', 'clients', 'support']

// The address remembers where you are: /admin#leads/new, /admin#clients/all/<id>/<website id>, /admin#support/open/<ticket id>
function routeFromHash() {
  const [page, section, id, site] = location.hash.slice(1).split('/')
  return PAGES.some((p) => p.id === page)
    ? { page, section: section || null, id: id || null, site: site || null }
    : { page: 'dashboard', section: null, id: null, site: null }
}

const field =
  'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[15px] text-fg outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30'

function SignIn({ onSignIn, error, busy }) {
  const [password, setPassword] = useState('')
  return (
    <div className="grid min-h-svh place-items-center px-4">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSignIn(password)
        }}
        className="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-line bg-surface p-7"
      >
        <div className="flex items-center gap-3">
          <Logo />
          <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">Admin</span>
        </div>
        <label className="mt-2 flex flex-col gap-1.5 text-sm font-medium">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoFocus
            autoComplete="current-password"
            className={field}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="h-12 rounded-2xl bg-invert font-medium text-invert-fg transition hover:-translate-y-0.5 disabled:opacity-60"
        >
          {busy ? 'Checking…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}

function Badge({ n, muted, className = 'ml-auto' }) {
  if (!n) return null
  return (
    <span
      className={`${className} rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${muted ? 'bg-surface-2 text-muted' : 'bg-accent text-white'}`}
    >
      {n}
    </span>
  )
}

const RefreshButton = ({ onRefresh, busy }) => (
  <button
    type="button"
    onClick={onRefresh}
    disabled={busy}
    aria-label="Refresh"
    className="grid size-10 place-items-center rounded-xl text-muted transition hover:bg-surface hover:text-fg"
  >
    <RefreshCw className={`size-[18px] ${busy ? 'animate-spin' : ''}`} />
  </button>
)

// Desktop: a sidebar where Leads, Clients and Support open to show their sections.
function Sidebar({ route, go, pools, sections: ownSections, saveSections, badges, onRefresh, onSignOut, busy }) {
  const [expanded, setExpanded] = useState(() => ({ [route.page]: true }))
  const item = (active) =>
    `flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition ${
      active ? 'bg-surface-2 text-fg' : 'text-fg/70 hover:bg-surface hover:text-fg'
    }`

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-dashed border-line bg-bg lg:flex">
      <div className="flex items-center justify-between gap-3 px-6 pt-6 pb-6">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">Admin</span>
        </div>
        <RefreshButton onRefresh={onRefresh} busy={busy} />
      </div>

      <nav aria-label="Admin" className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 pb-4 *:shrink-0">
        {PAGES.map(({ id, label, icon: Icon }) => {
          const sections = SECTIONS[id]
          const active = route.page === id
          if (!sections) {
            return (
              <button key={id} type="button" onClick={() => go(id)} aria-current={active ? 'page' : undefined} className={item(active)}>
                <Icon className="size-[18px]" />
                {label}
                <Badge n={badges[id]} />
              </button>
            )
          }
          const isOpen = expanded[id]
          return (
            <div key={id}>
              <button
                type="button"
                onClick={() => {
                  setExpanded((e) => ({ ...e, [id]: !isOpen || !active }))
                  go(id, active ? route.section : null)
                }}
                aria-expanded={isOpen}
                aria-controls={`sections-${id}`}
                className={item(active && !route.section && !route.id)}
              >
                <Icon className="size-[18px]" />
                {label}
                <Badge n={badges[id]} />
                <ChevronDown className={`size-4 text-muted transition-transform ${badges[id] ? '' : 'ml-auto'} ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <ul id={`sections-${id}`} className="mt-1 mb-1 ml-5 flex flex-col gap-0.5 border-l border-line pl-3">
                  {sections.map((s) => {
                    const current = active && (id === 'support' ? (route.section ?? sections[0].id) : litSection(id, route.section)) === s.id
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => go(id, s.id)}
                          aria-current={current ? 'page' : undefined}
                          className={`flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-sm transition ${
                            current ? 'bg-surface-2 font-medium text-fg' : 'text-fg/65 hover:bg-surface hover:text-fg'
                          }`}
                        >
                          {s.label}
                          <Badge n={pools[id].filter(s.match).length} muted />
                        </button>
                      </li>
                    )
                  })}
                  {id === 'leads' && (
                    <CustomSections sections={ownSections} leads={pools.leads} current={active ? litSection('leads', route.section) : null} onOpen={(section) => go('leads', section)} save={saveSections} />
                  )}
                </ul>
              )}
            </div>
          )
        })}

        <div className="mt-auto flex flex-col gap-1 border-t border-dashed border-line pt-4">
          <a href="/" target="_blank" rel="noopener" className={item(false)}>
            <ExternalLink className="size-[18px]" />
            View website
          </a>
          <button type="button" onClick={onSignOut} className={item(false)}>
            <LogOut className="size-[18px]" />
            Sign out
          </button>
        </div>
      </nav>
    </aside>
  )
}

// Phones: a slim top bar, and a bottom tab bar within thumb reach. Everything else lives under More.
function MobileNav({ route, go, badges, onRefresh, onSignOut, busy }) {
  const [moreOpen, setMoreOpen] = useState(false)
  // Any navigation (a link, the back button, a notification) closes the sheet.
  useEffect(() => setMoreOpen(false), [route.page, route.section, route.id])
  const more = PAGES.filter((p) => !BOTTOM_BAR.includes(p.id))
  const inMore = more.some((p) => p.id === route.page)
  const open = (id) => {
    setMoreOpen(false)
    go(id)
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-dashed border-line bg-bg/90 px-4 backdrop-blur-lg lg:hidden">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">Admin</span>
        </div>
        <RefreshButton onRefresh={onRefresh} busy={busy} />
      </header>

      {moreOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button type="button" aria-label="Close" onClick={() => setMoreOpen(false)} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className="sheet absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-line bg-surface px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
            <div className="flex items-center justify-between px-2 pb-2">
              <p className="font-semibold">More</p>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close" className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex flex-col">
              {more.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" onClick={() => open(id)} className="flex h-14 items-center gap-4 rounded-2xl px-3 text-[17px] font-medium hover:bg-surface-2">
                  <Icon className="size-5 text-muted" /> {label} <Badge n={badges[id]} />
                </button>
              ))}
              <a href="/" target="_blank" rel="noopener" className="flex h-14 items-center gap-4 rounded-2xl px-3 text-[17px] font-medium hover:bg-surface-2">
                <ExternalLink className="size-5 text-muted" /> View website
              </a>
              <button type="button" onClick={onSignOut} className="flex h-14 items-center gap-4 rounded-2xl px-3 text-[17px] font-medium text-red-400 hover:bg-surface-2">
                <LogOut className="size-5" /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Admin"
        className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
      >
        {[...PAGES.filter((p) => BOTTOM_BAR.includes(p.id)), { id: 'more', label: 'More', icon: MoreHorizontal }].map(({ id, label, icon: Icon }) => {
          const active = id === 'more' ? moreOpen || inMore : route.page === id && !moreOpen
          return (
            <button
              key={id}
              type="button"
              onClick={() => (id === 'more' ? setMoreOpen((o) => !o) : open(id))}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${active ? 'text-fg' : 'text-muted'}`}
            >
              <span className={`grid h-7 w-12 place-items-center rounded-full transition ${active ? 'bg-surface-2' : ''}`}>
                <Icon className="size-5" />
              </span>
              {label}
              {badges[id] > 0 && (
                <span className="absolute top-1.5 left-1/2 ml-2 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-semibold text-white">
                  {badges[id]}
                </span>
              )}
            </button>
          )
        })}
      </nav>
    </>
  )
}

export default function AdminPage() {
  const [key, setKey] = useState(session.get)
  const [records, setLeads] = useState(null) // one per website, as the API stores them
  const leads = useMemo(() => records && groupClients(records), [records]) // one per person
  const [tickets, setTickets] = useState(null)
  const [chats, setChats] = useState([])
  const [sections, setSections] = useState([]) // your own, on the Leads page
  const [settings, setSettings] = useState(null)
  const [route, setRoute] = useState(routeFromHash)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const go = (page, section = null, id = null, site = null) => {
    history.replaceState(null, '', `#${page}${section ? `/${section}` : ''}${id ? `/${id}` : ''}${site ? `/${site}` : ''}`)
    setRoute({ page, section, id, site })
    window.scrollTo({ top: 0 })
  }
  // Open anyone's page or any ticket from anywhere (dashboard, calendar, support, a client's page).
  const openLead = (lead) => go(onClientsPage(lead) ? 'clients' : 'leads', 'all', lead.id)
  const openSite = (record) => (isClient(record) ? go('clients', 'all', record.clientId ?? record.id, record.id) : openLead(record))
  const openChat = (lead) => go('chat', 'all', lead.id)
  const openTicket = (ticket) => go('support', 'all', ticket.id)

  const signOut = useCallback(() => {
    session.set('')
    setKey('')
    setLeads(null)
    setTickets(null)
  }, [])

  const load = useCallback(
    async (k) => {
      setBusy(true)
      try {
        const [l, t, c, s] = await Promise.all([call('/api/admin/leads', k), call('/api/admin/tickets', k), call('/api/admin/chats', k), call('/api/admin/sections', k)])
        setSections(s.sections)
        setLeads(l.leads)
        setTickets(t.tickets)
        setChats(c.chats)
        setError('')
        return true
      } catch (err) {
        if (err.status === 401) signOut()
        setError(err.message)
        return false
      } finally {
        setBusy(false)
      }
    },
    [signOut],
  )

  async function signIn(password) {
    if (await load(password)) {
      session.set(password)
      setKey(password)
    }
  }

  // New leads and messages show up when you come back to the tab, and every minute while it's open.
  useEffect(() => {
    if (!key) return
    load(key)
    loadSettings().then(setSettings)
    const refresh = () => document.visibilityState === 'visible' && load(key)
    const onHash = () => setRoute(routeFromHash())
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('hashchange', onHash)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('hashchange', onHash)
    }
  }, [key, load])

  // Saves a change, then reloads so values the server sets (like "client since") appear.
  async function save(path, method, body, failMessage) {
    try {
      const result = await call(path, key, { method, body: body === undefined ? undefined : JSON.stringify(body) })
      await load(key)
      return result
    } catch (err) {
      setError(`${failMessage}: ${err.message}`)
      if (err.status === 401) signOut()
      return false
    }
  }
  const leadPath = (id, rest = '') => `/api/admin/leads/${encodeURIComponent(id)}${rest}`
  const ticketPath = (id, rest = '') => `/api/admin/tickets/${encodeURIComponent(id)}${rest}`

  async function changeLead(id, changes) {
    const before = records
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, ...changes } : l))) // show it straight away
    const ok = await save(leadPath(id), 'PATCH', changes, "Couldn't save that change")
    if (!ok) setLeads(before)
    return Boolean(ok)
  }

  async function saveSections(next) {
    const before = sections
    setSections(next) // show it straight away
    const ok = await save('/api/admin/sections', 'PUT', { sections: next }, "Couldn't save your sections")
    if (!ok) setSections(before)
    return Boolean(ok)
  }
  const addLead = (form) => save('/api/admin/leads', 'POST', form, "Couldn't add that lead")

  const refreshChats = useCallback(() => call('/api/admin/chats', key).then((c) => setChats(c.chats), () => {}), [key])

  const createTicket = async (form) =>
    (await save('/api/admin/tickets', 'POST', form, "Couldn't open that ticket"))?.ticket ?? false

  const fileUrl = async (lead, file) => (await call(leadPath(lead, `/files/${file}/link`), key)).url

  // Everything a lead's or client's page can do.
  const leadActions = (id) => ({
    error, // shown in pop-ups, which cover the page's own message
    orderStep: (order, step, body = {}) => save(leadPath(id, `/orders/${order}/${step}`), 'POST', body, "Couldn't update that order"),
    cancelSubscription: () => save(leadPath(id, '/cancellation'), 'POST', {}, "Couldn't cancel their subscription"),
    keepSubscription: () => save(leadPath(id, '/cancellation'), 'DELETE', undefined, "Couldn't update that request"),
    change: (changes) => changeLead(id, changes),
    makeClient: async (changes) => {
      const ok = await changeLead(id, changes)
      if (ok) go('clients', 'all', id)
      return ok
    },
    makeInvoice: (invoice, body) => save(leadPath(id, `/wave/${invoice}`), 'POST', body, "Couldn't make that invoice"),
    sendInvoice: (invoice) => save(leadPath(id, `/wave/${invoice}/send`), 'POST', {}, "Couldn't email that invoice"),
    forgetInvoice: (invoice) => save(leadPath(id, `/wave/${invoice}`), 'DELETE', undefined, "Couldn't forget that invoice"),
    // `joins`: the plan becomes another website of the client who has that account.
    link: async (planId, account, joins) => {
      if (await save(leadPath(planId, '/link'), 'POST', { account }, "Couldn't link them")) go('clients', 'all', joins ? account : planId, joins ? planId : null)
    },
    addWebsite: async (form) => {
      const added = await save(leadPath(id, '/websites'), 'POST', form, "Couldn't add that website")
      if (added) go('clients', 'all', id, added.id)
      return added && added.id
    },
    unlink: () => save(leadPath(id, '/link'), 'DELETE', undefined, "Couldn't unlink them"),
    setInvoice: (invoice, body) => save(leadPath(id, `/invoices/${invoice}`), 'PUT', body, "Couldn't update that invoice"),
    addNote: (text) => save(leadPath(id, '/notes'), 'POST', { text }, "Couldn't add that note"),
    moveProgress: (move) => save(leadPath(id, '/progress'), 'POST', move, "Couldn't update the live status"),
    deleteNote: (noteId) => save(leadPath(id, `/notes/${encodeURIComponent(noteId)}`), 'DELETE', undefined, "Couldn't delete that note"),
    createTicket,
    files: async () => (await call(leadPath(id, '/files'), key)).files,
    fileUrl: (file) => fileUrl(id, file),
    deleteFile: (file) => save(leadPath(id, `/files/${file}`), 'DELETE', undefined, "Couldn't delete that file"),
    remove: async () => {
      if (await save(leadPath(id), 'DELETE', undefined, "Couldn't delete")) go(route.page, route.section)
    },
  })

  // The same for one of a client's websites. Notes are kept on the client.
  const siteActions = (site) => ({
    ...leadActions(site.id),
    canPreview: async () => (await call(leadPath(site.id, '/preview'), key)).ok,
    pictures: async () => (await call(leadPath(site.id, '/pictures'), key)).pictures,
    // One after another, so they stay in the order they were chosen. Throws at the first one that fails.
    addPictures: async (files, onProgress) => {
      try {
        for (const [i, file] of files.entries()) {
          onProgress(i + 1)
          const id = await uploadPicture(file, (body) => call(leadPath(site.id, '/pictures'), key, { method: 'POST', body: JSON.stringify(body) }))
          await call(leadPath(site.id, `/pictures/${id}/done`), key, { method: 'POST', body: '{}' })
        }
      } finally {
        await load(key)
      }
    },
    arrangePictures: async (ids) => {
      await call(leadPath(site.id, '/pictures'), key, { method: 'PUT', body: JSON.stringify({ ids }) })
      await load(key)
    },
    addNote: leadActions(site.clientId ?? site.id).addNote,
    remove: async () => {
      if (await save(leadPath(site.id), 'DELETE', undefined, "Couldn't delete that website")) go('clients', 'all', site.clientId, ALL_SITES)
    },
    unlink: async () => {
      if (await save(leadPath(site.id, '/link'), 'DELETE', undefined, "Couldn't unlink that website")) go('clients', 'all', site.id)
    },
  })

  // Everything a ticket's page can do.
  const ticketActions = (id, leadId) => ({
    fileUrl: (file) => fileUrl(leadId, file),
    change: (changes) => save(ticketPath(id), 'PATCH', changes, "Couldn't update that ticket"),
    send: (message) => save(ticketPath(id, '/messages'), 'POST', message, "Couldn't save that message"),
    remove: async () => {
      if (await save(ticketPath(id), 'DELETE', undefined, "Couldn't delete that ticket")) go('support', route.section)
    },
  })

  async function saveSettings(next) {
    const result = await save('/api/admin/settings', 'PUT', next, "Couldn't save settings")
    if (!result) return false
    setLoadedSettings(result.settings)
    setSettings({ ...settings, ...result.settings })
    return true
  }

  // Reads the Wave connection, or chooses the business to use.
  const wave = (businessId) => call('/api/admin/wave', key, businessId ? { method: 'PUT', body: JSON.stringify({ businessId }) } : {})

  if (!leads || !tickets || !settings) {
    return key && !error ? (
      <p className="grid min-h-svh place-items-center text-muted">Loading…</p>
    ) : (
      <SignIn onSignIn={signIn} error={error} busy={busy} />
    )
  }

  const pools = { leads: poolFor('leads', leads), clients: poolFor('clients', leads), support: tickets }
  const badges = {
    leads: pools.leads.filter((l) => l.status === 'new').length,
    clients: pools.clients.filter((l) => [l, ...l.sites].some(needsYou) || notLinked(l)).length,
    support: tickets.filter((t) => t.status === 'open').length,
    chat: chats.filter((c) => c.unread).length,
  }
  badges.more = badges.chat // Chat is under More on phones
  const { page, section, id } = route
  const byId = Object.fromEntries(leads.map((l) => [l.id, l]))
  const nav = { route, go, badges, onRefresh: () => load(key), onSignOut: signOut, busy }

  let content
  if (page === 'dashboard') content = <Dashboard leads={leads} records={records} go={go} onOpen={openLead} onOpenSite={openSite} />
  else if (page === 'calendar') content = <Calendar leads={records} onOpen={openSite} />
  else if (page === 'chat') {
    content = <Chats chats={chats} leads={leads} selected={byId[id]} onSelect={(lead) => (lead ? openChat(lead) : go('chat'))} onOpenLead={openLead} adminKey={key} onChange={refreshChats} />
  } else if (page === 'settings') content = <Settings settings={settings} onSave={saveSettings} onSignOut={signOut} wave={wave} />
  else if (id) {
    const item = page === 'support' ? tickets.find((t) => t.id === id) : byId[id]
    if (!item) {
      content = (
        <div className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          That {page === 'support' ? 'ticket' : 'lead'} no longer exists.{' '}
          <button type="button" onClick={() => go(page, section)} className="font-medium text-accent">
            Back to the list
          </button>
        </div>
      )
    } else if (page === 'support') {
      content = (
        <Ticket key={item.id} ticket={item} lead={byId[item.leadId]} back={() => go('support', section)} onOpenLead={openLead} actions={ticketActions(item.id, item.leadId)} />
      )
    } else {
      content = (
        // key: a different person starts on their own Overview tab.
        <LeadDetail
          key={item.id}
          lead={item}
          leads={leads}
          page={page}
          plans={settings.plans}
          tickets={tickets.filter((t) => t.leadId === item.id)}
          onOpenTicket={openTicket}
          onOpenChat={openChat}
          back={() => go(page, section)}
          actions={leadActions(item.id)}
          actionsFor={siteActions}
          site={route.site}
          sections={sections}
          onSelectSite={(site) => go(page, section, item.id, site)}
        />
      )
    }
  } else if (page === 'support') {
    content = (
      <Support
        leads={leads}
        tickets={tickets}
        plans={settings.plans}
        section={section}
        go={go}
        onCreate={createTicket}
        onOpenTicket={openTicket}
        onOpen={openLead}
      />
    )
  } else content = <LeadList key={page} page={page} section={section} leads={leads} go={go} plans={settings.plans} sections={sections} onAddLead={addLead} />

  return (
    <div className="min-h-svh">
      <Sidebar {...nav} pools={pools} sections={sections} saveSections={saveSections} />
      <MobileNav {...nav} />
      <main className="px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:px-8 lg:ml-64 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl">
          {error && (
            <p role="alert" className="mb-6 flex items-start justify-between gap-4 rounded-xl border border-red-400/30 bg-red-400/5 px-4 py-3 text-sm text-red-400">
              {error}
              <button type="button" onClick={() => setError('')} className="font-medium underline-offset-2 hover:underline">
                Dismiss
              </button>
            </p>
          )}
          {content}
        </div>
      </main>
    </div>
  )
}
