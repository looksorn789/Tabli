import { useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronRight, Download, Trash2 } from 'lucide-react'
import { fileSize } from '../../../api/src/limits.js'
import { day, updatesUsed, when } from '../admin/shared.js'
import { useSettings } from '../useSettings.js'
import { FilePicker, download, useUploads } from './files.jsx'
import { Card, Problem, field, label, primary, useTask } from './ui.jsx'

const isLaunched = (client) => Boolean(client.launchedOn) || client.siteStatus === 'live'

function EditForm({ data, save, go }) {
  const { client, siteTickets: tickets } = data
  const launched = isLaunched(client)
  const uploads = useUploads()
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

function Files({ files, save }) {
  const { error, run } = useTask()
  return (
    <Card title="Your files">
      {files.length ? (
        <ul>
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 border-b border-line py-2.5 last:border-0">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{f.name}</span>
                <span className="text-sm text-muted">
                  {fileSize(f.size)} · {day.format(new Date(f.at))}
                </span>
              </span>
              <button type="button" onClick={() => download(f.id)} aria-label={`Download ${f.name}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
                <Download className="size-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => confirm(`Delete ${f.name}? We won’t be able to use it any more.`) && run(() => save(`/files/${f.id}`, 'DELETE'))}
                aria-label={`Delete ${f.name}`}
                className="grid size-10 place-items-center rounded-lg text-muted hover:bg-red-400/10 hover:text-red-400"
              >
                <Trash2 className="size-[18px]" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Files you send us show up here.</p>
      )}
      <Problem>{error}</Problem>
    </Card>
  )
}

const DONE = { open: 'With our team', waiting: 'Waiting for you', closed: 'Done' }

export default function Website({ data, go, save }) {
  const { client, files } = data
  const requests = data.siteTickets.filter((t) => t.kind === 'update' || t.kind === 'content')
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">My Website</h1>
        {client.domain && (
          <a href={`https://${client.domain}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-accent hover:underline">
            {client.domain}
          </a>
        )}
      </div>
      {client.status === 'signup' && (
        <Card>
          <h2 className="text-xl font-semibold tracking-tight">This opens when your plan starts</h2>
          <p className="mt-2 text-muted">You’ll send us your logo, photos and text here, and ask for changes once your website is live.</p>
          <button type="button" onClick={() => go('subscription')} className={`mt-5 ${primary}`}>
            {data.client.orders.some((o) => o.status.startsWith('awaiting')) ? 'View your order' : 'See plans'} <ArrowRight className="size-4" />
          </button>
        </Card>
      )}
      {client.status === 'cancelled' && <p className="rounded-2xl border border-line bg-surface p-5">Your subscription has ended, so you can’t send new changes. You can still download your files.</p>}
      {client.status !== 'signup' && (
        <div className="grid items-start gap-6 md:grid-cols-[1.4fr_1fr]">
          {client.status === 'won' && <EditForm data={data} save={save} go={go} />}
          <div className="flex flex-col gap-6">
            <Files files={files} save={save} />
            {requests.length > 0 && (
              <Card title="Your requests">
                <ul>
                  {requests.slice(0, 8).map((t) => (
                    <li key={t.id} className="border-b border-line last:border-0">
                      <a href={`#support/${t.id}`} className="flex items-center gap-3 py-3 hover:text-accent">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{t.subject}</span>
                          <span className="block text-sm text-muted">
                            {DONE[t.status]} · {when.format(new Date(t.updatedAt))}
                          </span>
                        </span>
                        <ChevronRight className="size-5 shrink-0 text-muted" />
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
