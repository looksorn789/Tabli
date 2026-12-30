import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { nav, site } from '../config.js'
import { isSignedIn } from '../portal/api.js'
import Logo from './Logo.jsx'
import PrimaryButton from './PrimaryButton.jsx'

// Which section is in the middle of the screen, so its tab can be highlighted.
function useActiveSection(ids) {
  const [active, setActive] = useState(null)
  const key = ids.join()

  useEffect(() => {
    if (!key) return
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    )
    key.split(',').forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [key])

  return active
}

const rainbow =
  'bg-[linear-gradient(90deg,var(--color-indigo-600),var(--color-violet-600),var(--color-fuchsia-600),var(--color-pink-600),var(--color-violet-600),var(--color-indigo-600))] bg-[length:200%_100%] font-medium text-white transition-all duration-500 hover:bg-[position:100%_0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

// On the home page the tabs scroll to sections; on other pages they link back to the home page.
export default function Navbar({ onStart }) {
  const home = Boolean(onStart)
  const active = useActiveSection(home ? ['top', ...nav.map((n) => n.id)] : [])
  const [menuOpen, setMenuOpen] = useState(false)
  const account = isSignedIn() ? { href: '/portal', label: 'Dashboard' } : { href: '/signup', label: 'Sign up' }
  const href = (id) => (home ? `#${id}` : `/#${id}`)
  const start = home ? { onClick: onStart } : { href: '/#start' }

  return (
    <header className="relative z-20 border-b border-dashed border-line">
      <div className="flex h-20 items-center justify-between px-4 sm:h-24 sm:px-6">
        <Logo />

        <nav
          aria-label="Main"
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-2xl bg-surface/80 p-1.5 backdrop-blur lg:flex"
        >
          {nav.map((n) => (
            <a
              key={n.id}
              href={href(n.id)}
              aria-current={active === n.id ? 'true' : undefined}
              className={`flex h-10 items-center rounded-xl px-4 text-[15px] font-medium transition ${
                active === n.id ? 'bg-surface-2 text-fg' : 'text-fg/70 hover:text-fg'
              }`}
            >
              {n.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          {/* The narrowest phones have no room for it here, so it's in the menu instead. */}
          {site.showSignUp && (
            <a
              href={account.href}
              className={`hidden h-10 items-center rounded-xl px-4 text-[15px] whitespace-nowrap shadow-[0_0_18px_rgb(168_85_247/0.35)] hover:-translate-y-0.5 min-[380px]:inline-flex ${rainbow}`}
            >
              {account.label}
            </a>
          )}
          <PrimaryButton size="sm" className="whitespace-nowrap" {...start}>
            Get Started
          </PrimaryButton>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label="Menu"
            className="ml-1 grid size-10 place-items-center rounded-xl text-fg transition hover:bg-surface lg:hidden"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-menu"
          aria-label="Main"
          className="flex flex-col border-t border-dashed border-line bg-bg/95 px-2 py-2 backdrop-blur lg:hidden"
        >
          {nav.map((n) => (
            <a
              key={n.id}
              href={href(n.id)}
              onClick={() => setMenuOpen(false)}
              className="rounded-xl px-4 py-3 text-[17px] font-medium text-fg/85 hover:bg-surface hover:text-fg"
            >
              {n.label}
            </a>
          ))}
          {site.showSignUp && (
            <a href={account.href} className={`mx-2 my-2 rounded-xl py-3 text-center text-[17px] min-[380px]:hidden ${rainbow}`}>
              {account.label}
            </a>
          )}
        </nav>
      )}
    </header>
  )
}
