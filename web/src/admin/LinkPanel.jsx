import { useState } from 'react'
import { Check, Copy, FileText, Link2, TriangleAlert } from 'lucide-react'
import { activeSites, clientTotals, day, hasNoTransaction, isClient, money, notLinked, portalLabel, siteName, siteStatusOf, titleOf, underTitle } from './shared.js'

const button = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition disabled:opacity-50'

// What two records have in common, to suggest the right one first.
const clean = (v) => (v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const digits = (v) => (v ?? '').replace(/\D/g, '').slice(-10)
const site = (v) => (v ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]
export function inCommon(a, b) {
  const same = (x, y) => Boolean(x) && x === y
  const at = (l) => l.email?.split('@')[1]
  return [
    same(a.email, b.email) && 'email',
    same(digits(a.phone), digits(b.phone)) && 'phone',
    same(clean(a.business), clean(b.business)) && 'business',
    same(clean(a.name), clean(b.name)) && 'name',
    [[a, b], [b, a]].some(([x, y]) => [site(x.domain), site(x.website)].some((s) => same(s, at(y)))) && 'website',
  ].filter(Boolean)
}

// A client's websites and the money behind them, in one line.
export function planLine(client) {
  const { paid, unpaid } = clientTotals(client)
  const only = client.sites.length === 1 ? client.sites[0] : null
  return [
    ...(only
      ? [
          only.domain || client.website || 'no website address saved',
          siteStatusOf(only.siteStatus) && `site ${siteStatusOf(only.siteStatus).label.toLowerCase()}`,
          only.plan || 'no plan name',
        ]
      : [`${client.sites.length} websites: ${client.sites.map(siteName).join(', ')}`]),
    `${money(activeSites(client).reduce((s, w) => s + (w.monthlyFee ?? 0), 0))}/mo`,
    `${money(paid)} paid`,
    unpaid > 0 && `${money(unpaid)} unpaid`,
  ].filter(Boolean).join(' · ')
}

// On a client's page, when their plan and their account aren't joined: choose the other half.
// Someone who just signed up has no plan yet: `onCreate` opens the form to set one up.
export default function LinkPanel({ lead, leads, actions, onCreate }) {
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const needsAccount = isClient(lead) && !lead.accountId
  if (!needsAccount && !hasNoTransaction(lead)) return null

  const others = leads
    .filter((l) => l.id !== lead.id && (needsAccount ? l.accountId : !l.accountId && l.status !== 'lost'))
    .map((l) => ({ l, common: inCommon(lead, l) }))
    .sort((a, b) => b.common.length - a.common.length || (needsAccount ? hasNoTransaction(b.l) - hasNoTransaction(a.l) : isClient(b.l) - isClient(a.l)))
  const wanted = search.trim().toLowerCase()
  const found = others.filter(({ l }) => [l.name, l.business, l.email, l.domain, l.website, l.phone].some((v) => v?.toLowerCase().includes(wanted)))

  async function link(other) {
    const [plan, account] = needsAccount ? [lead, other] : [other, lead]
    const joins = needsAccount && !hasNoTransaction(account) // they already have a website, or are ordering one
    const sees = joins ? 'It becomes another of their websites, with its own invoices, and they’ll see it when they log in.' : isClient(plan) ? 'They’ll see this plan, its invoices and its website when they log in.' : 'Their enquiry and account become one record.'
    if (!confirm(`Link ${titleOf(plan)} to the account of ${account.name} (${account.email})?\n\n${sees} Make sure it’s the same customer.`)) return
    setBusy(true)
    await actions.link(plan.id, account.id, joins)
    setBusy(false)
  }
  // Signing up with this address links them by itself. After #, so the address never reaches our server logs.
  async function copyLink() {
    const url = `${location.origin}/signup${lead.email ? `#email=${encodeURIComponent(lead.email)}` : ''}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      prompt('Copy this link:', url)
    }
  }

  const urgent = notLinked(lead)
  const choose = (
    <>
      {others.length > 5 && (
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search"
          placeholder="Search by name, email, phone or website"
          className="mt-4 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-[15px] outline-none focus:border-accent"
        />
      )}
      {others.length ? (
        <ul className="mt-4 flex max-h-96 flex-col gap-2 overflow-y-auto">
          {found.map(({ l, common }) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border border-line bg-surface px-4 py-3">
              <div className="min-w-0 text-[15px]">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {titleOf(l)}
                  {common.length > 0 && <span className="rounded-lg bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-400">Same {common.join(', ')}</span>}
                </p>
                <p className="text-sm break-words text-muted">
                  {underTitle(l)} ·{' '}
                  {needsAccount
                    ? hasNoTransaction(l) ? `signed up ${day.format(new Date(l.accountAt))} with ${portalLabel(l)}` : `has ${l.sites.map(siteName).join(', ') || 'an open order'}; this would be another website`
                    : isClient(l) ? planLine(l) : `enquired ${day.format(new Date(l.createdAt))}${l.plan ? ` about ${l.plan}` : ''}`}
                </p>
              </div>
              <button type="button" disabled={busy} onClick={() => link(l)} className={`${button} bg-invert text-invert-fg hover:-translate-y-0.5`}>
                <Link2 className="size-4" /> Link
              </button>
            </li>
          ))}
          {!found.length && <li className="text-sm text-muted">Nobody matches that.</li>}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">
          {needsAccount
            ? lead.email
              ? `There’s no account waiting to be linked. Send them the sign-up link: if they sign up with ${lead.email}, it links by itself.`
              : 'There’s no account waiting to be linked. Add their email address with Edit, then send them the sign-up link.'
            : 'No plans or enquiries are waiting for an account.'}
        </p>
      )}
    </>
  )
  return (
    <section aria-label="Link" className={`mt-6 rounded-2xl border px-5 py-4 ${urgent ? 'border-red-400/40 bg-red-400/5' : 'border-amber-400/40 bg-amber-400/5'}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3 text-[15px]">
          <TriangleAlert className={`mt-0.5 size-5 shrink-0 ${urgent ? 'text-red-400' : 'text-amber-400'}`} />
          <div>
            <p className="font-semibold">{needsAccount ? 'This transaction isn’t linked to a customer' : 'This client doesn’t have a plan or a website yet'}</p>
            <p className="mt-0.5 text-muted">
              {needsAccount ? planLine(lead) : 'Set up their website and plan, then create their first invoices.'}
            </p>
          </div>
        </div>
        {needsAccount && (
          <button type="button" onClick={copyLink} className={`${button} bg-surface-2 hover:bg-line`}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy sign-up link'}
          </button>
        )}
        {!needsAccount && (
          <button type="button" onClick={onCreate} className={`${button} bg-invert text-invert-fg hover:-translate-y-0.5`}>
            <FileText className="size-4" /> Create website invoice
          </button>
        )}
      </div>

      {needsAccount ? choose : others.length > 0 && (
        // Only for someone who signed up with a different email address than the one you have for them.
        <details className="mt-3 pl-8">
          <summary className="cursor-pointer text-sm text-muted hover:text-fg">Did they sign up with a different email? Link the plan they already have</summary>
          {choose}
        </details>
      )}
    </section>
  )
}
