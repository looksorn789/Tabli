import { useEffect, useRef, useState } from 'react'
import { Lock } from 'lucide-react'

// A small browser window with a website in it: the real one when it can be shown, otherwise a drawing with its name.
// `check` (optional) asks the API whether the real one can be shown. Kept free of admin code, for the client portal.

const WIDTH = 1280 // the real website is drawn at this width, then shrunk
const HEIGHT = 800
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

export default function SitePreview({ name, domain, caption, muted, check }) {
  const real = useReal(domain, check)
  const [loaded, setLoaded] = useState(false)
  const [scale, setScale] = useState(0)
  const screen = useRef(null)
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / WIDTH))
    watch.observe(screen.current)
    return () => watch.disconnect()
  }, [])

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
      <div ref={screen} className="pointer-events-none relative overflow-hidden" style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
        <Drawing name={name} caption={caption} muted={muted} />
        {real && scale > 0 && (
          <iframe
            title=""
            tabIndex={-1}
            src={`https://${domain.replace(/^https?:\/\//i, '')}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin"
            onLoad={() => setLoaded(true)}
            className={`absolute top-0 left-0 origin-top-left border-0 bg-white transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})` }}
          />
        )}
      </div>
    </div>
  )
}
