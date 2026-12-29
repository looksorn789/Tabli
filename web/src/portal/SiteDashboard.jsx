import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, CalendarDays, Check, CheckCircle2, ChevronRight, CircleDot, CreditCard, House, LifeBuoy, PencilLine, Plus, Receipt, X } from 'lucide-react'
import { MAX_TOTAL, fileSize } from '../../../api/src/limits.js'
import { PROGRESS_STAGES, invoiceTotals, money, updatesUsed, when } from '../admin/shared.js'
import { SiteScreen } from '../components/SitePreview.jsx'
import { useSettings } from '../useSettings.js'
import { Activity, DONE } from './activity.jsx'
import Drive from './Drive.jsx'
import { FilePicker, useUploads } from './files.jsx'
import { Tile, TileTop, tile } from './Tile.jsx'
import { AccountMenu, NeedsBell } from './Menus.jsx'
import Subscription from './Subscription.jsx'
import { addressOf, asDate, nextMonthly, ofSite, screenOf, stageOfSite, statusOfSite, typeOfSite } from './site.jsx'
import { Card, Problem, field, label, primary, quiet, useTask } from './ui.jsx'

// One website's page. Overview: how it's doing at a glance, then what happened lately and requests. Files and the subscription
// have their own parts, as each website has its own plan, invoices and cancellation.

const isLaunched = (client) => Boolean(client.launchedOn) || client.siteStatus === 'live'

function EditForm({ data, save, go }) {
  const { client, siteTickets: tickets } = data
  const launched = isLaunched(client)
  const uploads = useUploads(client.id)
  const { busy, error, run } = useTask()
  const [sent, setSent] = useState(null)
  const allowance = useSettings()?.plans.find((p) => p.name === client.plan)?.updatesPerMonth
  const used = updatesUsed(tickets, tickets[0]?.leadId)

  if (sent) {
    return (
      <Card>
        <p role="status" className="flex items-center gap-3 text-lg font-semibold">
          <CheckCircle2 className="size-6 text-emerald-500" /> Got it, thanks!
        </p>
        <p className="mt-2 text-muted">We’ll reply in Support when it’s done, or if we have a question.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => setSent(null)} className={primary}>
            Send something else
          </button>
          <button type="button" onClick={() => go('support', sent.id)} className="h-11 px-3 text-[15px] font-medium text-accent hover:underline">
            See your request
          </button>
        </div>
      </Card>
    )
  }
  return (
    <Card title={launched ? 'Request a change' : 'Send us your content'}>
      <p className="-mt-2 mb-5 text-[15px] text-muted">
        {launched
          ? 'Tell us what to change and add any files. We’ll update your website for you.'
          : 'Send your logo, photos and text for the website we’re building.'}
        {launched && allowance !== undefined && (
          <span className="mt-1 block">
            {used} of {allowance} content update{allowance === 1 ? '' : 's'} used this month.
            {used >= allowance && ' We’ll check with you about cost before doing extra work.'}
          </span>
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const { page, text } = Object.fromEntries(new FormData(e.currentTarget))
          run(async () => {
            if (!text.trim() && !uploads.ids.length) throw new Error('Describe the change, or add files.')
            const next = await save('/edits', 'POST', { page, text, files: uploads.ids })
            uploads.clear()
            setSent(next.tickets[0])
          })
        }}
        className="flex flex-col gap-4"
      >
        <label className={label}>
          <span>
            Which page? <span className="font-normal text-muted">(optional)</span>
          </span>
          <input name="page" maxLength={100} placeholder="Home, Menu, Contact…" className={field} />
        </label>
        <label className={label}>
          {launched ? 'What should change?' : 'Your text, or notes about the files'}
          <textarea name="text" maxLength={4000} rows={5} placeholder={launched ? 'Change “Open until 9” to “Open until 10”…' : 'About us, services, opening hours…'} className={`${field} resize-y`} />
        </label>
        <FilePicker uploads={uploads} />
        <Problem>{error}</Problem>
        <button type="submit" disabled={busy || uploads.busy} className={`${primary} self-start`}>
          {busy ? 'Sending…' : uploads.busy ? 'Uploading…' : 'Send'}
        </button>
      </form>
    </Card>
  )
}

