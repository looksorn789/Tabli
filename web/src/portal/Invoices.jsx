import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CircleHelp, CreditCard, Download, ExternalLink, Eye, FileText, X } from 'lucide-react'
import CopyButton from '../components/CopyButton.jsx'
import { invoicesFor, waveInvoiceOf } from '../admin/shared.js'
import { portal } from './api.js'
import PdfPages from './PdfPages.jsx'
import { asDate } from './site.jsx'
import { Heading, Problem, box, primary, quiet, useTask } from './ui.jsx'

// A website's invoices, with the real one from Wave to look at or download, and how to pay.

const STATUS = {
  paid: ['Paid', 'bg-emerald-400/15 text-emerald-500'],
  void: ['Not owed', 'bg-fg/10 text-muted'],
  overdue: ['Overdue', 'bg-amber-400/15 text-amber-500'],
  due: ['Due', 'bg-sky-400/15 text-sky-500'],
}
const Status = ({ state }) => <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap ${STATUS[state][1]}`}>{STATUS[state][0]}</span>
const exact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const describe = (i) => (i.id === 'build' ? ['Website setup'] : i.month ? ['Monthly subscription', i.label.replace('Monthly · ', '')] : [i.label])

const getPdf = (client, made) => portal(`/invoices/${encodeURIComponent(made.key)}/pdf?website=${client.id}`, 'GET', undefined, true)
function saveAs(blob, made) {
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: `Tabli invoice ${made.number}.pdf` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function InvoiceDialog({ client, invoice, payment, onClose }) {
  const ref = useRef(null)
  const made = waveInvoiceOf(client, invoice.id)
  const [file, setFile] = useState(null)
  const { error, run } = useTask()
  const [what, period] = describe(invoice)
  const owed = invoice.state === 'due' || invoice.state === 'overdue'
  useEffect(() => {
    ref.current.showModal()
    if (!made) return
    let gone = false
    run(async () => {
      const blob = await getPdf(client, made)
      if (!gone) setFile(blob)
    })
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for this invoice
  }, [])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="invoice-title"
      className="m-auto max-h-[94svh] w-[min(95vw,50rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="invoice-title" className="flex flex-wrap items-center gap-3 text-xl font-semibold tracking-tight">
              {made ? `Invoice ${made.number}` : what} <Status state={invoice.state} />
            </h2>
            <p className="mt-0.5 text-[15px] text-muted">{[client.siteName, made && what, period].filter(Boolean).join(' · ')}</p>
          </div>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="-mt-1 -mr-1 grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-4 rounded-2xl bg-bg p-4 sm:grid-cols-4">
          {[
            ['Amount', exact.format(invoice.amount)],
            invoice.record?.paidOn ? ['Paid on', asDate(invoice.record.paidOn)] : ['Due', asDate(invoice.due)],
            ...(owed && payment ? [['Pay by Zelle to', payment.zelle], ...(made ? [['Zelle memo', `Invoice ${made.number}`]] : [])] : []),
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="text-sm text-muted">{name}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {made && !error && (
          <div className="overflow-hidden rounded-2xl border border-line bg-bg sm:h-[58svh] sm:overflow-y-auto">
            {file ? <PdfPages blob={file} label={`Invoice ${made.number}`} /> : <p className="px-4 py-16 text-center text-muted">Loading the invoice…</p>}
          </div>
        )}
        {!made && <p className="text-[15px] text-muted">There’s no PDF for this one. Message us and we’ll send you a copy.</p>}
        <Problem>{error}</Problem>
        {made && (
          <div className="flex gap-3 max-sm:*:flex-1 max-sm:*:px-2">
            <button type="button" disabled={!file} onClick={() => saveAs(file, made)} className={primary}>
              <Download className="size-[18px]" /> {file || error ? 'Download PDF' : 'Loading…'}
            </button>
            {made.url && (
              <a href={made.url} target="_blank" rel="noopener noreferrer" className={quiet}>
                Open online <ExternalLink className="size-4" />
              </a>
            )}
          </div>
        )}
      </div>
    </dialog>
  )
}

const FIRST = 5
const icon = 'grid size-9 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg disabled:opacity-50'

export function Invoices({ client, payment }) {
  const invoices = invoicesFor(client).filter((i) => i.amount > 0)
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState(null)
  const { busy, error, run } = useTask()
  return (
    <section className={`${box} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading icon={FileText} sub="View and download your invoices.">
          Invoice History
        </Heading>
        {invoices.length > FIRST && (
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="inline-flex h-10 items-center gap-2 rounded-xl bg-surface-2 px-4 text-sm font-medium transition hover:bg-line">
            {all ? 'Show less' : `View All (${invoices.length})`} <ArrowRight className={`size-4 transition ${all ? '-rotate-90' : ''}`} />
          </button>
        )}
      </div>
      {invoices.length ? (
        <table className="mt-5 w-full text-left text-[15px]">
          <thead className="text-sm text-muted">
            <tr className="bg-surface-2/50 [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-medium">
              <th className="hidden rounded-l-xl sm:table-cell">Date</th>
              <th className="max-sm:rounded-l-xl">Description</th>
              <th>Amount</th>
              <th className="hidden sm:table-cell">Status</th>
              <th className="rounded-r-xl">
                <span className="sr-only">View or download</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {(all ? invoices : invoices.slice(0, FIRST)).map((i) => {
              const made = waveInvoiceOf(client, i.id)
              const [what, period] = describe(i)
              return (
                <tr key={i.id} className="border-b border-line last:border-0 [&>td]:px-3 [&>td]:py-2.5">
                  <td className="hidden whitespace-nowrap sm:table-cell">{asDate(i.due)}</td>
                  <td>
                    <span className="block font-medium">{what}</span>
                    {period && <span className="hidden text-sm text-muted sm:block">{period}</span>}
                    <span className="mt-0.5 block text-sm text-muted sm:hidden">{asDate(i.due)}</span>
                  </td>
                  <td className="tabular-nums">
                    {exact.format(i.amount)}
                    <span className="mt-1 block sm:hidden">
                      <Status state={i.state} />
                    </span>
                  </td>
                  <td className="hidden sm:table-cell">
                    <Status state={i.state} />
                  </td>
                  <td>
                    <span className="flex justify-end gap-1">
                      <button type="button" onClick={() => setOpen(i)} aria-label={`View ${what}, ${asDate(i.due)}`} title="View" className={icon}>
                        <Eye className="size-[18px]" />
                      </button>
                      {made ? (
                        <button type="button" disabled={busy} onClick={() => run(async () => saveAs(await getPdf(client, made), made))} aria-label={`Download invoice ${made.number}`} title="Download PDF" className={icon}>
                          <Download className="size-[18px]" />
                        </button>
                      ) : (
                        <span className="size-9" />
                      )}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : (
        <p className="mt-5 text-muted">Your invoices show up here.</p>
      )}
      <Problem>{error}</Problem>
      {open && <InvoiceDialog client={client} invoice={open} payment={payment} onClose={() => setOpen(null)} />}
    </section>
  )
}

export function PaymentInstructions({ payment }) {
  return (
    <section className={`${box} p-5 sm:p-6`}>
      <Heading icon={CreditCard} sub="Send your payment with Zelle, from your bank’s app.">
        Payment Instructions
      </Heading>
      <div className="mt-5 grid items-center gap-x-8 gap-y-5 lg:grid-cols-[auto_1fr]">
        <div className="flex flex-wrap items-center gap-5">
          <span className="grid h-14 place-items-center rounded-xl bg-[#6d1ed4] px-6 text-xl font-bold tracking-tight text-white">Zelle</span>
          <div>
            <p className="text-sm text-muted">Send payment to this phone number</p>
            <p className="text-lg font-semibold">{payment.zelle}</p>
            {payment.zelleName && <p className="text-sm text-muted">The name shows as {payment.zelleName}</p>}
          </div>
          <CopyButton text={payment.zelle}>Copy Number</CopyButton>
        </div>
        <p className="flex items-start gap-3 text-[15px] text-muted lg:border-l lg:border-line lg:pl-8">
          <CircleHelp className="mt-0.5 size-5 shrink-0 text-accent" />
          <span>
            Write your invoice number in the Zelle memo so we know it’s yours. After you pay, your subscription is updated within 1–2 business days.{' '}
            <a href="/pay" target="_blank" rel="noopener" className="font-medium text-accent hover:underline">
              Full instructions
            </a>
          </span>
        </p>
      </div>
    </section>
  )
}
