import { ArrowRight, ArrowUpRight, CodeXml } from 'lucide-react'
import { services, site } from '../config.js'
import { serviceIcons } from './icons.js'
import PrimaryButton from './PrimaryButton.jsx'

function IconTile() {
  return (
    <span
      aria-hidden="true"
      className="mx-[0.12em] inline-grid size-[1.05em] -rotate-6 place-items-center rounded-[0.26em] border-2 border-dashed border-fg/30 bg-bg/40 align-[-0.14em] backdrop-blur transition-transform duration-500 hover:rotate-6"
    >
      <CodeXml className="size-[0.55em]" strokeWidth={2.5} />
    </span>
  )
}

export default function Hero({ onStart }) {
  return (
    <section
      id="top"
      className="relative flex min-h-[calc(100svh-5rem)] flex-col items-center justify-center px-4 py-20 text-center sm:min-h-[calc(100svh-6rem)]"
    >
      <p className="inline-flex items-center gap-2.5 rounded-xl border border-dashed border-fg/20 bg-bg/40 px-4 py-2 text-[15px] text-fg backdrop-blur">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
        </span>
        {site.badge}
      </p>

      <h1 className="mt-10 max-w-5xl text-[2.6rem] leading-[1.1] font-semibold tracking-[-0.035em] text-balance text-fg sm:text-6xl md:text-[4.5rem]">
        Websites <IconTile /> for small businesses -{' '}
        <span className="mt-3 block text-[0.6em] leading-tight">starting at $30/month + $300 upfront</span>
      </h1>

      <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-fg/75 sm:text-xl">
        We design, build, host, and maintain your website so you can focus on running your business.
      </p>

      <div className="mt-9 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
        <PrimaryButton onClick={onStart}>
          Get Started <ArrowRight className="size-5" />
        </PrimaryButton>
        <a href="#portfolio" className="group inline-flex items-center gap-1.5 text-[17px] font-medium text-fg">
          Browse Work
          <ArrowUpRight
            className="size-5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            strokeWidth={2}
          />
        </a>
      </div>

      <ul aria-label="What we do" className="mt-10 flex max-w-2xl flex-wrap justify-center gap-2">
        {services.map((s) => {
          const Icon = serviceIcons[s.icon]
          return (
            <li
              key={s.title}
              className="inline-flex items-center gap-2 rounded-full border border-fg/10 bg-bg/50 px-3.5 py-1.5 text-sm text-fg/80 backdrop-blur"
            >
              {Icon && <Icon className="size-4 text-accent" />}
              {s.title}
            </li>
          )
        })}
      </ul>

      <p className="mt-8 hidden text-[15px] text-muted md:block">
        Press <kbd className="font-sans text-fg">“B”</kbd> to book a call
      </p>

      <div aria-hidden="true" className="absolute bottom-8 left-8 hidden flex-col items-center gap-3 md:flex">
        <span className="h-16 w-px bg-gradient-to-b from-transparent to-fg/30" />
        <span className="font-mono text-[10px] tracking-[0.3em] text-muted [writing-mode:vertical-rl]">SCROLL</span>
      </div>
    </section>
  )
}