function RequestDialog({ onClose, ...form }) {
  const ref = useRef(null)
  useEffect(() => ref.current.showModal(), [])
  return (
    <dialog ref={ref} onClose={onClose} aria-label="Send a request" className="m-auto max-h-[94svh] w-[min(94vw,40rem)] overflow-y-auto rounded-3xl bg-transparent p-0 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
      <div className="relative">
        <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="absolute top-4 right-4 z-10 grid size-10 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
          <X className="size-5" />
        </button>
        <EditForm {...form} />
      </div>
    </dialog>
  )
}

// ---- At a glance ----

function Usage({ title, used, of, share }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{title}</p>
      <p className="mt-1 flex items-baseline justify-between gap-3">
        <span className="font-semibold">{used}</span>
        <span className="text-sm text-muted">{of}</span>
      </p>
      <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-fg/10">
        <span className={`block h-full rounded-full ${share >= 1 ? 'bg-amber-400' : 'bg-accent'}`} style={{ width: `${Math.min(1, share) * 100}%` }} />
      </span>
    </div>
  )
}

function Glance({ data }) {
  const { client, siteTickets } = data
  const spaceUsed = data.files.reduce((sum, f) => sum + f.size, 0) // all their websites share it
  const plan = useSettings()?.plans.find((p) => p.name === client.plan)
  const active = client.status === 'won'
  const live = active && client.siteStatus === 'live'
  const stage = stageOfSite(client)
  const { overdue, unpaid } = invoiceTotals(client)
  const next = active && client.monthlyFee != null && nextMonthly(client)
  const open = siteTickets.filter((t) => t.status !== 'closed')
  const waiting = open.filter((t) => t.status === 'waiting').length
  const allowance = plan?.updatesPerMonth
  const used = updatesUsed(siteTickets, siteTickets[0]?.leadId)
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.35fr_1fr_1fr_1fr] xl:grid-rows-2">
      <div className="relative min-h-56 overflow-hidden rounded-2xl border border-line bg-surface sm:row-span-2">
        <div className="absolute inset-0">
          <SiteScreen fill {...screenOf(client)} browse />
        </div>
      </div>
      <Tile
        icon={live ? CheckCircle2 : CircleDot}
        color={live ? 'text-emerald-500' : 'text-sky-400'}
        title="Status"
        value={statusOfSite(client)?.label ?? 'Getting started'}
        note={live ? 'Anyone can visit your website' : active && stage ? stage.label : active ? 'We’ll show our progress here' : 'Your subscription has ended'}
      />
      <Tile
        icon={CalendarDays}
        color="text-violet-400"
        title="Launch"
        value={client.launchedOn ? asDate(client.launchedOn) : client.estimatedLaunch ? asDate(client.estimatedLaunch) : 'Not set yet'}
        note={client.launchedOn ? 'The day it went live' : client.estimatedLaunch ? 'Estimated launch' : 'We’ll agree on a date with you'}
      />
      <a href={`#website/${client.id}/subscription`} className={`group flex flex-col outline-none hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent sm:col-span-2 xl:col-span-1 xl:col-start-4 xl:row-span-2 xl:row-start-1 ${tile}`}>
        <TileTop icon={CreditCard} color="text-accent">
          Plan
        </TileTop>
        <span className="mt-4 text-xl font-semibold tracking-tight">{client.plan || 'Not set'}</span>
        <span className="mt-1 text-sm text-muted">
          {!active ? 'Ended' : client.cancelRequest ? `Ends after ${asDate(client.cancelRequest.endsOn)}` : client.monthlyFee != null ? `${money(client.monthlyFee)} a month` : 'Active'}
        </span>
        <span className="mt-auto flex flex-col gap-4 pt-5">
          {active && allowance !== undefined && <Usage title="Content updates" used={`${used} used`} of={`${allowance} a month`} share={allowance ? used / allowance : 1} />}
          <Usage title="File space" used={spaceUsed ? fileSize(spaceUsed) : 'Empty'} of={`${fileSize(MAX_TOTAL).replace('.0', '')}${data.websites.length > 1 ? ' for all websites' : ''}`} share={spaceUsed / MAX_TOTAL} />
        </span>
      </a>
      <Tile
        href={`#website/${client.id}/subscription`}
        icon={Receipt}
        color={overdue ? 'text-amber-400' : 'text-emerald-500'}
        title="Payments"
        value={overdue ? `${money(overdue)} overdue` : unpaid ? `${money(unpaid)} due` : 'Up to date'}
        note={overdue || unpaid ? 'See how to pay' : next ? `Next invoice ${asDate(next)}` : active && !client.launchedOn ? 'Monthly billing starts at launch' : 'Nothing to pay'}
        tone={overdue ? 'text-amber-400' : undefined}
      />
      <Tile
        href="#support"
        icon={LifeBuoy}
        color={waiting ? 'text-accent' : 'text-sky-400'}
        title="Support"
        value={open.length ? `${open.length} open` : 'All done'}
        note={waiting ? `${waiting} waiting for your reply` : open.length ? 'With our team' : 'No open requests'}
        tone={waiting ? 'text-accent' : undefined}
      />
    </div>
  )
}

