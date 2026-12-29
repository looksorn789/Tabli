import { site } from '../config.js'

export default function Logo() {
  function onClick(e) {
    // Already on the home page: glide to the top instead of reloading.
    if (location.pathname === '/' || location.pathname === '/index.html') {
      e.preventDefault()
      history.replaceState(null, '', '/')
      window.scrollTo({ top: 0 })
    }
  }

  return (
    <a
      href="/"
      onClick={onClick}
      aria-label={`${site.brand} home`}
      className="group font-logo text-[26px] leading-none font-bold tracking-[-0.04em]"
    >
      <span className="bg-gradient-to-br from-fg from-35% to-violet-500 bg-clip-text text-transparent">
        {site.brand}
      </span>
      <span className="inline-block text-accent transition-transform duration-300 group-hover:-translate-y-1">.</span>
    </a>
  )
}
