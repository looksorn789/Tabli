import { useState } from 'react'
import { ArrowRight, Ban, CalendarDays, Check, ChevronDown, Crown, Info, RefreshCw } from 'lucide-react'
import { ADD_ONS, billingStart, choosesAddOn, dayOf, limitsOf, today } from '../../../api/src/billing.js'
import { Emphasis } from '../components/Sections.jsx'
import { money } from '../admin/shared.js'
import { Glow } from './art.jsx'
import { Menu } from './Menus.jsx'
import { asDate, nextMonthly } from './site.jsx'
import { Heading, box, primary } from './ui.jsx'

// The plan a website is on, and moving it to a higher one. There's no going down: that isn't offered.

const show = (id) => document.getElementById(id)?.scrollIntoView({ block: 'center' })
const choice = 'flex w-full px-4 py-2.5 text-left text-[15px] outline-none transition hover:bg-surface-2 focus-visible:bg-surface-2'

export function PlanCard({ client, plans }) {
  const active = client.status === 'won'
  const plan = plans.find((p) => p.name === client.plan)
  const order = client.orders.findLast((o) => o.status === 'paid' && o.plan === client.plan)
  const features = order?.features?.length ? order.features : (plan?.features ?? []) // what they ordered, if they ordered it here
  // Clients on the original terms keep what they agreed to then.
  const limits = active && client.managed ? (order?.limits ?? limitsOf(plan ?? { name: client.plan })) : ''
  const ending = active && client.cancelRequest
  const next = active && !ending && client.monthlyFee != null && nextMonthly(client)
  const [label, style, dot] = !active ? ['Ended', 'bg-fg/10 text-muted', 'bg-fg/40'] : ending ? ['Ending', 'bg-amber-400/15 text-amber-400', 'bg-amber-400'] : ['Active', 'bg-emerald-400/15 text-emerald-500', 'bg-emerald-500']
  const date = !active
    ? client.cancelledAt && ['Ended on', asDate(dayOf(client.cancelledAt))]
    : ending
      ? ['Last day', asDate(client.cancelRequest.endsOn)]
      : next
        ? [billingStart(client) > today() ? 'First billing date' : 'Next billing date', asDate(next)]
        : client.monthlyFee != null && ['Monthly billing', 'Starts at launch']
  return (
    // Its menu must be able to reach outside, so the circles have their own box to stay in.
    <section aria-label="Your plan" className="relative rounded-2xl border border-line bg-surface">
      <span className="absolute inset-0 overflow-hidden rounded-2xl">
        <Glow className="-top-64 left-[22%] size-96 opacity-60" />
      </span>
      <div className="relative grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.5fr_1fr] xl:grid-cols-[1.7fr_1fr_1.1fr]">
        <div>
          <p className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${style}`}>
            <span className={`size-2 rounded-full ${dot}`} /> {label}
          </p>
          <h3 className="mt-2 text-2xl font-semibold tracking-tight">{client.plan ? `${client.plan} Plan` : 'No plan set'}</h3>
          {plan?.for && <p className="text-[15px] text-muted">{plan.for}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4">
            {client.monthlyFee != null && (
              <p className="text-4xl font-bold tracking-tight">
                {money(client.monthlyFee)}
                <span className="ml-1.5 text-base font-normal tracking-normal text-muted">/month</span>
              </p>
            )}
            {date && (
              <p className="flex items-center gap-3 sm:border-l sm:border-line sm:pl-8">
                <CalendarDays className="size-6 shrink-0 text-accent" />
                <span>
                  <span className="block text-sm text-muted">{date[0]}</span>
                  <span className="block text-lg font-medium">{date[1]}</span>
                </span>
              </p>
            )}
          </div>
          {active && (
            <div className="mt-5 w-fit">
              <Menu
                label="Manage plan"
                buttonClass="inline-flex h-11 items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-5 text-[15px] font-medium transition hover:bg-accent/20"
                panelClass="top-full left-0 mt-2 w-56 py-1.5"
                button={
                  <>
                    Manage Plan <ChevronDown className="size-4" />
                  </>
                }
              >
                <button type="button" role="menuitem" onClick={() => show('change-plan')} className={choice}>
                  Upgrade
                </button>
                <button type="button" role="menuitem" onClick={() => show('cancel')} className={choice}>
                  {ending ? 'Keep my subscription' : 'Cancel subscription'}
                </button>
              </Menu>
            </div>
          )}
        </div>
        {features.length > 0 && (
          <ul className="flex flex-col justify-center gap-3">
            {features.map((f) => (
              <li key={f} className="flex items-start gap-3 text-[15px]">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-violet-600 text-white">
                  <Check className="size-3" strokeWidth={3} />
                </span>
                {/* "Stripe or domain email" says which, once they chose. */}
                <span>{order?.addOn && choosesAddOn({ features: [f] }) ? ADD_ONS[order.addOn] : <Emphasis text={f} />}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="self-center rounded-2xl border border-accent/25 bg-accent/10 p-5 lg:col-span-2 xl:col-span-1">
          <p className="flex items-center gap-2.5 font-semibold">
            <Info className="size-5 text-accent" /> Plan Details
          </p>
          <dl className="mt-3 flex flex-col gap-2 text-[15px]">
            {[
              ['Setup paid', money(client.oneTimePaid)],
              ...(active && plan ? [['Content updates', `${plan.updatesPerMonth} a month`]] : []),
              ...(active && !client.launchedOn && client.estimatedStart ? [['Estimated start', asDate(client.estimatedStart)]] : []),
              ...(active && !client.launchedOn && client.estimatedLaunch ? [['Estimated launch', asDate(client.estimatedLaunch)]] : []),
            ].map(([name, value]) => (
              <div key={name} className="flex justify-between gap-4">
                <dt className="text-muted">{name}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {limits && (
            <p className="mt-3 flex items-start gap-2 border-t border-accent/20 pt-3 text-sm text-muted">
              <Ban className="mt-0.5 size-4 shrink-0 text-amber-500" /> {limits}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

export function ChangePlan({ client, plans, order, onChoose }) {
  const higher = client.monthlyFee == null ? [] : plans.filter((p) => p.name !== client.plan && p.monthly.now > client.monthlyFee)
  const [name, setName] = useState(null)
  const picked = higher.find((p) => p.name === name) ?? higher[0]
  const setupSettled = !client.buildFee || ['paid', 'void'].includes(client.payments.build?.status)
  const blocked = order
    ? 'You already have an order open. See it above.'
    : client.cancelRequest
      ? 'Your subscription is ending. Keep it first, then you can upgrade.'
      : !setupSettled
        ? 'You can upgrade once your setup invoice is paid.'
        : ''
  const tile = 'relative flex flex-col rounded-2xl border p-4'
  return (
    <section id="change-plan" className={`${box} p-5 sm:p-6`}>
      <Heading icon={RefreshCw} sub={higher.length ? 'Upgrade anytime. You only pay the difference.' : 'You have everything we offer.'}>
        {higher.length ? 'Upgrade Your Plan' : 'You’re on our top plan'}
      </Heading>
      {higher.length > 0 && (
        <>
          <div role="radiogroup" aria-label="Plan" className="mt-6 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
            <div className={`${tile} border-line bg-surface-2/40`}>
              <span className="flex items-center justify-between gap-2 font-semibold">
                {client.plan || 'Now'} <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-medium text-emerald-500">Your plan</span>
              </span>
              <span className="mt-2 text-2xl font-semibold tracking-tight">
                {money(client.monthlyFee)}
                <span className="ml-1 text-sm font-normal tracking-normal text-muted">/month</span>
              </span>
            </div>
            {higher.map((p) => {
              const on = p === picked && !blocked
              return (
                <label key={p.name} className={`${tile} transition has-focus-visible:ring-2 has-focus-visible:ring-accent ${blocked ? 'border-line opacity-60' : 'cursor-pointer'} ${on ? 'border-accent bg-accent/10' : 'border-line hover:border-accent/50'}`}>
                  <span className="flex items-center justify-between gap-2 font-semibold">
                    <span className="flex items-center gap-2">
                      <Crown className="size-4 text-accent" /> {p.name}
                    </span>
                    <input type="radio" name="upgrade" value={p.name} checked={on} disabled={Boolean(blocked)} onChange={() => setName(p.name)} className="size-4 accent-accent outline-none" />
                  </span>
                  <span className="mt-2 text-2xl font-semibold tracking-tight">
                    {money(p.monthly.now)}
                    <span className="ml-1 text-sm font-normal tracking-normal text-muted">/month</span>
                  </span>
                  <span className="mt-0.5 text-sm text-muted">+ {money(Math.max(0, p.build.now - client.oneTimePaid))} once</span>
                </label>
              )
            })}
          </div>
          {blocked ? (
            <p className="mt-4 text-[15px] text-muted">{blocked}</p>
          ) : (
            <button type="button" onClick={() => onChoose(picked)} className={`group mt-4 w-full ${primary}`}>
              Upgrade to {picked.name} <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </button>
          )}
        </>
      )}
    </section>
  )
}
