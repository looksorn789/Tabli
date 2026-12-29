import { useEffect, useRef, useState } from 'react'
import { Check, FileText, X } from 'lucide-react'
import { billingStart, monthlyInvoice } from '../../../api/src/billing.js'
import { isoDay, money, monthlyLabel, planPrices, siteName, titleOf, today, waveInvoiceOf } from './shared.js'
import { asDate, field, primary, quiet } from './ui.jsx'
import WaveInvoice from './WaveInvoice.jsx'

const label = 'flex flex-col gap-1.5 text-sm font-medium'

function Details({ lead, plans, onAdd, onClose }) {
  const first = !lead.sites.length // then what they told you is about this website
  const plan = first && plans.some((p) => p.name === lead.plan) ? lead.plan : ''
  const [form, setForm] = useState({ siteName: (first && lead.business) || '', domain: '', plan, buildFee: '', monthlyFee: '', ...planPrices(plans, plan) })
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        await onAdd({ ...form, buildFee: Number(form.buildFee), monthlyFee: Number(form.monthlyFee) })
        setBusy(false)
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Website name
          <input autoFocus required value={form.siteName} onChange={set('siteName')} maxLength={120} placeholder="Their business" className={field} />
        </label>
        <label className={label}>
          Address (optional)
          <input value={form.domain} onChange={set('domain')} maxLength={200} placeholder="theirbusiness.com" className={field} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Plan
          <select required value={form.plan} onChange={(e) => setForm((f) => ({ ...f, plan: e.target.value, ...planPrices(plans, e.target.value) }))} className={field}>
            <option value="">Choose a plan</option>
            {plans.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className={label}>
          Build fee ($)
          <input required type="number" min={0} max={100000} step={1} value={form.buildFee} onChange={set('buildFee')} className={field} />
        </label>
        <label className={label}>
          Monthly fee ($)
          <input required type="number" min={0} max={100000} step={1} value={form.monthlyFee} onChange={set('monthlyFee')} className={field} />
        </label>
      </div>
      <p className="mt-4 text-sm text-muted">The build fee is due today. Monthly billing starts when the website launches, unless you start it sooner in the next step.{lead.accountId && ' They’ll see the website in their portal straight away.'}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" onClick={onClose} className={quiet}>
          Cancel
        </button>
        <button type="submit" disabled={busy} className={primary}>
          {busy ? 'Saving…' : 'Save and continue'}
        </button>
      </div>
    </form>
  )
}

function Choice({ checked, onChange, title, amount, children }) {
  return (
    <div className={`rounded-2xl border p-4 transition ${checked ? 'border-accent bg-accent/5' : 'border-line bg-surface'}`}>
      <label className="flex cursor-pointer items-center gap-3">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 shrink-0 accent-accent" />
        <span className="flex-1 font-medium">{title}</span>
        <span className="font-semibold tabular-nums">{money(amount)}</span>
      </label>
      {children && <div className="mt-2 pl-7 text-sm text-muted">{children}</div>}
    </div>
  )
}

