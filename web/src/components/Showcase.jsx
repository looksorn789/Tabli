import { projects } from '../config.js'
import { SectionHeading } from './Sections.jsx'

// Outlines of a page, drawn when a project has no screenshot yet. Colors come from the theme tokens.
const block = 'rounded-md bg-fg/[0.07]'
const bar = 'h-2 rounded-full bg-fg/15'

function StoreOutline() {
  return (
    <div className="flex h-full flex-col gap-5 p-6">
      <div className="flex items-center justify-between">
        <div className="h-3 w-16 rounded-full bg-fg/30" />
        <div className="flex gap-3">
          {[10, 14, 12].map((w) => (
            <div key={w} className={bar} style={{ width: w * 4 }} />
          ))}
        </div>
      </div>
      <div className="grid flex-1 grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className={`${block} flex-1`} />
            <div className={`${bar} w-3/4`} />
            <div className="h-2 w-1/3 rounded-full bg-emerald-400/50" />
          </div>
        ))}
      </div>
    </div>
  )
}

function DashboardOutline() {
  return (
    <div className="flex h-full">
      <div className="flex w-1/5 flex-col gap-3 border-r border-fg/10 p-4">
        <div className="mb-3 size-6 rounded-full bg-emerald-400/50" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`${bar} w-4/5`} />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="h-3.5 w-2/5 rounded-full bg-fg/30" />
        <div className={`${block} flex flex-1 flex-col justify-end gap-2 p-3`}>
          <div className="h-1.5 rounded-full bg-fg/10">
            <div className="h-full w-2/5 rounded-full bg-emerald-400/70" />
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${block} flex h-14 flex-col justify-between p-2`}>
              <div className={`${bar} w-1/2`} />
              <div className="h-3 w-4 rounded-sm bg-fg/30" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function PricingOutline() {
  return (
    <div className="flex h-full flex-col items-center gap-3 p-6">
      <div className="h-3 w-14 rounded-full bg-emerald-400/40" />
      <div className="h-4 w-1/2 rounded-full bg-fg/30" />
      <div className="mb-2 h-4 w-1/3 rounded-full bg-fg/30" />
      <div className="grid w-full flex-1 grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`flex flex-col gap-2.5 rounded-xl border p-3 ${i === 1 ? 'border-emerald-400/40' : 'border-fg/10'} bg-fg/[0.04]`}
          >
            <div className="flex justify-between">
              <div className={`${bar} w-1/3`} />
              <div className="h-3 w-1/4 rounded-full bg-fg/30" />
            </div>
            <div className="mb-1 h-5 rounded-md bg-fg/80" />
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className={`${bar} w-4/5`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

const outlines = { store: StoreOutline, dashboard: DashboardOutline, pricing: PricingOutline }

function ProjectCard({ project, duplicate }) {
  const Outline = outlines[project.kind] ?? StoreOutline
  const page = project.image ? (
    <img src={project.image} alt={`${project.title} website`} className="size-full object-cover object-top" />
  ) : (
    <Outline />
  )

  return (
    // Padding instead of a flex gap keeps the two copies of the list exactly half the strip, so the loop is seamless.
    <div className={`pr-6 ${duplicate ? 'motion-reduce:hidden' : ''}`} aria-hidden={duplicate || undefined}>
      <figure
        className={`group relative h-[240px] w-[85vw] overflow-hidden rounded-3xl border sm:h-[380px] sm:w-[640px] ${
          project.framed
            ? 'border-transparent bg-gradient-to-br from-zinc-400 via-zinc-700 to-zinc-500 p-8 sm:p-14'
            : 'border-line bg-surface'
        }`}
      >
        {project.framed ? (
          <div className="size-full overflow-hidden rounded-xl border border-white/10 bg-bg shadow-2xl">{page}</div>
        ) : (
          page
        )}
        <figcaption className="absolute bottom-4 left-4 rounded-full bg-black/70 px-3 py-1.5 text-sm text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
          {project.title} · {project.tag}
        </figcaption>
      </figure>
    </div>
  )
}

export default function Showcase() {
  return (
    <section id="portfolio" className="scroll-mt-4 border-t border-dashed border-line py-24 sm:py-28">
      <div className="px-4 sm:px-10">
        <SectionHeading
          eyebrow="Portfolio"
          title="Recent work"
          intro="Stores, web apps and launch pages, each designed and built from scratch. Hover a card to see what it is."
        />
      </div>
      <div className="mt-14 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)] motion-reduce:overflow-x-auto">
        <div className="marquee flex w-max pl-6">
          {[...projects, ...projects].map((project, i) => (
            <ProjectCard key={i} project={project} duplicate={i >= projects.length} />
          ))}
        </div>
      </div>
    </section>
  )
}
