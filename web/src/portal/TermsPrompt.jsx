import { useEffect, useRef, useState } from 'react'
import { ScrollText, X } from 'lucide-react'
import { TERMS_DATE, termsText } from '../../../api/src/billing.js'
import { money, siteName } from '../admin/shared.js'
import { Problem, primary, quiet, useTask } from './ui.jsx'

const link = 'font-medium text-accent underline underline-offset-2'

function TermsDialog({ website, name, onAccept, onClose }) {
  const ref = useRef(null)
  const title = useRef(null)
  const { busy, error, run } = useTask()
  useEffect(() => {
    ref.current.showModal()
    title.current.focus()
  }, [])
  const fees = website.monthlyFee != null
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="terms-title" className="m-auto max-h-[92svh] w-[min(94vw,32rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          run(onAccept)
        }}
        className="relative p-6 sm:p-8"
      >
        <span className="grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent">
          <ScrollText className="size-6" />
        </span>
        <h2 ref={title} id="terms-title" tabIndex={-1} className="mt-4 text-2xl font-semibold tracking-tight outline-none">
          Please accept our terms
        </h2>
        <p className="mt-1.5 text-[15px] text-muted">This is our agreement for {name}. It only takes a moment.</p>

        <dl className="mt-5 rounded-2xl bg-bg px-4 text-[15px]">
          {[
            ['Plan', website.plan || 'Not chosen yet'],
            ...(fees ? [['Build fee (one time)', money(website.buildFee ?? 0)], ['Monthly fee', `${money(website.monthlyFee)} a month`]] : []),
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-6 border-b border-line py-3 last:border-0">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>

        <label className="mt-5 flex items-start gap-2.5 text-sm">
          <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-accent" />
          <span>
            I have read and agree to the{' '}
            <a href="/terms" target="_blank" rel="noopener" className={link}>
              Terms of Service
            </a>{' '}
            ({TERMS_DATE}) and the{' '}
            <a href="/privacy" target="_blank" rel="noopener" className={link}>
              Privacy Policy
            </a>
            {fees ? ', and to the fees above.' : '.'}
          </span>
        </label>
        <label className="mt-3 flex items-start gap-2.5 text-sm">
          <input type="checkbox" required className="mt-0.5 size-4 shrink-0 accent-accent" />
          <span>I understand: {termsText(website)}</span>
        </label>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <button type="submit" disabled={busy} className={`sm:flex-1 ${primary}`}>
            {busy ? 'Saving…' : 'Accept'}
          </button>
          <button type="button" onClick={onClose} className={quiet}>
            Not now
          </button>
        </div>
        <div className="mt-3">
          <Problem>{error}</Problem>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-4 right-4 grid size-10 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
          <X className="size-5" />
        </button>
      </form>
    </dialog>
  )
}

// Asks a client we signed up ourselves to accept the terms. (Ordering online already includes that.) It pops up once
// each visit, and stays as a card until they've accepted.
export default function TermsPrompt({ websites, accept }) {
  const [later, setLater] = useState(false)
  const website = websites.find((w) => w.needsTerms)
  if (!website) return null
  const name = websites.length > 1 || website.business || website.domain ? siteName(website) : 'your website'
  return (
    <>
      <section aria-label="Terms of Service" className="mb-6 flex flex-col gap-4 rounded-3xl border border-accent/40 bg-accent/5 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-3 text-[15px]">
          <ScrollText className="mt-0.5 size-5 shrink-0 text-accent" />
          <span>
            <strong className="font-semibold">Please accept our terms for {name}.</strong> We need this on file for your subscription.
          </span>
        </p>
        <button type="button" onClick={() => setLater(false)} className={`shrink-0 ${primary}`}>
          Review and accept
        </button>
      </section>
      {!later && (
        <TermsDialog key={website.id} website={website} name={name} onClose={() => setLater(true)} onAccept={() => accept(website)} />
      )}
    </>
  )
}
