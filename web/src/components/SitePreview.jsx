import { useEffect, useRef, useState } from 'react'
import { Lock } from 'lucide-react'

// A website on a screen: its real landing page when that can be shown, then the pictures uploaded for it, one below the
// other and scrolling, or as slides. With neither, it's a drawing with its name. `pictures` are their ids and `getPictures` asks for their addresses; `check` asks the API whether the real one
// can be shown. All three are optional. Kept free of admin code, for the client portal.

const WIDTH = 1280 // the real website is drawn at this width, then shrunk
const HEIGHT = 720 // the shape of an HD screen
const answers = new Map() // address -> promise, so going back and forth doesn't ask again

// The same website always gets the same colours.
const hueOf = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)

function Drawing({ name, caption, muted }) {
  const hue = 225 + (hueOf(name) % 110) // blues to pinks, near Tabli's purple
  return (
    <div
      className={`absolute inset-0 flex flex-col text-white ${muted ? 'opacity-50 grayscale' : ''}`}
      style={{
        background: `radial-gradient(90% 90% at 85% 0%, hsl(${hue + 40} 85% 62% / .9), transparent 60%), radial-gradient(80% 90% at 0% 100%, hsl(${hue - 25} 85% 55% / .85), transparent 60%), hsl(${hue} 55% 17%)`,
      }}
    >
      <div className="flex items-center justify-between px-[6%] pt-[4%]">
        <span className="h-1.5 w-8 rounded-full bg-white/70" />
        <span className="flex items-center gap-2">
          <span className="h-1 w-5 rounded-full bg-white/35" />
          <span className="h-1 w-5 rounded-full bg-white/35" />
          <span className="h-3 w-8 rounded-full bg-white/80" />
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="line-clamp-2 text-lg leading-tight font-semibold tracking-tight break-words sm:text-xl">{name}</p>
        {caption && <p className="mt-1.5 text-xs text-white/75">{caption}</p>}
      </div>
      <div className="grid grid-cols-3 gap-[3%] px-[6%]">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-9 rounded-t-lg border border-b-0 border-white/15 bg-white/10" />
        ))}
      </div>
    </div>
  )
}

function useReal(domain, check) {
  const [ok, setOk] = useState(false)
  const latest = useRef(check)
  useEffect(() => {
    latest.current = check
  })
  const wanted = Boolean(domain && check)
  useEffect(() => {
    setOk(false)
    if (!wanted) return
    let here = true
    if (!answers.has(domain)) {
      answers.set(domain, latest.current().catch(() => (answers.delete(domain), false)))
    }
    answers.get(domain).then((yes) => here && setOk(yes))
    return () => {
      here = false
    }
  }, [domain, wanted])
  return ok
}

function usePictures(ids, getPictures) {
  const [list, setList] = useState([]) // [{ id, url }]
  const latest = useRef(getPictures)
  useEffect(() => {
    latest.current = getPictures
  })
  const key = ids?.join() ?? ''
  useEffect(() => {
    if (!key) return setList([])
    let here = true
    latest.current().then((l) => here && setList(l), () => {})
    return () => {
      here = false
    }
  }, [key])
  return [list, (id) => setList((l) => l.filter((p) => p.id !== id))]
}

// One picture, enlarged to fill the whole screen, whatever its own size. What doesn't fit is cut off at the sides or bottom.
// Only a screenshot of a whole long page keeps its length, when scrolling (`long`).
function Shot({ url, onError, long }) {
  const [page, setPage] = useState(false)
  const measure = ({ currentTarget: { naturalWidth: w, naturalHeight: h } }) => {
    const phone = w <= 1320 && h > w * 1.5 && h < w * 2.4
    setPage(h > w && !phone)
  }
  return <img src={url} alt="" draggable={false} onLoad={measure} onError={onError} className={`block w-full ${long && page ? '' : 'h-full object-cover object-top'}`} />
}

const REST = 1200 // stays this long at the top and at the end
const PACE = 3000 // to move by one screen
const STAY = 2800 // on each one, when they're slides

// `first` goes above them.
function Pictures({ first, list, drop, still, browse, muted }) {
  const box = useRef(null)
  const count = still ? (first ? 0 : 1) : list.length
  useEffect(() => {
    const el = box.current
    if (still || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame
    let seen = false
    let held = false // a mouse is over it, so they're looking or scrolling by themselves
    let at = 0
    let last = 0
    let from = performance.now() + REST
    const step = (now) => {
      frame = requestAnimationFrame(step)
      const passed = Math.min(now - last, 100)
      last = now
      const end = el.scrollHeight - el.clientHeight
      if (!seen || held || now < from || end < 2) return
      if (at >= end) {
        at = 0
        from = now + REST
        el.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      at = Math.min(end, at + (el.clientHeight * passed) / PACE)
      el.scrollTop = at
      if (at >= end) from = now + REST
    }
    const watch = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting))
    watch.observe(el)
    const hold = () => (held = true)
    const release = () => {
      held = false
      at = el.scrollTop
      from = performance.now() + REST / 2
    }
    el.addEventListener('pointerenter', hold)
    el.addEventListener('pointerleave', release)
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      el.removeEventListener('pointerenter', hold)
      el.removeEventListener('pointerleave', release)
    }
  }, [still, count])
  return (
    <div
      ref={box}
      tabIndex={-1}
      onClick={typeof browse === 'function' ? browse : undefined}
      // Not with a finger: it would catch on these while scrolling the page.
      className={`scroll-row absolute inset-0 bg-white outline-none [overflow-anchor:none] ${still ? 'overflow-hidden' : 'overflow-y-auto'} ${browse ? 'pointer-fine:pointer-events-auto' : ''} ${typeof browse === 'function' ? 'cursor-pointer' : ''} ${muted ? 'opacity-60 grayscale' : ''}`}
    >
      {first}
      {list.slice(0, count).map(({ id, url }) => (
        <Shot key={id} url={url} onError={() => drop(id)} long />
      ))}
    </div>
  )
}

