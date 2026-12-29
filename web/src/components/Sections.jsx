import { OWNERSHIP, PROMISE } from '../../../api/src/billing.js'
import { Check, Plus } from 'lucide-react'
import { about, faqs, services } from '../config.js'
import { useSettings } from '../useSettings.js'
import { serviceIcons } from './icons.js'
import PrimaryButton from './PrimaryButton.jsx'

export function SectionHeading({ eyebrow, title, intro, center = false }) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <p className="text-sm font-medium tracking-[0.2em] text-accent uppercase">{eyebrow}</p>
      <h2 className="mt-3 text-4xl leading-[1.1] font-semibold tracking-[-0.03em] text-balance sm:text-5xl">{title}</h2>
      {intro && <p className="mt-4 text-lg leading-relaxed text-muted">{intro}</p>}
    </div>
  )
}

const section = 'scroll-mt-4 border-t border-dashed border-line px-4 py-24 sm:px-10 sm:py-28'

export function About() {
  return (
    <section id="about" className={section}>
      <SectionHeading eyebrow="About" title={about.title} intro={about.text} />
      {/* Phones: a row you swipe through, with the next card peeking in. Wider screens: a grid. */}
      <div className="scroll-row -mx-4 mt-10 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:mt-14 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
        {services.map((s) => {
          const Icon = serviceIcons[s.icon]
          return (
            <div key={s.title} className="w-[78%] shrink-0 snap-start scroll-ml-4 rounded-3xl border border-line bg-surface p-6 sm:w-auto">
              <span className="grid size-11 place-items-center rounded-xl bg-accent/15 text-accent">
                {Icon && <Icon className="size-5" />}
              </span>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.text}</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

const money = (n) => `$${n.toLocaleString('en-US')}`

// "Stripe *or* domain email" → "or" in bold.
export function Emphasis({ text }) {
  return text.split('*').map((part, i) =>
    i % 2 ? (
      <strong key={i} className="font-semibold text-fg">
        {part}
      </strong>
    ) : (
      part
    ),
  )
}

function Price({ label, price, per }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">{label}</p>
      {/* The regular price gets its own line, so $1,000 fits and every card's prices line up. */}
      <p className="mt-2 h-6 text-[17px] text-muted/80">
        {price.was && <s aria-label={`Regular price ${money(price.was)}`}>{money(price.was)}</s>}
      </p>
      <p className="flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight">{money(price.now)}</span>
        {per && <span className="text-[15px] text-muted">{per}</span>}
      </p>
    </div>
  )
}

// Column layout by how many plans there are (full class names, so Tailwind includes them).
const planGrid = {
  1: 'max-w-md',
  2: 'max-w-4xl lg:grid-cols-2',
  3: 'max-w-6xl lg:grid-cols-3',
  4: 'max-w-6xl lg:grid-cols-2 xl:grid-cols-4',
  5: 'max-w-6xl lg:grid-cols-3',
  6: 'max-w-6xl lg:grid-cols-3',
}

export function Pricing({ onStart }) {
  // Plans come from the admin Settings page; until they load, keep the space so the page doesn't jump.
  const settings = useSettings()
  const plans = settings?.plans ?? []

  return (
    <section id="pricing" className={section}>
      <div className="flex flex-col items-center">
        <SectionHeading
          center
          eyebrow="Pricing"
          title="Simple pricing, no surprises"
          intro="One build fee to design and launch your site, then a flat monthly fee for a managed website: hosting, security, updates and support."
        />
        {settings?.pricingPromo && (
          <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-sm font-medium text-fg">
            <span className="size-1.5 rounded-full bg-accent" />
            {settings.pricingPromo}
          </p>
        )}
      </div>

      {!settings && <div aria-busy="true" aria-label="Loading prices" className="mx-auto mt-14 h-[560px] max-w-6xl rounded-3xl bg-surface/50" />}

      <div className={`mx-auto mt-14 grid gap-5 ${planGrid[plans.length] ?? planGrid[3]}`}>
        {plans.map((p) => (
          <div
            key={p.name}
            className={`relative flex flex-col rounded-3xl border p-7 ${
              p.featured ? 'border-accent/60 bg-surface shadow-[0_0_60px_-20px_var(--accent)]' : 'border-line bg-surface'
            }`}
          >
            {p.featured && (
              <span className="absolute -top-3 left-7 rounded-full bg-accent px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase">
                {p.featured}
              </span>
            )}
            <h3 className="text-xl font-semibold">{p.name}</h3>
            <p className="mt-1 min-h-12 text-[15px] text-muted">{p.for}</p>
            <div className="mt-6 grid grid-cols-2 gap-4">
              <Price label="Build fee" price={p.build} />
              <Price label="Monthly" price={p.monthly} per="/mo" />
            </div>
            <PrimaryButton size="sm" onClick={() => onStart(p.name)} className="mt-7 w-full">
              Get Started
            </PrimaryButton>
            <ul className="mt-7 flex flex-col gap-3 border-t border-line pt-7 text-[15px] text-fg/85">
              {p.features.map((f) => (
                <li key={f} className="flex gap-3">
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                  <span>
                    <Emphasis text={f} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <p className="mx-auto mt-10 max-w-3xl text-center text-[15px] leading-relaxed text-fg/85">
        {PROMISE} {OWNERSHIP}
      </p>
      {settings?.pricingNote && <p className="mt-3 text-center text-[15px] text-muted">{settings.pricingNote}</p>}
    </section>
  )
}

export function Faq() {
  return (
    <section id="faq" className={section}>
      <SectionHeading center eyebrow="FAQ" title="Questions, answered" />
      <div className="mx-auto mt-12 flex max-w-3xl flex-col gap-3">
        {faqs.map((f) => (
          <details key={f.q} className="group rounded-2xl border border-line bg-surface open:bg-surface-2">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-[17px] font-medium [&::-webkit-details-marker]:hidden">
              {f.q}
              <Plus className="size-5 shrink-0 text-muted transition-transform group-open:rotate-45" />
            </summary>
            <p className="-mt-1 px-6 pb-6 leading-relaxed text-muted">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
