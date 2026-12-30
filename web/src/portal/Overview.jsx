import { useState } from 'react'
import { Activity as Pulse, ArrowRight, Check, ChevronRight, CircleCheck, Clock, ExternalLink, FileUp, Gem, Globe, LifeBuoy, MessageCircle, PencilLine, Zap } from 'lucide-react'
import { PROGRESS_STAGES, day, money, openOrder, today } from '../admin/shared.js'
import SitePreview from '../components/SitePreview.jsx'
import { activityOf } from './activity.jsx'
import { Glow, LaptopArt, Rocket } from './art.jsx'
import { AccountMenu, NeedsBell } from './Menus.jsx'
import { isLive, isMaking, needsOf, owedOn } from './needs.js'
import SitePicker from './SitePicker.jsx'
import { addressOf, asDate, nextMonthly, screenOf, stageOfSite, statusOfSite } from './site.jsx'
import { Heading, box, primary } from './ui.jsx'
import WhichWebsite from './WhichWebsite.jsx'

// The dashboard, about one website at a time. With several, the cards on top choose which, and say what waits on each.

const more = 'group inline-flex items-center gap-2 text-[15px] font-medium text-accent outline-none hover:underline focus-visible:underline'
const Go = () => <ArrowRight className="size-4 transition group-hover:translate-x-1" />

const LAST = PROGRESS_STAGES.length - 1
const stepOf = (site) => (isLive(site) ? LAST : PROGRESS_STAGES.findIndex((s) => s.id === stageOfSite(site)?.id))
const percentOf = (site) => Math.round(((stepOf(site) + 1) / PROGRESS_STAGES.length) * 100)
const aboutSite = (site) => (isMaking(site) ? `In progress · ${percentOf(site)}%` : statusOfSite(site)?.label)

// ---- How far along it is ----

function Hero({ site }) {
  const live = isLive(site)
  const making = isMaking(site)
  const at = stepOf(site)
  const address = addressOf(site)
  const percent = percentOf(site)
  const label = live ? 'Live' : making ? (at < 0 ? 'Not started yet' : PROGRESS_STAGES[at].label) : statusOfSite(site)?.label
  return (
    <section aria-labelledby="site-name" className={`${box} grid md:grid-cols-[1fr_1.15fr]`}>
      <Glow className="-top-40 left-[28%] hidden size-72 md:block" />
      <Glow className="-top-24 -right-20 size-56" />
      <div className="relative flex flex-col items-start p-5 sm:p-6">
        <p className="inline-flex items-center gap-2.5 rounded-xl border border-accent/30 bg-accent/15 px-3 py-1.5 text-sm font-medium">
          <span className={`size-3 rounded-full ${live ? 'bg-emerald-500' : making ? 'bg-accent' : 'bg-amber-400'}`} /> {label}
        </p>
        <h2 id="site-name" className="mt-4 max-w-full text-lg font-semibold break-words">
          {site.siteName}
        </h2>
        {making ? (
          <>
            <p className="text-5xl font-bold tracking-tight sm:text-6xl">{percent}%</p>
            <span role="progressbar" aria-label="Website progress" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-3 block h-3 w-full max-w-md overflow-hidden rounded-full bg-fg/10">
              <span className="block h-full rounded-full bg-gradient-to-r from-violet-600 to-violet-400" style={{ width: `${percent}%` }} />
            </span>
          </>
        ) : (
          <p className="mt-1 text-4xl font-bold tracking-tight sm:text-5xl">{live ? 'It’s live!' : site.status === 'cancelled' ? 'Subscription ended' : 'Not online now'}</p>
        )}
        <p className="mt-4 flex items-center gap-2 text-[15px] text-muted">
          <Clock className="size-[18px] shrink-0" />
          {site.launchedOn ? `Launched ${asDate(site.launchedOn)}` : making && site.estimatedLaunch ? `Estimated launch: ${asDate(site.estimatedLaunch)}` : making ? 'No launch date yet' : live ? 'Anyone can visit it' : 'Contact us to bring it back'}
        </p>
        <div className="mt-auto pt-6">
          <a href={`#website/${site.id}`} className="group inline-flex h-11 items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-5 text-[15px] font-medium outline-none transition hover:bg-accent/20 focus-visible:ring-2 focus-visible:ring-accent">
            {making ? 'View Project Details' : 'View Details'} <Go />
          </a>
        </div>
      </div>
      <div className="relative h-56 px-5 sm:h-72 md:h-80 md:pt-6 md:pr-6 md:pl-0">
        <SitePreview {...screenOf(site)} slides />
        {address && (
          <a href={`https://${address}`} target="_blank" rel="noopener noreferrer" className="absolute right-4 bottom-4 inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-black/80 px-4 text-[15px] font-medium text-white outline-none backdrop-blur transition hover:bg-black focus-visible:ring-2 focus-visible:ring-accent">
            <ExternalLink className="size-4" /> {live ? 'Visit Website' : 'Live Preview'}
          </a>
        )}
      </div>
    </section>
  )
}