// The same, but one at a time, sliding sideways to the next by itself.
function Slides({ first, list, drop, muted }) {
  const box = useRef(null)
  const [at, setAt] = useState(0)
  const count = list.length + (first ? 1 : 0)
  const now = at % count
  useEffect(() => {
    if (count < 2) return
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const next = (now + 1) % count
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const slide = (i, from, to) => box.current.children[i].animate([{ transform: `translateX(${from}%)`, visibility: 'visible' }, { transform: `translateX(${to}%)`, visibility: 'visible' }], { duration: 500, easing: 'cubic-bezier(.4,0,.2,1)' })
        slide(now, 0, -100)
        slide(next, 100, 0)
      }
      setAt(next)
    }, STAY)
    return () => clearInterval(timer)
  }, [now, count])
  const slide = (i) => `absolute inset-0 ${i === now ? '' : 'invisible'}`
  return (
    <div ref={box} data-slides className={`absolute inset-0 overflow-hidden bg-white ${muted ? 'opacity-60 grayscale' : ''}`}>
      {first && (
        <div key="first" className={slide(0)}>
          {first}
        </div>
      )}
      {list.map(({ id, url }, i) => (
        <div key={id} className={slide(first ? i + 1 : i)}>
          <Shot url={url} onError={() => drop(id)} />
        </div>
      ))}
    </div>
  )
}

// `slides` shows one at a time instead of scrolling. `still` is for small ones: only what comes first, not moving. With `browse`, a mouse can scroll the pictures; it can also
// be what clicking them does.
// `fill` makes it as tall as the box it's in, instead of the shape of a laptop's screen.
export function SiteScreen({ name, domain, caption, muted, check, pictures, getPictures, still, browse, slides, fill }) {
  const real = useReal(domain, check)
  const [shown, drop] = usePictures(pictures, getPictures)
  const [loaded, setLoaded] = useState(false)
  const [box, setBox] = useState({ width: 0, height: 0 })
  const scale = box.width / WIDTH
  const screen = useRef(null)
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }))
    watch.observe(screen.current)
    return () => watch.disconnect()
  }, [])

  const drawing = <Drawing name={name} caption={caption} muted={muted} />
  const landing = real && scale > 0 && (
    <div className="relative overflow-hidden" style={{ height: box.height }}>
      {drawing}
      <iframe
        title=""
        tabIndex={-1}
        src={`https://${domain.replace(/^https?:\/\//i, '')}`}
        loading="lazy"
        scrolling="no"
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin"
        onLoad={() => setLoaded(true)}
        className={`pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        style={{ width: WIDTH, height: box.height / scale, transform: `scale(${scale})` }}
      />
    </div>
  )

  return (
    <div ref={screen} aria-hidden="true" className={`pointer-events-none relative overflow-hidden select-none ${fill ? 'size-full' : ''}`} style={fill ? undefined : { aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
      {shown.length > 0 && slides ? <Slides first={landing} list={shown} drop={drop} muted={muted} /> : shown.length > 0 ? <Pictures first={landing} list={shown} drop={drop} still={still} browse={browse} muted={muted} /> : landing || drawing}
    </div>
  )
}

// In a small browser window.
export default function SitePreview({ domain, ...screen }) {
  return (
    <div aria-hidden="true" className="w-full overflow-hidden rounded-xl border border-line bg-surface-2 shadow-[0_24px_48px_-16px_rgb(0_0_0/.55)] select-none">
      <div className="flex h-7 items-center gap-1.5 border-b border-line px-3">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-2 rounded-full bg-fg/20" />
        ))}
        <span className="mx-auto flex h-4 max-w-[65%] min-w-0 items-center gap-1 rounded-md bg-bg px-2 text-[10px] text-muted">
          {domain && <Lock className="size-2.5 shrink-0" />}
          <span className="truncate">{domain?.replace(/^https?:\/\//i, '') || 'No address yet'}</span>
        </span>
        <span className="w-8" />
      </div>
      <SiteScreen domain={domain} {...screen} />
    </div>
  )
}
