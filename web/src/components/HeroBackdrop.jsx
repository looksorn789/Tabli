import { site } from '../config.js'

// Slowly drifting color, with a code editor on the left and the website it builds on the right.
// The middle stays clear so the hero text is easy to read. Animations live in index.css.
const tint = {
  v: 'bg-violet-400/70',
  e: 'bg-emerald-400/60',
  s: 'bg-sky-400/60',
  a: 'bg-amber-300/60',
  f: 'bg-fg/25',
}
// [indent, ...[color, width]]
const code = [
  [0, ['v', 7], ['f', 12], ['s', 16]],
  [0, ['v', 7], ['f', 9], ['s', 20]],
  [0],
  [0, ['v', 10], ['e', 12], ['f', 4]],
  [1, ['v', 7], ['f', 14]],
  [2, ['f', 6], ['e', 9]],
  [3, ['s', 16], ['f', 8]],
  [3, ['s', 13], ['a', 10]],
  [2, ['f', 5]],
  [2, ['e', 10], ['f', 18]],
  [3, ['v', 6], ['a', 12], ['f', 9]],
  [3, ['f', 22]],
  [3, ['e', 8], ['s', 14]],
  [2, ['f', 6]],
  [1, ['f', 3]],
  [0],
  [0, ['v', 9], ['e', 8], ['f', 6]],
  [1, ['s', 19]],
  [1, ['a', 9], ['f', 13]],
  [0, ['f', 3]],
]

function CodePane() {
  return (
    <div className="flex gap-4 py-6 pr-4 pl-5">
      <div className="flex flex-col gap-[13px] pt-px">
        {code.map((_, i) => (
          <div key={i} className="h-2 w-3 rounded-full bg-fg/10" />
        ))}
      </div>
      <div className="flex flex-col gap-[13px]">
        {code.map(([indent, ...parts], i) => (
          <div key={i} className="flex h-2 gap-1.5" style={{ paddingLeft: indent * 20 }}>
            {parts.map(([c, w], j) => (
              <div
                key={j}
                className={`hero-type rounded-full ${tint[c]}`}
                style={{ width: w * 6, animationDelay: `${i * 0.22 + j * 0.12 - 3}s` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function PreviewPane() {
  return (
    <div className="flex flex-col gap-8 p-8">
      <div className="flex items-center justify-between">
        <div className="h-3.5 w-20 rounded-full bg-fg/40" />
        <div className="flex gap-4">
          {[12, 14, 10].map((w) => (
            <div key={w} className="h-2 rounded-full bg-fg/20" style={{ width: w * 4 }} />
          ))}
        </div>
        <div className="h-7 w-20 rounded-lg bg-fg/70" />
      </div>
      {/* The element "being edited", outlined like in a design tool. */}
      <div className="relative mx-auto mt-6 flex w-4/5 flex-col items-center gap-3 rounded-sm p-4 outline-2 outline-violet-400/70 outline-dashed">
        <span className="absolute -top-6 left-0 rounded bg-violet-500/80 px-1.5 text-[11px] leading-5 font-medium text-white">
          h1
        </span>
        <div className="h-6 w-full rounded-full bg-fg/55" />
        <div className="h-6 w-3/4 rounded-full bg-fg/55" />
      </div>
      <div className="mx-auto h-2.5 w-1/2 rounded-full bg-fg/20" />
      <div className="flex justify-center gap-3">
        <div className="h-9 w-28 rounded-xl bg-fg/80" />
        <div className="h-9 w-24 rounded-xl border border-fg/25" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex h-32 flex-col justify-end gap-2 rounded-xl bg-fg/[0.07] p-3">
            <div className="h-2 w-2/3 rounded-full bg-fg/25" />
            <div className="h-2 w-1/3 rounded-full bg-emerald-400/50" />
          </div>
        ))}
      </div>
    </div>
  )
}

function Panel({ label, className, children }) {
  return (
    <div className={`rounded-2xl border border-fg/15 bg-surface shadow-[0_40px_120px_rgb(0_0_0/0.35)] ${className}`}>
      <div className="flex items-center gap-2 border-b border-fg/10 px-5 py-3.5">
        <span className="size-3 rounded-full bg-fg/20" />
        <span className="size-3 rounded-full bg-fg/20" />
        <span className="size-3 rounded-full bg-fg/20" />
        <span className="ml-3 rounded-md bg-fg/[0.06] px-4 py-1 text-xs text-muted">{label}</span>
      </div>
      {children}
    </div>
  )
}

function Scene() {
  return (
    <>
      <div className="hero-glow absolute -top-[10%] -left-[10%] size-[46rem] bg-[radial-gradient(closest-side,rgb(139_92_246/0.38),transparent)]" />
      <div className="hero-glow absolute top-[20%] -right-[12%] size-[44rem] bg-[radial-gradient(closest-side,rgb(56_189_248/0.24),transparent)] [animation-delay:-8s]" />
      <div className="hero-glow absolute -bottom-[25%] left-[20%] size-[42rem] bg-[radial-gradient(closest-side,rgb(217_70_239/0.2),transparent)] [animation-delay:-15s]" />

      {/* Smaller screens have no room beside the text, so they only get the color. */}
      <div className="hidden opacity-75 xl:block">
        <div className="hero-float absolute top-[20%] -left-8">
          <Panel label="index.html" className="w-[470px] origin-left [transform:scale(0.8)_perspective(1400px)_rotateY(24deg)_rotateZ(-2deg)]">
            <CodePane />
          </Panel>
        </div>
        <div className="hero-float absolute top-[24%] -right-44 [animation-delay:-6s]">
          <Panel label="yourbusiness.com" className="w-[540px] [transform:perspective(1400px)_rotateY(-24deg)_rotateZ(2deg)]">
            <PreviewPane />
          </Panel>
        </div>
      </div>
    </>
  )
}

export default function HeroBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[100svh] min-h-[760px] overflow-hidden min-[1500px]:mask-x-from-90%"
    >
      {site.heroImage ? (
        <>
          <img src={site.heroImage} alt="" className="size-full object-cover" />
          <div className="absolute inset-0 bg-bg/60" />
        </>
      ) : (
        <Scene />
      )}
      {/* Keeps the area behind the text calm, then fades into the page. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_38%_55%_at_50%_50%,var(--bg)_45%,transparent_100%)] opacity-80" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent from-60% to-bg" />
    </div>
  )
}
