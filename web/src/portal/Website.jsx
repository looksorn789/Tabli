import { ArrowRight, ExternalLink } from 'lucide-react'
import LaptopPreview from '../components/LaptopPreview.jsx'
import { openOrder } from '../admin/shared.js'
import SiteDashboard from './SiteDashboard.jsx'
import Subscription from './Subscription.jsx'
import { addressOf, asDate, screenOf, statusOfSite, typeOfSite } from './site.jsx'
import { Row } from './ui.jsx'

// My Website: a card for each of their websites, which opens into its own page (SiteDashboard.jsx).

// `wide` puts the details beside the picture, for when there's only one.
function SiteCard({ client, wide }) {
  const status = statusOfSite(client)
  const address = addressOf(client)
  const type = typeOfSite(client)
  return (
    <article
      className={`group relative grid content-start gap-x-8 rounded-3xl border border-line bg-surface p-4 transition duration-300 hover:border-accent/50 hover:shadow-[0_20px_60px_-24px_var(--accent)] sm:p-5 ${wide ? 'lg:grid-cols-[1.6fr_1fr]' : ''}`}
    >
      {/* Above the link that covers the card, so the pictures can be scrolled. Clicking them opens it too. */}
      <div className="pointer-events-none relative z-10">
        <LaptopPreview {...screenOf(client)} browse={() => (location.hash = `website/${client.id}`)}>
          {address && <span className="absolute bottom-3 left-3 max-w-[70%] truncate rounded-full bg-black/60 px-3 py-1 text-sm text-white backdrop-blur">{address}</span>}
        </LaptopPreview>
      </div>
      <div className="flex min-w-0 flex-col">
        <div className="mt-3 flex min-h-9 items-center justify-between gap-4 lg:mt-1">
          {status && <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${status.style}`}>{status.label}</span>}
          {address && (
            <a href={`https://${address}`} target="_blank" rel="noopener noreferrer" aria-label={`Open ${address}`} title="Open your website" className="relative z-10 -mr-2 ml-auto grid size-9 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg">
              <ExternalLink className="size-[18px]" />
            </a>
          )}
        </div>
        <h2 className="mt-2 mb-1 text-xl font-semibold tracking-tight break-words">{client.siteName}</h2>
        {type && <Row label="Website type">{type}</Row>}
        <Row label="Plan">{client.plan || (openOrder(client) ? `${openOrder(client).plan}, ordered` : 'Not set')}</Row>
        {client.launchedOn ? <Row label="Launched">{asDate(client.launchedOn)}</Row> : client.estimatedLaunch && <Row label="Estimated launch">{asDate(client.estimatedLaunch)}</Row>}
        {/* Its invisible edges cover the whole card, so clicking anywhere opens it. */}
        <a
          href={`#website/${client.id}`}
          aria-label={`Open ${client.siteName}`}
          className="mt-auto flex items-center gap-2 pt-4 text-[15px] font-medium text-accent outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-2 focus-visible:after:ring-accent"
        >
          View details <ArrowRight className="size-4 transition group-hover:translate-x-1" />
        </a>
      </div>
    </article>
  )
}

export default function Website({ data, go, save, id, section, path, uploader, logOut }) {
  const { client, websites } = data
  const several = websites.length > 1
  if (client.status === 'signup' && (client.id === id || !several)) {
    return (
      <div className="flex flex-col gap-6">
        <div>
          {several && (
            <a href="#website" className="text-sm text-muted hover:text-fg">
              My Websites <span aria-hidden="true">/</span>
            </a>
          )}
          <h1 className="text-3xl font-semibold tracking-tight">{several ? client.siteName : 'My Website'}</h1>
        </div>
        <Subscription data={data} save={save} />
      </div>
    )
  }
  if (client.id === id) return <SiteDashboard data={data} go={go} save={save} section={section} path={path} uploader={uploader} logOut={logOut} />
  return (
    // With several, the cards scroll in their own space below the title, and the page itself stays still.
    <div className={`flex flex-col gap-6 ${several ? 'min-h-80 flex-1' : ''}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">{several ? 'My Websites' : 'My Website'}</h1>
        {websites.some((w) => w.status === 'won') && (
          <a href="#support" className="text-[15px] font-medium text-accent hover:underline">
            Need another website? Ask us
          </a>
        )}
      </div>
      <div
        {...(several && { tabIndex: 0, role: 'region', 'aria-label': 'Your websites' })}
        className={`grid gap-6 ${several ? '-mx-2 min-h-0 flex-1 content-start overflow-y-auto overscroll-contain rounded-xl px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-accent md:grid-cols-2' : ''} ${websites.length > 2 ? '2xl:grid-cols-3' : ''}`}
      >
        {websites.map((w) => (
          <SiteCard key={w.id} client={w} wide={!several} />
        ))}
      </div>
    </div>
  )
}
