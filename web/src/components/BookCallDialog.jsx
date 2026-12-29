import { OWNERSHIP, PROMISE } from '../../../api/src/billing.js'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { defaults, useSettings } from '../useSettings.js'

// It brings every country's number rules, so it's only downloaded once the form opens. If that fails, a plain field does.
const PlainPhone = (props) => <input type="tel" maxLength={25} placeholder="(323) 555-0123" {...props} />
const PhoneInput = lazy(() => import('./PhoneInput.jsx').catch(() => ({ default: PlainPhone })))

const field =
  'w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[15px] text-fg outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/30'
const label = 'flex flex-col gap-1.5 text-sm font-medium'
const money = (n) => `$${n.toLocaleString('en-US')}`
const optional = <span className="font-normal text-muted">(optional)</span>

const nextSteps = [
  'We call or email you within one business day.',
  'We agree the details and a launch date, then email your build fee invoice.',
  'We start designing once it’s paid. Most sites launch in 2 to 4 weeks.',
]

// The right-hand side: for people who already know they want a website.
function StartPanel({ plans, chosen, onChoose, ready, onReady, onQuestion }) {
  return (
    <section
      aria-labelledby="start-title"
      // Phones: above the form. Wide screens: to the right of it.
      className="order-first border-b border-line bg-gradient-to-br from-accent/20 via-accent/5 to-transparent p-6 pt-4 sm:p-7 lg:order-none lg:border-b-0 lg:border-l"
    >
      <h2 id="start-title" className="text-xl font-semibold tracking-tight pr-10">
        Ready to start?
      </h2>
      <p className="mt-1 text-[15px] text-muted">Pick your plan and we’ll get your project moving. Nothing to pay today.</p>
      <button
        type="button"
        onClick={onQuestion}
        className="mt-2 text-sm underline underline-offset-2 hover:text-accent lg:hidden"
      >
        Just have a question? Skip to the form
      </button>

      <fieldset className="mt-6 flex flex-col gap-3">
        <legend className="sr-only">Choose a plan</legend>
        {plans.map((p) => (
          <label
            key={p.name}
            className="flex cursor-pointer items-center gap-3.5 rounded-2xl border border-line bg-bg p-4 transition hover:border-accent/60 has-checked:border-accent has-checked:ring-1 has-checked:ring-accent has-focus-visible:ring-2 has-focus-visible:ring-accent"
          >
            <input
              type="radio"
              name="start-plan"
              checked={chosen === p.name}
              onChange={() => onChoose(p.name)}
              className="size-4 shrink-0 accent-accent outline-none"
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                {p.name}
                {p.featured && (
                  <span className="rounded-full bg-accent/20 px-2 py-0.5 text-xs text-fg">{p.featured}</span>
                )}
              </span>
              <span className="mt-0.5 block text-[13px] leading-snug text-muted">{p.for}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-semibold">{money(p.monthly.now)}/mo</span>
              <span className="block text-[13px] text-muted">+ {money(p.build.now)} build</span>
            </span>
          </label>
        ))}
      </fieldset>

      <button
        type="button"
        onClick={onReady}
        disabled={!chosen}
        className="mt-5 w-full rounded-2xl bg-violet-600 py-3 text-[16px] font-medium text-white transition hover:-translate-y-0.5 hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:translate-y-0 disabled:bg-surface-2 disabled:text-muted"
      >
        {!chosen ? 'Pick a plan to start' : ready ? 'Now add your details' : `Start with ${chosen}`}
      </button>

      <h3 className="mt-6 text-sm font-medium">What happens next</h3>
      <ol className="mt-3 flex flex-col gap-2.5 text-sm leading-snug text-muted">
        {nextSteps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent/20 text-xs font-semibold text-fg">
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <p className="mt-5 text-[13px] leading-relaxed text-muted">
        {PROMISE} {OWNERSHIP}
      </p>
    </section>
  )
}

// Two ways in: ask a question (the form), or pick a plan and start (StartPanel, which fills in the same form).
// `plan` is the plan whose Get Started button was clicked, or '' when opened from elsewhere.
export default function BookCallDialog({ open, plan, onClose }) {
  const ref = useRef(null)
  const nameRef = useRef(null)
  const formRef = useRef(null)
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [error, setError] = useState('')
  const [chosenPlan, setChosenPlan] = useState('')
  const [ready, setReady] = useState(false) // pressed "Start with …"
  const plans = (useSettings() ?? defaults).plans

  useEffect(() => {
    const dialog = ref.current
    if (open && !dialog.open) {
      setStatus('idle')
      setChosenPlan(plan)
      setReady(false)
      dialog.showModal()
    }
    if (!open && dialog.open) dialog.close()
  }, [open, plan])

  function start() {
    setReady(true)
    goToForm()
  }

  // On phones the form is below the plans, so bring it into view.
  function goToForm() {
    nameRef.current?.focus({ preventScroll: true })
    formRef.current?.scrollIntoView({ block: 'start' })
  }

  async function submit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const lead = Object.fromEntries(new FormData(form))
    // Goes at the top of the message, so it stands out in your email and on the admin page.
    if (ready) lead.message = `READY TO START with ${chosenPlan}.\n\n${lead.message}`.trim()
    setStatus('sending')
    setError('')
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(lead),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.')
      form.reset()
      setStatus('sent')
    } catch (err) {
      setError(err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : err.message)
      setStatus('error')
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the dialog element itself (not its content) is a click on the backdrop.
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="book-title"
      // Phones: a sheet from the bottom edge, full width. Wider screens: a centred card.
      className={`sheet mx-0 mt-auto mb-0 max-h-[92svh] w-full max-w-none rounded-t-3xl border border-b-0 border-line bg-surface p-0 pb-[env(safe-area-inset-bottom)] text-fg backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:m-auto sm:w-[min(92vw,32rem)] sm:rounded-3xl sm:border-b sm:pb-0 ${status === 'sent' ? '' : 'lg:w-[min(94vw,62rem)]'}`}
    >
      <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-5 right-5 z-10 grid size-9 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg"
      >
        <X className="size-5" />
      </button>
      <div className={status === 'sent' ? '' : 'flex flex-col lg:grid lg:grid-cols-2'}>
        <div ref={formRef} className="p-6 sm:p-7">
          <div className={status === 'sent' ? 'pr-10' : ''}>
            <h2 id="book-title" className="text-xl font-semibold tracking-tight">
              {ready ? `Start with ${chosenPlan}` : 'Get started'}
            </h2>
            <p className="mt-1 text-[15px] text-muted">
              {status === 'sent'
                ? 'Your request is in.'
                : ready
                  ? "Add your details and we'll call or email you within one business day to begin."
                  : "Tell us about your business. We'll call or email you within one business day."}
            </p>
            {status !== 'sent' && ready && (
              <button
                type="button"
                onClick={() => setReady(false)}
                className="mt-2 text-sm underline underline-offset-2 hover:text-accent"
              >
                Just have a question instead?
              </button>
            )}
          </div>

          {status === 'sent' ? (
            <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl bg-bg p-6 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-emerald-400/15 text-emerald-400">
                <Check className="size-6" />
              </span>
              <p className="font-medium">Thanks, we got it.</p>
              <p className="text-[15px] text-muted">We'll be in touch within one business day.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
              <label className={label}>
                Plan
                <select
                  name="plan"
                  value={chosenPlan}
                  onChange={(e) => {
                    setChosenPlan(e.target.value)
                    if (!e.target.value) setReady(false)
                  }}
                  className={`${field} appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='16'%20height='16'%20fill='none'%20stroke='%23a3a3a8'%20stroke-width='2'%3E%3Cpath%20d='m4%206%204%204%204-4'/%3E%3C/svg%3E")] bg-[position:right_0.9rem_center] bg-no-repeat pr-10`}
                >
                  <option value="">Not sure yet</option>
                  {plans.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}: ${p.build.now} build + ${p.monthly.now}/mo
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>
                  Your name
                  <input ref={nameRef} name="name" required maxLength={100} autoComplete="name" autoFocus className={field} />
                </label>
                <label className={label}>
                  <span>
                    Business name <span className="font-normal text-muted">(optional)</span>
                  </span>
                  <input name="business" maxLength={120} autoComplete="organization" className={field} />
                </label>
                <label className={label}>
                  Phone
                  {open && (
                    <Suspense fallback={<PlainPhone disabled className={field} />}>
                      <PhoneInput name="phone" required autoComplete="tel" className={field} />
                    </Suspense>
                  )}
                </label>
                <label className={label}>
                  Email
                  <input name="email" type="email" required maxLength={200} autoComplete="email" className={field} />
                </label>
              </div>
              <label className={label}>
                <span>Current website {optional}</span>
                <input name="website" maxLength={200} placeholder="example.com" className={field} />
              </label>
              <label className={label}>
                {ready ? <span>Anything we should know? {optional}</span> : 'What do you need?'}
                <textarea
                  name="message"
                  required={!ready}
                  maxLength={1900} // the API allows 2000; leaves room for the "ready to start" line
                  rows={3}
                  placeholder="e.g. A new site for our restaurant with the menu, hours and online ordering."
                  className={`${field} resize-y`}
                />
              </label>
              {/* Bots fill in every field; people never see this one. */}
              <input name="nickname" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" />

              {status === 'error' && (
                <p role="alert" className="text-sm text-red-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={status === 'sending'}
                className="mt-1 rounded-2xl bg-invert py-3 text-[16px] font-medium text-invert-fg shadow-[inset_0_-3px_0_rgb(0_0_0/0.14)] transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60"
              >
                {status === 'sending' ? 'Sending…' : ready ? `Start with ${chosenPlan}` : 'Send'}
              </button>
              <p className="text-center text-xs leading-relaxed text-muted">
                By sending, you agree to our{' '}
                <a href="/terms" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-fg">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="/privacy" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-fg">
                  Privacy Policy
                </a>
                .
              </p>
            </form>
          )}
        </div>
        {status !== 'sent' && (
          <StartPanel
            plans={plans}
            chosen={chosenPlan}
            onChoose={setChosenPlan}
            ready={ready}
            onReady={start}
            onQuestion={goToForm}
          />
        )}
      </div>
    </dialog>
  )
}
