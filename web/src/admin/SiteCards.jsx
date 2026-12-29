import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { billingStart, needsTakingDown } from '../../../api/src/billing.js'
import SitePreview from '../components/SitePreview.jsx'
import { OrderBadge } from './Orders.jsx'
import { LATE, invoiceTotals, lateness, money, openOrder, siteName, siteStatusOf, stageOf, today, when } from './shared.js'
import { asDate } from './ui.jsx'

// How a website looks on a client's page: a small one on Overview, a big one with a preview on Websites, and the
// same big one, with buttons, at the top of its full details.

// What's most worth knowing about a website, in a word or two.
export function SiteBadge({ site }) {
  const s = siteStatusOf(site.siteStatus)
  if (site.status === 'cancelled') return <span className="rounded-lg bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-400">{needsTakingDown(site) ? 'Take offline' : 'Cancelled'}</span>
  if (site.cancelRequest) return <span className="rounded-lg bg-red-400/15 px-2 py-0.5 text-xs font-medium text-red-400">Ends {asDate(site.cancelRequest.endsOn)}</span>
  return s ? <span className={`rounded-lg px-2 py-0.5 text-xs font-medium ${s.style}`}>{s.label}</span> : null
}

const toRecord = (site) => site.orders?.some((o) => o.status === 'paid' && !o.reconciledAt)
const RecordBadge = () => <span className="rounded-lg bg-sky-400/15 px-2 py-0.5 text-xs font-medium text-sky-400">Record in Wave</span>
const lateText = ({ owed, days }) => `${money(owed)}, ${days} day${days === 1 ? '' : 's'} late`

export function SmallSiteCard({ site, onClick }) {
  const late = lateness(site)
  return (
    <button type="button" onClick={onClick} className="w-full rounded-2xl border border-line bg-surface px-5 py-4 text-left transition hover:border-fg/20 hover:bg-surface-2">
      <span className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 truncate font-semibold">{siteName(site)}</span>
        <SiteBadge site={site} />
        {openOrder(site) && <OrderBadge order={openOrder(site)} />}
        {toRecord(site) && <RecordBadge />}
      </span>
      <span className="mt-0.5 block text-sm text-muted">
        {site.plan || 'No plan'}
        {site.monthlyFee != null && ` · ${money(site.monthlyFee)}/mo`}
        {late.days > 0 && <span className={late.days >= LATE.pause ? 'font-medium text-red-400' : 'text-amber-400'}> · {lateText(late)}</span>}
      </span>
    </button>
  )
}

const DOT = { live: 'bg-emerald-400', building: 'bg-sky-400', paused: 'bg-amber-400', offline: 'bg-fg/30' }

const Fact = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="mt-0.5 truncate text-[15px] font-medium">{children}</dd>
  </div>
)

function Payments({ site }) {
  const late = lateness(site)
  const { billed, overdue, unpaid } = invoiceTotals(site)
  if (late.days > 0) return <span className={late.days >= LATE.pause ? 'text-red-400' : 'text-amber-400'}>{lateText(late)}</span>
  if (overdue > 0) return <span className="text-amber-400">{money(overdue)} overdue</span>
  if (unpaid > 0) return `${money(unpaid)} due`
  return billed ? 'Up to date' : <span className="text-muted">Nothing billed yet</span>
}

function launch(site) {
  if (site.launchedOn) return ['Launched', asDate(site.launchedOn)]
  if (site.estimatedLaunch) return ['Estimated launch', asDate(site.estimatedLaunch)]
  const billing = billingStart(site)
  return billing && billing <= today() ? ['Billing since', asDate(billing)] : ['Launched', <span className="text-muted">Not yet</span>]
}

// `check` asks whether the real website can be shown. With `onOpen` the whole card is a button; `children` go below.
export function SiteCard({ site, check, getPictures, onOpen, children }) {
  const name = siteName(site)
  const last = site.progress?.at(-1)
  const stage = stageOf(last?.stage)
  const status = siteStatusOf(site.siteStatus)
  const [launchLabel, launchDate] = launch(site)
  const up = site.siteStatus === 'live' || site.siteStatus === 'building' || !site.siteStatus
  const Heading = onOpen ? 'h3' : 'h2'
  return (
    <article
      className={`group relative grid overflow-hidden rounded-3xl border border-line bg-surface md:grid-cols-[1.05fr_1fr] ${
        onOpen ? 'transition duration-300 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[0_20px_60px_-24px_var(--accent)] motion-reduce:transform-none' : ''
      }`}
    >
      <div
        className="grid place-items-center border-b border-line bg-bg px-6 py-7 sm:px-9 sm:py-9 md:border-r md:border-b-0"
        style={{ backgroundImage: 'radial-gradient(color-mix(in srgb, var(--fg) 9%, transparent) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
      >
        <div className={`w-full max-w-lg ${onOpen ? 'transition duration-500 group-hover:scale-[1.02] motion-reduce:transform-none' : ''}`}>
          <SitePreview
            name={name}
            domain={site.domain}
            caption={!up ? status.label : site.siteStatus === 'live' ? null : (stage?.label ?? 'Coming soon')}
            muted={!up}
            check={up ? check : undefined}
            pictures={site.pictures}
            getPictures={getPictures}
            browse={!onOpen}
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-col p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Heading className="min-w-0 text-xl font-semibold tracking-tight break-words sm:text-2xl">{name}</Heading>
          {(site.status === 'cancelled' || site.cancelRequest) && <SiteBadge site={site} />}
          {openOrder(site) && <OrderBadge order={openOrder(site)} />}
          {toRecord(site) && <RecordBadge />}
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4">
          <Fact label="Address">
            {site.domain ? (
              <a
                href={`https://${site.domain.replace(/^https?:\/\//i, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="relative z-10 inline-flex max-w-full items-center gap-1 hover:text-accent"
              >
                <span className="truncate">{site.domain.replace(/^https?:\/\//i, '')}</span>
                <ArrowUpRight className="size-4 shrink-0 text-muted" />
              </a>
            ) : (
              <span className="text-muted">Not set</span>
            )}
          </Fact>
          <Fact label="Plan">
            {site.plan || 'No plan'}
            {site.monthlyFee != null && <span className="text-muted"> · {money(site.monthlyFee)}/mo</span>}
          </Fact>
          <Fact label="Status">
            <span className="inline-flex items-center gap-2">
              <span className={`size-2.5 rounded-[3px] ${DOT[site.siteStatus] ?? 'bg-fg/30'}`} />
              {status?.label ?? 'Not set'}
            </span>
          </Fact>
          <Fact label={launchLabel}>{launchDate}</Fact>
          <Fact label="Payments">
            <Payments site={site} />
          </Fact>
          <Fact label="Latest activity">
            {stage ? (
              <>
                {stage.label} <span className="text-muted">· {when.format(new Date(last.at))}</span>
              </>
            ) : (
              <span className="text-muted">None yet</span>
            )}
          </Fact>
        </dl>

        <div className="mt-6 border-t border-dashed border-line pt-5 md:mt-auto">
          {onOpen ? (
            // Its invisible edges cover the whole card, so clicking anywhere opens it.
            <button
              type="button"
              onClick={onOpen}
              aria-label={`Website details: ${name}`}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 text-[15px] font-medium outline-none transition group-hover:border-accent/50 after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-2 focus-visible:after:ring-accent focus-visible:after:ring-inset"
            >
              Website details <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">{children}</div>
          )}
        </div>
      </div>
    </article>
  )
}