// ---- What we need from them ----

function NextStep({ site, needs }) {
  const [next, ...others] = needs
  const order = openOrder(site)
  const idle = isLive(site)
    ? 'Your website is up and running. Want something changed? Just ask.'
    : isMaking(site)
      ? order
        ? 'We got your order and are preparing your invoice.'
        : stageOfSite(site)?.client || 'We’ll show our progress here soon.'
      : 'Contact us if you’d like it back online.'
  const Icon = next?.icon ?? Check
  return (
    <section aria-labelledby="next-step" className={`${box} flex flex-col p-5 sm:p-6`}>
      <div id="next-step">
        <Heading icon={CircleCheck}>Next Step</Heading>
      </div>
      <p className="mt-6 flex items-center gap-3 text-lg font-semibold">
        <span className={`grid size-9 shrink-0 place-items-center rounded-full text-white ${next?.urgent ? 'bg-amber-500' : next ? 'bg-violet-600' : 'bg-emerald-600'}`}>
          <Icon className="size-[18px]" />
        </span>
        {next?.text ?? 'Nothing needed from you'}
      </p>
      <p className="mt-3 text-muted">{next?.note ?? idle}</p>
      {others.length > 0 && (
        <ul className="mt-3 max-h-28 overflow-y-auto text-[15px]">
          {others.map((n) => (
            <li key={`${n.href} ${n.text}`}>
              <a href={n.href} className="flex items-center gap-2 py-1.5 font-medium outline-none hover:text-accent focus-visible:text-accent">
                <span className="size-1.5 shrink-0 rounded-full bg-accent" />
                <span className="truncate">{n.text}</span>
                <ChevronRight className="ml-auto size-4 shrink-0 text-muted" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {next && (
        <div className="mt-auto pt-5">
          <a href={next.href} className={`group w-full ${primary}`}>
            {next.button} <Go />
          </a>
        </div>
      )}
    </section>
  )
}

// ---- Plan, activity, and a word on how it's going ----

function Plan({ site }) {
  const order = openOrder(site)
  const active = site.status === 'won'
  const { total, late } = site.status === 'signup' ? {} : owedOn(site)
  const next = active && site.monthlyFee != null && nextMonthly(site)
  return (
    <section className={`${box} flex flex-col p-5 sm:p-6`}>
      <Glow className="top-6 -right-16 size-44" />
      <Glow className="-top-14 -right-10 size-36" />
      <Heading icon={Gem}>Your Plan</Heading>
      <div className="relative sm:pl-13">
        <p className="mt-3 text-2xl font-semibold tracking-tight">{site.plan || order?.plan || 'No plan yet'}</p>
        {site.monthlyFee != null && active && (
          <p className="mt-1 text-3xl font-semibold tracking-tight">
            {money(site.monthlyFee)} <span className="text-base font-normal text-muted">/ month</span>
          </p>
        )}
        <p className={`mt-2 text-[15px] ${late ? 'text-amber-400' : 'text-muted'}`}>
          {late
            ? `${money(late)} overdue`
            : total
              ? `${money(total)} to pay now`
              : site.cancelRequest
                ? `Ends after ${asDate(site.cancelRequest.endsOn)}`
                : next
                  ? `Next billing: ${asDate(next)}`
                  : active
                    ? 'Monthly billing starts at launch'
                    : order
                      ? 'Ordered'
                      : site.status === 'cancelled'
                        ? 'Your subscription has ended'
                        : 'Pick one to get started'}
        </p>
      </div>
      <div className="relative mt-auto pt-4 text-right">
        <a href={`#website/${site.id}/subscription`} className={more}>
          {site.status === 'signup' && !order ? 'See Plans' : 'View Billing'} <Go />
        </a>
      </div>
    </section>
  )
}

const ago = (iso) => {
  const minutes = Math.floor((Date.now() - new Date(iso)) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 60 / 24)}d ago`
  return day.format(new Date(iso))
}

function Recent({ data, site }) {
  const list = activityOf(data, site)
  return (
    <section className={`${box} p-5 sm:p-6`}>
      <div className="flex items-center justify-between gap-4">
        <Heading icon={Pulse}>Recent Activity</Heading>
        <a href={`#website/${site.id}`} className={more}>
          View all <Go />
        </a>
      </div>
      <ul className="mt-4 flex flex-col gap-3">
        {list.slice(0, 4).map(({ id, icon: Icon, color, title, at }) => (
          <li key={id} className="flex items-center gap-3">
            <span className={`grid size-8 shrink-0 place-items-center rounded-full text-white ${color}`}>
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1 truncate">{title}</span>
            <time dateTime={at} className="shrink-0 text-sm text-muted">
              {ago(at)}
            </time>
          </li>
        ))}
        {!list.length && <li className="text-muted">Progress, requests and files show up here.</li>}
      </ul>
    </section>
  )
}

function Banner({ site, needs }) {
  const late = site.estimatedLaunch && site.estimatedLaunch < today()
  const [title, text] = isLive(site)
    ? [`${site.siteName} is live!`, 'Share it with your customers.']
    : !isMaking(site)
      ? ['Want your website back?', 'Send us a message and we’ll help.']
      : site.status === 'signup'
        ? ['Let’s build your website!', 'We start once your plan is paid.']
        : needs.some((n) => n.href.endsWith('/request'))
          ? ['We’re ready when you are!', 'See your next step to keep things moving.']
          : late
            ? ['We’re working on your website', 'Message us any time to ask how it’s going.']
            : ['Your website is on track!', 'Follow every step right here.']
  return (
    <section className="relative flex min-h-44 items-center gap-6 overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 via-violet-700 to-violet-950 p-6 text-white md:col-span-2 xl:col-span-1">
      <span aria-hidden="true" className="absolute -right-10 -bottom-24 size-44 rounded-full bg-violet-400/50" />
      <span aria-hidden="true" className="absolute right-16 -bottom-32 size-52 rounded-full border border-white/10 bg-white/5" />
      <Rocket className="relative w-20 shrink-0 sm:w-24" />
      <div className="relative min-w-0">
        <h2 className="text-xl font-semibold tracking-tight break-words sm:text-2xl">{title}</h2>
        <p className="mt-1 text-white/85">{text}</p>
      </div>
    </section>
  )
}

// ---- Its steps ----

function Checklist({ site }) {
  const at = stepOf(site)
  const live = isLive(site)
  const left = LAST - at
  // A step was done when we moved on to a later one.
  const doneOn = (i) => site.progress.find((p) => PROGRESS_STAGES.findIndex((s) => s.id === p.stage) > i)?.at
  const [title, text] = live
    ? ['All done!', 'Your website is live.']
    : at < 0
      ? ['Here’s the plan', 'We’ll check off each step as we go.']
      : left <= 2
        ? ['You’re almost there!', left === 1 ? 'Launch is the only step left.' : 'Your review is the next step.']
        : [`${left} steps to go`, stageOfSite(site).client]
  return (
    <section className={`${box} p-5 sm:p-6`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Heading icon={Globe}>Your Website Checklist</Heading>
          <p className="text-[15px] text-muted sm:-mt-1.5 sm:pl-13">Track your progress and see what’s next.</p>
        </div>
        <a href={`#website/${site.id}`} className={`shrink-0 pt-2 ${more}`}>
          View all <Go />
        </a>
      </div>
      <div className="mt-6 grid items-center gap-6 sm:pl-13 md:grid-cols-[1fr_1.1fr]">
        <ol>
          {PROGRESS_STAGES.map((s, i) => {
            const done = live || i < at
            const now = !done && i === at
            const on = done && doneOn(i)
            return (
              <li key={s.id} aria-current={now ? 'step' : undefined} className="relative flex gap-4 pb-4 last:pb-0">
                {i < LAST && <span aria-hidden="true" className={`absolute top-7 bottom-0 left-[13px] w-0.5 ${done ? 'bg-emerald-600/60' : 'bg-line'}`} />}
                <span className={`relative grid size-7 shrink-0 place-items-center rounded-full ${done ? 'bg-emerald-600 text-white' : now ? 'bg-violet-600 ring-4 ring-accent/20' : 'border-2 border-line'}`}>
                  {done ? <Check className="size-4" strokeWidth={3} /> : <span className={`rounded-full ${now ? 'size-2.5 bg-white' : 'size-1.5 bg-muted'}`} />}
                </span>
                <span className="-mt-0.5">
                  <span className="block text-[15px] font-medium">{s.label}</span>
                  <span className={`block text-sm ${now ? 'text-accent' : 'text-muted'}`}>
                    {done ? `Completed${on ? ` • ${day.format(new Date(on))}` : ''}` : now ? 'In progress' : i === LAST && site.estimatedLaunch ? `Estimated ${asDate(site.estimatedLaunch)}` : 'Pending'}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>
        <div className="hidden flex-col items-center md:flex">
          <LaptopArt className="w-full max-w-sm" />
          <div className="relative -mt-2 w-full max-w-72 rounded-2xl border border-accent/30 bg-surface-2/80 px-5 py-4 text-center">
            <p className="font-semibold">{title}</p>
            <p className="mt-0.5 text-sm text-muted">{text}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

// ---- Quick actions ----

function QuickActions({ data, site }) {
  const [asking, setAsking] = useState(null) // the action we're asking "which website?" for
  // Files and changes are for active websites. We ask which one, unless it can only be the one they're looking at.
  const active = data.websites.filter((w) => w.status === 'won')
  const ask = active.some((w) => w.id !== site.id)
  const launched = active.filter((w) => isLive(w) || w.launchedOn).length
  const to = (section) => (ask ? { hrefOf: (w) => `#website/${w.id}/${section}` } : { href: `#website/${site.id}/${section}` })
  const actions = [
    ...(active.length
      ? [
          { icon: FileUp, title: 'Upload Files', text: 'Add photos, a menu or whole folders', ...to('files') },
          launched
            ? { icon: PencilLine, title: 'Request a Change', text: launched < active.length ? 'Send updates or new content' : 'Tell us what to update', ...to('request') }
            : { icon: PencilLine, title: 'Send Content', text: 'Text and details for your pages', ...to('request') },
        ]
      : []),
    { icon: MessageCircle, title: 'Send a Message', text: data.chatUnread ? 'You have a new message' : 'Chat with our team', href: '#chat', dot: data.chatUnread },
    { icon: LifeBuoy, title: 'Open a Support Ticket', text: 'Get help with any issue', href: '#support/new' },
  ]
  return (
    <section aria-label="Quick actions" className={`${box} p-5 sm:p-6`}>
      <Heading icon={Zap}>Quick Actions</Heading>
      <ul className="mt-5 flex flex-col gap-3">
        {actions.map((action) => {
          const { icon: Icon, title, text, href, dot } = action
          const Item = href ? 'a' : 'button'
          return (
            <li key={title}>
              <Item
                {...(href ? { href } : { type: 'button', 'aria-haspopup': 'dialog', onClick: () => setAsking(action) })}
                className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-surface-2/50 p-3.5 text-left outline-none transition hover:border-accent/50 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-fg/[0.06] transition group-hover:bg-violet-600 group-hover:text-white">
                  <Icon className="size-5" />
                  {dot && <span className="absolute top-0 right-0 size-3 rounded-full bg-red-500" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted">{text}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
              </Item>
            </li>
          )
        })}
      </ul>
      {asking && <WhichWebsite title={asking.title} websites={active} about={aboutSite} hrefOf={asking.hrefOf} onClose={() => setAsking(null)} />}
    </section>
  )
}

export default function Overview({ data, id, logOut }) {
  const { account, client, websites } = data
  const needing = (w) => needsOf(data, w)
  // Starts on the one that needs them most. Kept, so it doesn't jump to another one while they're looking.
  const [first] = useState(() => {
    const rank = (w) => (needing(w).some((n) => n.urgent) ? 0 : needing(w).length ? 1 : isMaking(w) ? 2 : isLive(w) ? 3 : 4)
    return websites.toSorted((a, b) => rank(a) - rank(b))[0].id
  })
  const site = websites.find((w) => w.id === id) ?? websites.find((w) => w.id === first) ?? websites[0]
  const needs = needing(site)
  const steps = isMaking(site) || isLive(site)
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Welcome back, {account.firstName || client.name} <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-1 text-muted">Here’s the latest on {websites.length > 1 ? 'your websites' : 'your website'}.</p>
        </div>
        <div className="hidden items-center gap-3 lg:flex">
          <NeedsBell data={data} />
          <AccountMenu data={data} logOut={logOut} />
        </div>
      </div>
      <SitePicker websites={websites} current={site} about={aboutSite} count={(w) => needing(w).length} />
      <div key={site.id} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_20rem]">
          <Hero site={site} />
          <NextStep site={site} needs={needs} />
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-[1fr_1.2fr_1.4fr]">
          <Plan site={site} />
          <Recent data={data} site={site} />
          <Banner site={site} needs={needs} />
        </div>
        <div className={`grid grid-cols-1 gap-5 ${steps ? 'xl:grid-cols-[1.9fr_1fr]' : ''}`}>
          {steps && <Checklist site={site} />}
          <QuickActions data={data} site={site} />
        </div>
      </div>
    </div>
  )
}