// ---- Its steps, while we're making it ----

function Progress({ client }) {
  const current = client.progress.at(-1)
  const at = PROGRESS_STAGES.findIndex((s) => s.id === current?.stage)
  return (
    <Card title="Website progress">
      <ol className="flex flex-col">
        {PROGRESS_STAGES.map((s, i) => {
          const done = i < at || (i === at && s.id === 'live')
          const now = i === at
          return (
            <li key={s.id} aria-current={now ? 'step' : undefined} className="relative flex gap-4 pb-5 last:pb-0">
              {i < PROGRESS_STAGES.length - 1 && (
                <span aria-hidden="true" className={`absolute top-7 left-[13px] h-[calc(100%-1.75rem)] w-0.5 ${i < at ? 'bg-emerald-400/60' : 'bg-line'}`} />
              )}
              <span
                className={`relative grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                  done ? 'bg-emerald-400/20 text-emerald-400' : now ? 'bg-violet-600 text-white ring-4 ring-accent/20' : 'border-2 border-line text-muted'
                }`}
              >
                {done ? <Check className="size-4" strokeWidth={3} aria-label="Done" /> : i + 1}
              </span>
              <div className="pt-0.5">
                <p className={`font-medium ${now || done ? '' : 'text-muted'}`}>{s.label}</p>
                {now && (
                  <p className="mt-1 text-[15px] text-muted">
                    {current.note || s.client} <span className="whitespace-nowrap">Updated {when.format(new Date(current.at))}.</span>
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

export default function SiteDashboard({ data, go, save, section, path, uploader, logOut }) {
  const { client } = data
  const { files } = ofSite(data, client)
  // The dashboard's button leads to .../request.
  const [asking, setAsking] = useState(section === 'request')
  useEffect(() => {
    if (section === 'request') setAsking(true)
  }, [section])
  const active = client.status === 'won'
  const extra = section === 'files' || section === 'subscription' ? 'max-sm:hidden' : '' // phones have no room for these on every tab
  const address = addressOf(client)
  const type = typeOfSite(client)
  const requests = data.siteTickets.filter((t) => t.kind === 'update' || t.kind === 'content')
  const ask = isLaunched(client) ? 'Request a change' : 'Send content'
  const add = active && (
    <button type="button" onClick={() => setAsking(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium transition hover:border-accent/50 hover:text-accent">
      <Plus className="size-4" /> Add
    </button>
  )
  return (
    <div className="flex flex-col gap-6">
      <div className="-mb-3 flex items-center justify-between gap-4">
        <nav aria-label="Where you are" className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted">
          <a href="#overview" aria-label="Overview" className="hover:text-fg">
            <House className="size-[18px]" />
          </a>
          {[
            [data.websites.length > 1 ? 'My Websites' : 'My Website', '#website'],
            [client.siteName, `#website/${client.id}`],
            ...(section === 'files' ? [['Files']] : section === 'subscription' ? [['Subscription']] : []),
          ].map(([name, href], i, all) => (
            <span key={name} className="flex min-w-0 items-center gap-2">
              <ChevronRight className="size-4 shrink-0" />
              {i < all.length - 1 ? (
                <a href={href} className="truncate hover:text-fg">
                  {name}
                </a>
              ) : (
                <span aria-current="page" className="truncate font-medium text-fg">
                  {name}
                </span>
              )}
            </span>
          ))}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <NeedsBell data={data} />
          <AccountMenu data={data} logOut={logOut} />
        </div>
      </div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="mt-1 text-3xl font-semibold tracking-tight break-words">{client.siteName}</h1>
          <p className={`mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-muted ${extra}`}>
            {address && (
              <a href={`https://${address}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-accent underline underline-offset-4">
                {address} <ArrowUpRight className="size-4 shrink-0" />
              </a>
            )}
            {[type, active && 'Hosted by Tabli'].filter(Boolean).map((fact, i) => (
              <span key={fact}>
                {(address || i > 0) && <span aria-hidden="true" className="mr-2.5">•</span>}
                {fact}
              </span>
            ))}
          </p>
        </div>
        <div className={`flex flex-wrap gap-3 ${extra}`}>
          {address && (
            <a href={`https://${address}`} target="_blank" rel="noopener noreferrer" className={quiet}>
              Visit website <ArrowUpRight className="size-4" />
            </a>
          )}
          {active && (
            <button type="button" onClick={() => setAsking(true)} className={primary}>
              <PencilLine className="size-4" /> {ask}
            </button>
          )}
        </div>
      </header>

      {!active && <p className="rounded-2xl border border-line bg-surface p-5">Your subscription has ended, so you can’t send new changes. You can still download your files.</p>}
      <nav aria-label={client.siteName} className="flex gap-6 border-b border-line">
        {[
          ['Overview', `#website/${client.id}`, section !== 'files' && section !== 'subscription'],
          ['Files', `#website/${client.id}/files`, section === 'files'],
          ['My Subscription', `#website/${client.id}/subscription`, section === 'subscription'],
        ].map(([name, href, here]) => (
          <a key={name} href={href} aria-current={here ? 'page' : undefined} className={`-mb-px flex items-center gap-2 border-b-2 py-3 text-[15px] font-medium transition ${here ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}>
            {name}
            {name === 'Files' && files.length > 0 && <span className="rounded-full bg-fg/10 px-2 text-xs leading-5 text-muted">{files.length}</span>}
          </a>
        ))}
      </nav>
      {section === 'files' ? <Drive data={data} save={save} uploader={uploader} path={path} /> : section === 'subscription' ? <Subscription data={data} save={save} /> : <Glance data={data} />}
      <div className={section === 'files' || section === 'subscription' ? 'hidden' : 'grid items-start gap-6 lg:grid-cols-2'}>
        <div className="flex min-w-0 flex-col gap-6">
          {active && client.siteStatus !== 'live' && <Progress client={client} />}
          <Activity data={data} site={client} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Your requests" action={add}>
            {requests.length ? (
              <ul>
                {requests.slice(0, 5).map((t) => (
                  <li key={t.id} className="border-b border-line last:border-0">
                    <a href={`#support/${t.id}`} className="flex items-center gap-3 py-3 hover:text-accent">
                      <span className="min-w-0 flex-1 truncate font-medium">{t.subject}</span>
                      <span className={`shrink-0 text-sm ${t.status === 'waiting' ? 'text-accent' : 'text-muted'}`}>{DONE[t.status]}</span>
                      <ChevronRight className="size-5 shrink-0 text-muted" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{isLaunched(client) ? 'Changes you ask for show up here.' : 'Content you send us shows up here.'}</p>
            )}
          </Card>
        </div>
      </div>
      {asking && active && (
        <RequestDialog
          data={data}
          save={save}
          go={go}
          onClose={() => {
            setAsking(false)
            // So the same button works again. Not if they just left for their new request.
            if (location.hash.endsWith('/request')) location.hash = `website/${client.id}`
          }}
        />
      )}
    </div>
  )
}
