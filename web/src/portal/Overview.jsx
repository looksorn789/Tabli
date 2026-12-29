import { ArrowRight, Check } from 'lucide-react'
import { PROGRESS_STAGES, day, openOrder, when } from '../admin/shared.js'
import { Card, Row, primary } from './ui.jsx'

const asDate = (iso) => day.format(new Date(`${iso}T12:00`))

function Progress({ client }) {
  const current = client.progress.at(-1)
  const at = PROGRESS_STAGES.findIndex((s) => s.id === current?.stage)
  return (
    <Card title="Website progress">
      <ol className="flex flex-col">
        {PROGRESS_STAGES.map((s, i) => {
          const done = i < at || (i === at && s.id === 'live')
          const now = i === at
          return (
            <li key={s.id} aria-current={now ? 'step' : undefined} className="relative flex gap-4 pb-5 last:pb-0">
              {i < PROGRESS_STAGES.length - 1 && (
                <span aria-hidden="true" className={`absolute top-7 left-[13px] h-[calc(100%-1.75rem)] w-0.5 ${i < at ? 'bg-emerald-400/60' : 'bg-line'}`} />
              )}
              <span
                className={`relative grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                  done ? 'bg-emerald-400/20 text-emerald-400' : now ? 'bg-violet-600 text-white ring-4 ring-accent/20' : 'border-2 border-line text-muted'
                }`}
              >
                {done ? <Check className="size-4" strokeWidth={3} aria-label="Done" /> : i + 1}
              </span>
              <div className="pt-0.5">
                <p className={`font-medium ${now || done ? '' : 'text-muted'}`}>{s.label}</p>
                {now && (
                  <p className="mt-1 text-[15px] text-muted">
                    {current.note || s.client} <span className="whitespace-nowrap">Updated {when.format(new Date(current.at))}.</span>
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

const siteLabel = { building: 'Being built', live: 'Live', paused: 'Paused', offline: 'Offline' }

export default function Overview({ data, go }) {
  const { account, client } = data
  const order = openOrder(client)
  const active = client.status !== 'signup'
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">Hi, {account.firstName || client.name}</h1>

      {!active && (
        <Card>
          <h2 className="text-xl font-semibold tracking-tight">
            {!order ? 'Pick a plan to start your website' : order.status === 'awaiting_invoice' ? `Your ${order.plan} invoice is on its way` : `Your ${order.plan} invoice is ready to pay`}
          </h2>
          <p className="mt-2 text-muted">
            {!order
              ? 'Choose what fits your business. You only pay after we send you an invoice.'
              : order.status === 'awaiting_invoice'
                ? 'We’ll email it to you, and show here when it’s sent.'
                : 'Pay it with Zelle and your project goes into our build queue.'}
          </p>
          <button type="button" onClick={() => go('subscription')} className={`mt-5 ${primary}`}>
            {!order ? 'See plans' : order.status === 'awaiting_invoice' ? 'View your order' : 'How to pay'} <ArrowRight className="size-4" />
          </button>
        </Card>
      )}

      {active && (
        <div className="grid items-start gap-6 md:grid-cols-[1.4fr_1fr]">
          <Progress client={client} />
          <Card title="Your website">
            <Row label="Status">{client.status === 'cancelled' ? 'Subscription cancelled' : (siteLabel[client.siteStatus] ?? 'Getting started')}</Row>
            {client.domain && (
              <Row label="Address">
                <a href={`https://${client.domain}`} target="_blank" rel="noopener noreferrer" className="break-all text-accent hover:underline">
                  {client.domain}
                </a>
              </Row>
            )}
            {client.launchedOn ? (
              <Row label="Launched">{asDate(client.launchedOn)}</Row>
            ) : (
              <>
                {client.estimatedStart && <Row label="Estimated start">{asDate(client.estimatedStart)}</Row>}
                {client.estimatedLaunch && <Row label="Estimated launch">{asDate(client.estimatedLaunch)}</Row>}
              </>
            )}
            <Row label="Plan">{client.plan || 'Not set'}</Row>
            {client.status === 'won' && client.cancelRequest && <Row label="Subscription ends">{asDate(client.cancelRequest.endsOn)}</Row>}
          </Card>
        </div>
      )}
    </div>
  )
}
