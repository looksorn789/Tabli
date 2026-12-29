import { useState } from 'react'
import { Check, Copy, ExternalLink, FileText, Send, X } from 'lucide-react'
import { money, when } from './shared.js'
import { quiet } from './ui.jsx'

// One of a website's invoices in Wave: making it, then copying its link or emailing it.
// `id` is the invoice ('build', '2027-01', …) or an order's number. `made` is what we know about it once it's in Wave.
export default function WaveInvoice({ id, invoice, made, email, actions, closed }) {
  const [busy, setBusy] = useState('')
  const [copied, setCopied] = useState(false)
  const run = (what, action) => async () => {
    setBusy(what)
    await action()
    setBusy('')
  }

  if (!made?.id) {
    if (closed || !invoice.amount) return null
    return (
      <button type="button" disabled={Boolean(busy)} onClick={run('make', () => actions.makeInvoice(id, invoice))} className={quiet}>
        <FileText className="size-4" /> {busy ? 'Making it…' : 'Create Wave invoice'}
      </button>
    )
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(made.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      prompt('Copy this link:', made.url)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-bg px-4 py-3">
      <p className="mr-auto min-w-0 text-sm">
        <span className="font-medium">Wave invoice {made.number}</span>
        <span className="text-muted"> · {made.sentAt ? `emailed ${when.format(new Date(made.sentAt))}` : 'not emailed yet'}</span>
        {!closed && made.amount !== invoice.amount && <span className="block text-amber-400">It’s for {money(made.amount)}, but this is now {money(invoice.amount)}. Change it in Wave.</span>}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {made.url && (
          <>
            <button type="button" onClick={copy} className={quiet}>
              {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy link'}
            </button>
            <a href={made.url} target="_blank" rel="noopener noreferrer" aria-label="Open the invoice" className={quiet}>
              <ExternalLink className="size-4" />
            </a>
          </>
        )}
        {!closed && email && (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => confirm(`Email Wave invoice ${made.number} for ${money(made.amount)} to ${email}?`) && run('send', () => actions.sendInvoice(id))()}
            className={quiet}
          >
            <Send className="size-4" /> {busy === 'send' ? 'Sending…' : made.sentAt ? 'Email again' : 'Email to client'}
          </button>
        )}
        <button
          type="button"
          onClick={() => confirm(`Forget Wave invoice ${made.number} here? It stays in Wave, so delete it there too if it was a mistake.`) && actions.forgetInvoice(id)}
          aria-label="Forget this Wave invoice"
          className="grid size-10 place-items-center rounded-xl text-muted transition hover:bg-red-400/10 hover:text-red-400"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
