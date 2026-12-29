import { useState } from 'react'
import { Check, Copy, ShieldAlert } from 'lucide-react'
import { useSettings } from '../useSettings.js'
import Layout from '../components/Layout.jsx'

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked; the address is still visible to copy by hand.
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface-2 px-3 text-sm font-medium text-fg transition hover:bg-line"
    >
      {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function Step({ n, title, children }) {
  return (
    <li className="flex gap-5 rounded-3xl border border-line bg-surface p-6">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent/15 font-semibold text-accent">{n}</span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <div className="mt-2 leading-relaxed text-muted">{children}</div>
      </div>
    </li>
  )
}

export default function PayPage() {
  // The Zelle details you saved in admin Settings. Wait for them rather than show an outdated number.
  const payment = useSettings()?.payment
  return (
    <Layout>
      <main className="mx-auto max-w-2xl px-4 py-16 sm:py-24">
        <h1 className="text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">Pay an invoice</h1>
        <p className="mt-4 text-lg text-muted">
          We send invoices by email and take payment by Zelle, straight from your bank app with no card fees.
        </p>

        <ol className="mt-10 flex flex-col gap-4">
          <Step n={1} title="Find your invoice number">
            It's at the top of the invoice we emailed you, for example <span className="text-fg">INV-0012</span>.
          </Step>
          <Step n={2} title="Send the amount with Zelle">
            Open your bank app, choose Zelle and send to:
            <div className="mt-3 flex min-h-[60px] flex-wrap items-center justify-between gap-3 rounded-2xl bg-bg px-4 py-3">
              {payment ? (
                <>
                  <span className="font-medium break-all text-fg">{payment.zelle}</span>
                  <CopyButton text={payment.zelle} />
                </>
              ) : (
                <span className="text-muted">Loading…</span>
              )}
            </div>
            {payment?.zelleName && (
              <p className="mt-3">
                Before you send, check that the name shows as{' '}
                <span className="font-medium text-fg">{payment.zelleName}</span>.
              </p>
            )}
          </Step>
          <Step n={3} title="Put the invoice number in the memo">
            That's how we match your payment. We'll mark the invoice paid and email you a receipt.
          </Step>
        </ol>

        <aside className="mt-8 flex gap-4 rounded-3xl border border-amber-400/30 bg-amber-400/5 p-6 text-[15px] leading-relaxed">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-400" />
          <div className="flex flex-col gap-2 text-muted">
            <p>
              <span className="font-medium text-fg">Zelle payments can't be cancelled.</span> Always check the
              number and name before sending.
            </p>
            <p>
              We will never ask you to pay a different Zelle number. If an email asks you to, don't send anything, and
              contact us first.
            </p>
            <p>Is the amount over your bank's Zelle limit? Reply to the invoice email and we'll split it for you.</p>
          </div>
        </aside>
      </main>
    </Layout>
  )
}
