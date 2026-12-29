import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, Plus, Trash2 } from 'lucide-react'
import { limitsOf } from '../../../api/src/billing.js'
import PhoneInput from '../components/PhoneInput.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import WaveSettings from './WaveSettings.jsx'

const links = [
  { label: 'Wave (invoices)', href: 'https://my.waveapps.com/' },
  { label: 'AWS bills and costs', href: 'https://us-east-1.console.aws.amazon.com/billing/home' },
  { label: 'AWS email sending (SES)', href: 'https://us-west-1.console.aws.amazon.com/ses/home?region=us-west-1' },
  { label: 'Porkbun (domain and DNS)', href: 'https://porkbun.com/account/domainsSpeedy' },
]

const field =
  'w-full rounded-xl border border-line bg-bg px-3 py-2 text-[15px] text-fg outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30'
const iconButton = 'grid size-9 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg disabled:opacity-30'

function Card({ title, children, note, action }) {
  return (
    <section className="rounded-3xl border border-line bg-surface p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

const Field = ({ label, hint, children }) => (
  <label className="flex flex-col gap-1.5 text-sm font-medium">
    <span>
      {label} {hint && <span className="font-normal text-muted">{hint}</span>}
    </span>
    {children}
  </label>
)

// The form keeps numbers as text while you type; these convert between the two.
const toForm = (s) => ({
  ...s,
  payment: { zelle: s.payment?.zelle ?? '', zelleName: s.payment?.zelleName ?? '' },
  plans: s.plans.map((p) => ({
    key: crypto.randomUUID(), // keeps a plan's open/closed state with it when you reorder
    name: p.name,
    for: p.for ?? '',
    buildNow: String(p.build.now),
    buildWas: p.build.was == null ? '' : String(p.build.was),
    monthlyNow: String(p.monthly.now),
    monthlyWas: p.monthly.was == null ? '' : String(p.monthly.was),
    updatesPerMonth: String(p.updatesPerMonth ?? 0),
    featured: p.featured ?? '',
    features: (p.features ?? []).join('\n'),
    notIncluded: limitsOf(p),
  })),
})
const num = (v) => (v === '' ? null : Number(v))
const fromForm = (f) => ({
  pricingPromo: f.pricingPromo ?? '',
  pricingNote: f.pricingNote ?? '',
  payment: f.payment,
  plans: f.plans.map((p) => ({
    name: p.name, // (the form-only `key` is left out)
    for: p.for,
    build: { now: num(p.buildNow), was: num(p.buildWas) },
    monthly: { now: num(p.monthlyNow), was: num(p.monthlyWas) },
    updatesPerMonth: num(p.updatesPerMonth) ?? 0,
    featured: p.featured,
    features: p.features.split('\n'),
    notIncluded: p.notIncluded,
  })),
})

const blankPlan = {
  name: '',
  for: '',
  buildNow: '0',
  buildWas: '',
  monthlyNow: '0',
  monthlyWas: '',
  updatesPerMonth: '1',
  featured: '',
  features: '',
  notIncluded: '',
}

// One plan: a summary line you click to open the full editor.
function PlanEditor({ plan, index, count, open, onToggle, onChange, onMove, onRemove }) {
  const set = (key) => (e) => onChange({ ...plan, [key]: e.target.value })
  const money = { type: 'number', min: 0, max: 100000, step: 1, className: field }
  const summary = [
    `$${plan.buildNow || 0} build`,
    `$${plan.monthlyNow || 0}/mo`,
    `${plan.updatesPerMonth || 0} update${plan.updatesPerMonth === '1' ? '' : 's'}/mo`,
  ].join(' · ')
  return (
    <div data-plan={plan.key} className={`rounded-2xl border transition ${open ? 'border-fg/20 bg-bg/40' : 'border-line bg-bg/20 hover:border-fg/15'}`}>
      <div className="flex items-center gap-2 p-2 pl-4">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`plan-${index}`}
          className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
        >
          <ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : '-rotate-90'}`} />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{plan.name || `New plan`}</span>
              {plan.featured && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">{plan.featured}</span>}
            </span>
            <span className="block truncate text-sm text-muted">{summary}</span>
          </span>
        </button>
        <div className="flex shrink-0 gap-0.5">
          <button type="button" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move up" className={iconButton}>
            <ArrowUp className="size-4" />
          </button>
          <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Move down" className={iconButton}>
            <ArrowDown className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => confirm(`Remove the ${plan.name || 'new'} plan from the website?`) && onRemove()}
            disabled={count === 1}
            aria-label="Remove plan"
            className={`${iconButton} hover:bg-red-400/10 hover:text-red-400`}
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <div id={`plan-${index}`} hidden={!open} className="grid gap-4 border-t border-line p-5 sm:grid-cols-2">
        <Field label="Name">
          <input required maxLength={40} value={plan.name} onChange={set('name')} className={field} />
        </Field>
        <Field label="Badge" hint="(optional, e.g. Most popular)">
          <input maxLength={30} value={plan.featured} onChange={set('featured')} className={field} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description">
            <input maxLength={150} value={plan.for} onChange={set('for')} className={field} />
          </Field>
        </div>
        <Field label="Build fee ($)">
          <input required {...money} value={plan.buildNow} onChange={set('buildNow')} />
        </Field>
        <Field label="Regular build fee ($)" hint="(shown crossed out; leave empty for none)">
          <input {...money} value={plan.buildWas} onChange={set('buildWas')} />
        </Field>
        <Field label="Monthly fee ($)">
          <input required {...money} value={plan.monthlyNow} onChange={set('monthlyNow')} />
        </Field>
        <Field label="Regular monthly fee ($)" hint="(crossed out; empty for none)">
          <input {...money} value={plan.monthlyWas} onChange={set('monthlyWas')} />
        </Field>
        <Field label="Content updates per month">
          <input required type="number" min={0} max={100} step={1} value={plan.updatesPerMonth} onChange={set('updatesPerMonth')} className={field} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Features" hint="(one per line, up to 12; wrap a word in *stars* to make it bold)">
            <textarea rows={6} value={plan.features} onChange={set('features')} className={`${field} resize-y`} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Not included" hint="(optional; customers must tick this before they order the plan)">
            <textarea rows={2} maxLength={200} value={plan.notIncluded} onChange={set('notIncluded')} className={`${field} resize-y`} />
          </Field>
        </div>
      </div>
    </div>
  )
}

// `onSave(settings)` saves to the API and returns true on success.
export default function Settings({ settings, onSave, onSignOut, wave }) {
  const [form, setForm] = useState(() => toForm(settings))
  const [resets, setResets] = useState(0)
  const [state, setState] = useState('idle') // idle | saving | saved
  const [openPlans, setOpenPlans] = useState(() => new Set()) // keys of the plans shown in full
  const togglePlan = (key, open = !openPlans.has(key)) =>
    setOpenPlans((s) => {
      const next = new Set(s)
      open ? next.add(key) : next.delete(key)
      return next
    })
  const update = (next) => {
    setState('idle')
    setForm(next)
  }
  const addPlan = () => {
    const plan = { ...blankPlan, key: crypto.randomUUID() }
    update({ ...form, plans: [...form.plans, plan] })
    togglePlan(plan.key, true)
  }
  function reset() {
    update(toForm(settings))
    setResets(resets + 1)
  }
  const setPlan = (i, plan) => update({ ...form, plans: form.plans.map((p, j) => (j === i ? plan : p)) })
  const movePlan = (i, delta) => {
    const plans = [...form.plans]
    ;[plans[i], plans[i + delta]] = [plans[i + delta], plans[i]]
    update({ ...form, plans })
  }

  async function submit(e) {
    e.preventDefault()
    setState('saving')
    setState((await onSave(fromForm(form))) ? 'saved' : 'idle')
  }

  return (
    <form
      onSubmit={submit}
      // A required field inside a collapsed plan stops the save: open that plan so you can see what's missing.
      onInvalidCapture={(e) => {
        const key = e.target.closest('[data-plan]')?.dataset.plan
        if (key) togglePlan(key, true)
      }}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-1 text-muted">Plans, prices and payment details. Saving updates the website within a minute.</p>
        </div>
        <SaveBar state={state} onReset={reset} />
      </div>

      <Card
        title="Plans"
        note="Shown on the website's Pricing section and in the Get Started form. Existing clients keep the fees they signed at. Renaming a plan doesn't rename it on existing clients."
        action={
          form.plans.length < 6 && (
            <button
              type="button"
              onClick={addPlan}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-surface-2 px-3 text-sm font-medium hover:bg-line"
            >
              <Plus className="size-4" /> Add plan
            </button>
          )
        }
      >
        <div className="flex flex-col gap-4">
          {form.plans.map((p, i) => (
            <PlanEditor
              key={p.key}
              plan={p}
              index={i}
              count={form.plans.length}
              open={openPlans.has(p.key)}
              onToggle={() => togglePlan(p.key)}
              onChange={(plan) => setPlan(i, plan)}
              onMove={(delta) => movePlan(i, delta)}
              onRemove={() => update({ ...form, plans: form.plans.filter((_, j) => j !== i) })}
            />
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Pricing notes">
          <div className="flex flex-col gap-4">
            <Field label="Badge above the plans" hint="(empty to hide)">
              <input maxLength={150} value={form.pricingPromo} onChange={(e) => update({ ...form, pricingPromo: e.target.value })} className={field} />
            </Field>
            <Field label="Line under the plans" hint="(empty to hide)">
              <input maxLength={150} value={form.pricingNote} onChange={(e) => update({ ...form, pricingNote: e.target.value })} className={field} />
            </Field>
          </div>
        </Card>

        <Card title="Payments" note="Shown to customers on the Pay an invoice page. Double-check: money sent by Zelle can't be recalled.">
          <div className="flex flex-col gap-4">
            <Field label="Zelle phone number">
              <PhoneInput
                key={resets} // it keeps its own text, so Undo starts a fresh one
                required
                defaultValue={form.payment.zelle}
                onValue={(zelle) => update({ ...form, payment: { ...form.payment, zelle } })}
                className={field}
              />
            </Field>
            <Field label="Name customers see in their bank app" hint="(optional)">
              <input
                maxLength={100}
                value={form.payment.zelleName}
                onChange={(e) => update({ ...form, payment: { ...form.payment, zelleName: e.target.value } })}
                className={field}
              />
            </Field>
            <a href="/pay" target="_blank" rel="noopener" className="text-sm text-accent hover:underline">
              Open the Pay page
            </a>
          </div>
        </Card>

        <Card title="Wave invoices" note="Create, copy and email Wave invoices from a client’s page.">
          <WaveSettings wave={wave} />
        </Card>

        <Card title="Quick links">
          <ul className="flex flex-col">
            {links.map((l) => (
              <li key={l.href} className="border-b border-line last:border-0">
                <a href={l.href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between py-2.5 text-[15px] hover:text-accent">
                  {l.label}
                  <ExternalLink className="size-4 text-muted" />
                </a>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="This admin" note="The admin password is ADMIN_PASSWORD in .env.production. Change it there and deploy again.">
          <div className="flex items-center justify-between border-b border-line py-2.5 text-[15px]">
            <span className="text-muted">Appearance</span>
            <ThemeToggle />
          </div>
          <div className="flex items-center justify-between py-2.5 text-[15px]">
            <span className="text-muted">Session</span>
            <button type="button" onClick={onSignOut} className="text-accent hover:underline">
              Sign out
            </button>
          </div>
        </Card>
      </div>

      <div className="flex justify-end">
        <SaveBar state={state} onReset={reset} />
      </div>
    </form>
  )
}

function SaveBar({ state, onReset }) {
  return (
    <div className="flex items-center gap-3">
      {state === 'saved' && <span className="text-sm text-emerald-400">Saved. The website updates within a minute.</span>}
      <button type="button" onClick={onReset} className="inline-flex h-10 items-center rounded-xl bg-surface-2 px-4 text-sm font-medium hover:bg-line">
        Undo changes
      </button>
      <button
        type="submit"
        disabled={state === 'saving'}
        className="inline-flex h-10 items-center rounded-xl bg-invert px-4 text-sm font-medium text-invert-fg transition hover:-translate-y-0.5 disabled:opacity-60"
      >
        {state === 'saving' ? 'Saving…' : 'Save settings'}
      </button>
    </div>
  )
}
