import { useState } from 'react'
import { Check, MessagesSquare, TriangleAlert } from 'lucide-react'
import { REVIEW_DAYS, billingStart } from '../../../api/src/billing.js'
import { PROGRESS_STAGES, stageOf, when } from './shared.js'

const field = 'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[15px] text-fg outline-none focus:border-accent'

// Where a client's project is. Clients with an account see it in their portal.
// `onMove({ stage, note })` saves a move and returns true on success.
// `buildFeePaid`: the build fee is paid up front, so moving past "Getting started" without it asks first.
export default function LiveStatus({ lead, buildFeePaid, onMove, onOpenChat }) {
  const history = lead.progress ?? []
  const current = history.at(-1)
  const currentIndex = current ? PROGRESS_STAGES.findIndex((s) => s.id === current.stage) : -1
  const next = PROGRESS_STAGES[Math.min(currentIndex + 1, PROGRESS_STAGES.length - 1)]
  const [stage, setStage] = useState(next.id)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const here = stage === current?.stage // so only the note can change

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <section aria-labelledby="stages" className="rounded-3xl border border-line bg-surface p-6">
        <h2 id="stages" className="font-semibold">
          Project progress
        </h2>
        <p className="mt-1 text-sm text-muted">What {lead.name?.split(' ')[0] || 'the client'} will see in their portal.</p>
        <ol className="mt-5 flex flex-col">
          {PROGRESS_STAGES.map((s, i) => {
            const done = i < currentIndex
            const now = i === currentIndex
            return (
              <li key={s.id} className="relative flex gap-4 pb-5 last:pb-0">
                {/* The line joining the steps. */}
                {i < PROGRESS_STAGES.length - 1 && (
                  <span aria-hidden="true" className={`absolute top-7 left-[13px] h-[calc(100%-1.75rem)] w-0.5 ${done ? 'bg-emerald-400/60' : 'bg-line'}`} />
                )}
                <span
                  className={`relative grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                    done ? 'bg-emerald-400/20 text-emerald-400' : now ? 'bg-accent text-white ring-4 ring-accent/20' : 'border-2 border-line text-muted'
                  }`}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className={`font-medium ${now ? 'text-fg' : done ? 'text-fg/80' : 'text-muted'}`}>
                    {s.label}
                    {now && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs text-accent">Now</span>}
                  </p>
                  {now && (
                    <p className="mt-1 text-sm text-muted">
                      {current.note || s.client} · since {when.format(new Date(current.at))}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
        {!current && <p className="mt-4 text-sm text-muted">Not started. Move them to the first stage below.</p>}
      </section>

      <div className="flex flex-col gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const startsWork = stage !== 'kickoff'
            if (startsWork && !buildFeePaid && !confirm("Their build fee isn't paid yet. Start work anyway?")) return
            setBusy(true)
            if (await onMove({ stage, note })) setNote('')
            setBusy(false)
          }}
          className="rounded-3xl border border-line bg-surface p-6"
        >
          <h2 className="font-semibold">Update status</h2>
          {!buildFeePaid && (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/5 px-3.5 py-2.5 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-400" />
              Build fee not paid. Keep them on Getting started until it arrives.
            </p>
          )}
          <div className="mt-4 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Stage
              <select value={stage} onChange={(e) => setStage(e.target.value)} className={field}>
                {PROGRESS_STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              <span>
                Note to them <span className="font-normal text-muted">(optional)</span>
              </span>
              <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={stageOf(stage)?.client} className={`${field} resize-y`} />
            </label>
            {lead.managed && !lead.launchedOn && (stage === 'live' || (stage === 'review' && !billingStart(lead))) && (
              <p className="rounded-xl bg-bg px-3.5 py-2.5 text-sm text-muted">
                {stage === 'live'
                  ? 'This marks their website as launched today. Monthly billing starts today, unless it already has.'
                  : `This starts the ${REVIEW_DAYS}-day count: monthly billing begins at launch or in ${REVIEW_DAYS} days, whichever comes first.`}
              </p>
            )}
            <button type="submit" disabled={busy || (here && !note.trim())} className="h-11 rounded-xl bg-invert font-medium text-invert-fg disabled:opacity-60">
              {busy ? 'Saving…' : here ? (note.trim() ? 'Change the note' : 'They’re at this stage now') : `Move to "${stageOf(stage)?.label}"`}
            </button>
          </div>
        </form>

        <section aria-labelledby="history" className="rounded-3xl border border-line bg-surface p-6">
          <h2 id="history" className="font-semibold">
            History
          </h2>
          {history.length ? (
            <ul className="mt-3 flex flex-col">
              {[...history].reverse().map((h) => (
                <li key={h.id} className="border-b border-line py-3 last:border-0">
                  <p className="font-medium">{stageOf(h.stage)?.label ?? h.stage}</p>
                  {h.note && <p className="mt-0.5 text-[15px] text-fg/85">{h.note}</p>}
                  <p className="mt-0.5 text-sm text-muted">{when.format(new Date(h.at))}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-muted">No updates yet.</p>
          )}
        </section>

        <section className="flex gap-4 rounded-3xl border border-line bg-surface p-6">
          <MessagesSquare className="mt-0.5 size-5 shrink-0 text-muted" />
          <div>
            <h2 className="font-semibold">Live chat</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {lead.accountId
                ? `Message ${lead.name?.split(' ')[0] || 'the client'} in their portal.`
                : `${lead.name?.split(' ')[0] || 'The client'} has no portal account yet. Ask them to sign up${lead.email ? ` with ${lead.email}` : ''}.`}
            </p>
            {lead.accountId && (
              <button type="button" onClick={onOpenChat} className="mt-3 h-10 rounded-xl bg-surface-2 px-4 text-sm font-medium hover:bg-line">
                Open chat
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
