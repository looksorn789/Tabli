import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Maximize2, Sparkles, X } from 'lucide-react'

// Example pictures of the kinds of website (see designs.js), which open in a pop-up.

const round = 'grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg'

// The pop-up. `designs` are the ones to step through; `onChoose(design)` adds a button to pick the one shown.
export function DesignViewer({ designs, start, note, chosen, onChoose, onClose }) {
  const ref = useRef(null)
  const [at, setAt] = useState(() => Math.max(0, designs.indexOf(start)))
  const design = designs[at]
  const move = (by) => setAt((i) => (i + by + designs.length) % designs.length)
  useEffect(() => ref.current.showModal(), [])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the dialog itself, not its content, is a click beside it.
      onClick={(e) => e.target === ref.current && ref.current.close()}
      onKeyDown={(e) => {
        if (designs.length > 1 && e.key === 'ArrowRight') move(1)
        if (designs.length > 1 && e.key === 'ArrowLeft') move(-1)
      }}
      aria-labelledby="design-title"
      className="m-auto max-h-[96svh] w-[min(96vw,68rem)] overflow-y-auto rounded-3xl border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-md"
    >
      <div>
        <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
          <div className="min-w-0" aria-live="polite">
            <h2 id="design-title" className="text-xl font-semibold tracking-tight">
              {design.name}
            </h2>
            <p className="text-sm text-muted">{design.text}</p>
          </div>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className={round}>
            <X className="size-5" />
          </button>
        </header>
        <img key={design.image} src={`/designs/${design.image}.webp`} alt={`Example of a design: ${design.name}`} className="mx-auto max-h-[68svh] w-full bg-bg object-contain" />
        <footer className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-1">
            {designs.length > 1 && (
              <>
                <button type="button" onClick={() => move(-1)} aria-label="Previous design" className={round}>
                  <ChevronLeft className="size-5" />
                </button>
                <button type="button" onClick={() => move(1)} aria-label="Next design" className={round}>
                  <ChevronRight className="size-5" />
                </button>
              </>
            )}
            <p className={`text-sm ${note?.(design) ? 'font-medium text-amber-500' : 'text-muted'}`}>{note?.(design) || 'An example of the style. Yours is designed for your business.'}</p>
          </div>
          {onChoose && (
            <button
              type="button"
              onClick={() => {
                onChoose(design)
                ref.current.close()
              }}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-[15px] font-medium text-white transition hover:bg-violet-700 sm:w-auto"
            >
              <Check className="size-4" /> {chosen === design ? 'Keep this one' : 'Choose this one'}
            </button>
          )}
        </footer>
      </div>
    </dialog>
  )
}

// The picture itself, as a button that opens the pop-up. "Fully custom" has no picture to open.
export function DesignPicture({ design, onOpen, children, className = '' }) {
  const frame = `relative block aspect-[16/10] w-full overflow-hidden ${className}`
  if (!design?.image) {
    return (
      <div className={`${frame} grid place-items-center bg-gradient-to-br from-violet-600/40 via-fuchsia-500/20 to-sky-500/30`}>
        <Sparkles className="size-8 text-fg/80" />
      </div>
    )
  }
  return (
    <button type="button" onClick={onOpen} aria-label={`See the ${design.name} example bigger`} className={`group/picture cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset ${frame}`}>
      <img src={`/designs/${design.image}-small.webp`} alt="" className="size-full object-cover object-top transition duration-500 group-hover/picture:scale-[1.04] motion-reduce:transition-none" />
      <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur transition group-hover/picture:bg-violet-600">
        <Maximize2 className="size-4" />
      </span>
      {children}
    </button>
  )
}

// One picture with its own pop-up, for showing what someone ordered.
export function DesignExample({ design, className }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <DesignPicture design={design} onOpen={() => setOpen(true)} className={className} />
      {open && <DesignViewer designs={[design]} start={design} onClose={() => setOpen(false)} />}
    </>
  )
}