// Each fee gets its own Wave invoice, so each payment can be matched to its own number.
function Invoices({ site, actions, onClose, onFail }) {
  const now = new Date()
  const [build, setBuild] = useState(true)
  const [monthly, setMonthly] = useState(false)
  const [startsOn, setStartsOn] = useState(today())
  const [busy, setBusy] = useState(false)
  const started = billingStart(site)
  const start = started ?? startsOn
  const month = start.slice(0, 7)
  const fees = [
    { id: 'build', title: 'Build fee', amount: site.buildFee ?? 0, on: build, set: setBuild },
    { id: month, title: 'First month', amount: site.monthlyFee ?? 0, on: monthly, set: setMonthly },
  ].map((f) => ({ ...f, made: waveInvoiceOf(site, f.id), paid: ['paid', 'void'].includes(site.payments?.[f.id]?.status) }))
  const open = fees.filter((f) => f.amount > 0 && !f.made?.id && !f.paid)
  const chosen = open.filter((f) => f.on)

  async function create(e) {
    e.preventDefault()
    setBusy(true)
    // One after the other: the first may add them to Wave as a customer.
    for (const fee of chosen) {
      let invoice = { label: 'Build fee', amount: fee.amount, due: isoDay(new Date(site.wonAt)) }
      let ok = true
      if (fee.id !== 'build') {
        if (!started) ok = await actions.change({ billingStartsOn: startsOn })
        const dates = monthlyInvoice({ ...site, billingStartsOn: start }, month)
        invoice = { label: monthlyLabel(dates), amount: fee.amount, due: dates.due }
      }
      ok = ok && (await actions.makeInvoice(fee.id, invoice))
      onFail(!ok)
      if (!ok) break
    }
    setBusy(false)
  }

  return (
    <form onSubmit={create}>
      <div className="flex flex-col gap-3">
        {fees.map((f) =>
          f.made?.id ? (
            <div key={f.title} className="rounded-2xl border border-line bg-surface p-4">
              <p className="mb-3 flex items-center gap-2 font-medium">
                <Check className="size-4 text-emerald-400" /> <span className="flex-1">{f.title}</span> <span className="tabular-nums">{money(f.amount)}</span>
              </p>
              <WaveInvoice id={f.id} invoice={{ amount: f.amount }} made={f.made} email={site.email} actions={actions} />
            </div>
          ) : (
            open.includes(f) && (
              <Choice key={f.title} checked={f.on} onChange={f.set} title={f.title} amount={f.amount}>
                {f.id === 'build'
                  ? 'Due today. Wait for this one before you start work.'
                  : started
                    ? `Due ${asDate(started)}.`
                    : f.on
                      ? (
                          <>
                            <label className="flex flex-wrap items-center gap-3 text-fg">
                              Monthly billing starts on
                              <input type="date" required value={startsOn} max={isoDay(new Date(now.getFullYear(), now.getMonth() + 1, 0))} onChange={(e) => e.target.value && setStartsOn(e.target.value)} className={`${field} !w-auto py-1.5`} />
                            </label>
                            <span className="mt-2 block text-amber-400">Your Terms say monthly billing starts at launch. Only start it now if the website is live or they agreed to it.</span>
                          </>
                        )
                      : 'Usually sent when the website launches. You can create it then.'}
              </Choice>
            )
          ),
        )}
        {!open.length && !fees.some((f) => f.made?.id) && <p className="text-muted">There’s nothing to invoice for this website right now.</p>}
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onClose} className={fees.some((f) => f.made?.id) && !chosen.length ? primary : quiet}>
          {fees.some((f) => f.made?.id) ? 'Done' : 'Not now'}
        </button>
        {chosen.length > 0 && (
          <button type="submit" disabled={busy} className={primary}>
            <FileText className="size-4" /> {busy ? 'Creating…' : `Create ${chosen.length === 1 ? 'Wave invoice' : `${chosen.length} Wave invoices`}`}
          </button>
        )}
      </div>
    </form>
  )
}

// Setting up a website for someone, then its first Wave invoices. `siteId` skips to the invoices of one they have.
export default function NewWebsite({ lead, siteId, plans, actions, actionsFor, onAdded, onClose }) {
  const ref = useRef(null)
  const [id, setId] = useState(siteId)
  const [failed, setFailed] = useState(false)
  const site = lead.sites.find((s) => s.id === id)
  const made = Object.values(site?.waveInvoices ?? {}).some((w) => w?.id)
  useEffect(() => ref.current.showModal(), [])
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="new-website-title" className="m-auto max-h-[92svh] w-[min(96vw,40rem)] overflow-y-auto rounded-3xl border border-line bg-bg p-0 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
      <div className="p-5 sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-muted">{id ? `${titleOf(lead)}${site ? ` · ${siteName(site)}` : ''}` : titleOf(lead)}</p>
            <h2 id="new-website-title" className="mt-1 text-2xl font-semibold tracking-tight">
              {!id ? 'Set up their website' : made ? 'Their Wave invoices' : 'Create their Wave invoices?'}
            </h2>
            {id && <p className="mt-1 text-[15px] text-muted">{made ? 'Copy the link or email it to them. Mark it paid once the payment arrives.' : 'Choose the build fee, the monthly fee, or both. Each gets its own invoice and number.'}</p>}
          </div>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
          </button>
        </div>
        {failed && actions.error && (
          <p role="alert" className="mb-5 rounded-xl border border-red-400/30 bg-red-400/5 px-4 py-3 text-sm text-red-400">
            {actions.error}
          </p>
        )}
        {!id ? (
          <Details
            lead={lead}
            plans={plans}
            onClose={() => ref.current.close()}
            onAdd={async (form) => {
              const added = await actions.addWebsite(form)
              setFailed(!added)
              if (added) {
                setId(added)
                onAdded()
              }
            }}
          />
        ) : site ? (
          <Invoices site={site} actions={actionsFor(site)} onClose={() => ref.current.close()} onFail={setFailed} />
        ) : (
          <p className="text-muted">Loading…</p>
        )}
      </div>
    </dialog>
  )
}
