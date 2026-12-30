import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, Images, X } from 'lucide-react'
import { projects } from '../config.js'
import PrimaryButton from './PrimaryButton.jsx'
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

function ProjectCard({ project, duplicate, onOpen }) {
  const Outline = outlines[project.kind] ?? StoreOutline
  const cover = project.images?.[0]
  const page = cover ? <img src={cover.src} alt="" loading="lazy" className="size-full object-cover object-top" /> : <Outline />

  return (
    // Padding instead of a flex gap keeps the two copies of the list exactly half the strip, so the loop is seamless.
    <div className={`pr-6 ${duplicate ? 'motion-reduce:hidden' : ''}`} aria-hidden={duplicate || undefined}>
      <figure
        className={`group relative h-[240px] w-[85vw] overflow-hidden rounded-3xl border sm:h-[380px] sm:w-[640px] ${
          project.framed
            ? 'flex items-center border-transparent bg-gradient-to-br from-zinc-400 via-zinc-700 to-zinc-500 p-5 sm:p-10'
            : 'border-line bg-surface'
        }`}
      >
        {project.framed ? (
          <div className="aspect-[1600/760] w-full overflow-hidden rounded-xl border border-white/10 bg-bg shadow-2xl">{page}</div>
        ) : (
          page
        )}
        <figcaption className="absolute bottom-4 left-4 rounded-full bg-black/70 px-3 py-1.5 text-sm text-white opacity-0 backdrop-blur transition group-focus-within:opacity-100 group-hover:opacity-100">
          {project.title} · {project.tag}
        </figcaption>
        {cover && (
          <button
            type="button"
            onClick={onOpen}
            tabIndex={duplicate ? -1 : undefined}
            aria-label={`See pictures of ${project.title}`}
            className="absolute inset-0 cursor-pointer rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
          />
        )}
      </figure>
    </div>
  )
}

const arrow =
  'absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/70 text-white backdrop-blur transition hover:bg-violet-600 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none sm:size-12'

// The pop-up: pick a website, then step through its pictures. It's dark in light mode too, so the pictures stand out.
function Gallery({ projects, start, onClose }) {
  const ref = useRef(null)
  const [project, setProject] = useState(start)
  const [at, setAt] = useState(0)
  const { title, tag, text, url, images } = project
  const step = (by) => (at + by + images.length) % images.length
  useEffect(() => ref.current.showModal(), [])
  // Load the pictures on either side, so the arrows feel instant.
  useEffect(() => {
    for (const i of [at + 1, at - 1 + images.length]) new Image().src = images[i % images.length].src
  }, [at, images])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the dialog itself, not its content, is a click beside it.
      onClick={(e) => e.target === ref.current && ref.current.close()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') setAt(step(1))
        if (e.key === 'ArrowLeft') setAt(step(-1))
      }}
      aria-label="Portfolio gallery"
      className="m-auto max-h-[96svh] w-[min(96vw,76rem)] overflow-y-auto rounded-3xl border border-white/10 bg-zinc-950 p-0 text-white shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-md"
    >
      <div className="p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div role="group" aria-label="Choose a website" className="flex flex-wrap gap-2 p-1">
            {projects.map((p) => (
              <button
                key={p.title}
                type="button"
                aria-pressed={p === project}
                onClick={() => {
                  setProject(p)
                  setAt(0)
                }}
                className={`rounded-full px-3 py-2 text-sm font-medium transition sm:px-4 sm:text-[15px] focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none ${
                  p === project ? 'bg-violet-600 text-white' : 'bg-white/10 text-zinc-300 hover:bg-white/20 hover:text-white'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => ref.current.close()}
            aria-label="Close"
            className="grid size-10 shrink-0 place-items-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="relative mt-4 aspect-[1600/760] max-h-[68svh] w-full overflow-hidden rounded-2xl bg-black">
          <img key={images[at].src} src={images[at].src} alt={`${title}: ${images[at].caption}`} className="size-full object-contain" />
          <button type="button" onClick={() => setAt(step(-1))} aria-label="Previous picture" className={`${arrow} left-2 sm:left-4`}>
            <ChevronLeft className="size-6" />
          </button>
          <button type="button" onClick={() => setAt(step(1))} aria-label="Next picture" className={`${arrow} right-2 sm:right-4`}>
            <ChevronRight className="size-6" />
          </button>
        </div>
        <div className="mt-4 flex items-start justify-between gap-6 px-1">
          <div>
            <h3 className="text-lg font-semibold tracking-tight">
              {title} <span className="font-normal text-zinc-400">· {tag}</span>
            </h3>
            <p className="mt-1 text-[15px] text-zinc-400">{text}</p>
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded text-[15px] font-medium text-violet-400 transition hover:text-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
              >
                {new URL(url).hostname} <ExternalLink className="size-4" />
              </a>
            )}
          </div>
          <p aria-live="polite" className="shrink-0 pt-1 text-right text-sm text-zinc-400">
            <span className="hidden sm:inline">{images[at].caption} · </span>
            <span className="tabular-nums">
              {at + 1} / {images.length}
            </span>
          </p>
        </div>
      </div>
    </dialog>
  )
}

const pictured = projects.filter((p) => p.images?.length)

export default function Showcase() {
  const [open, setOpen] = useState(null) // the project the gallery starts on
  return (
    <section id="portfolio" className="scroll-mt-4 border-t border-dashed border-line py-24 sm:py-28">
      <div className="px-4 sm:px-10">
        <SectionHeading
          eyebrow="Portfolio"
          title="Recent work"
          intro="Stores, web apps and launch pages, each designed and built from scratch."
        />
      </div>
      <div className="mt-14 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)] motion-reduce:overflow-x-auto">
        <div className="marquee flex w-max pl-6">
          {[...projects, ...projects].map((project, i) => (
            <ProjectCard key={i} project={project} duplicate={i >= projects.length} onOpen={() => setOpen(project)} />
          ))}
        </div>
      </div>
      {pictured.length > 0 && (
        <div className="mt-10 flex justify-center px-4">
          <PrimaryButton onClick={() => setOpen(pictured[0])}>
            <Images className="size-5" /> View more
          </PrimaryButton>
        </div>
      )}
      {open && <Gallery projects={pictured} start={open} onClose={() => setOpen(null)} />}
    </section>
  )
}
