import { site } from '../config.js'
import Logo from './Logo.jsx'
import Navbar from './Navbar.jsx'
import ThemeToggle from './ThemeToggle.jsx'

function Footer() {
  return (
    <footer className="border-t border-dashed border-line px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Logo />
          <p className="mt-3 text-sm text-muted">Websites designed and built to turn visitors into customers.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted">
          {[
            ['/pay', 'Pay an invoice'],
            ['/terms', 'Terms of Service'],
            ['/privacy', 'Privacy Policy'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="py-2 transition hover:text-fg">
              {label}
            </a>
          ))}
          <span className="py-2">
            <ThemeToggle />
          </span>
        </nav>
      </div>
      <p className="mt-6 text-xs text-muted">
        © {new Date().getFullYear()} {site.brand}
      </p>
    </footer>
  )
}

// The dashed frame, header and footer shared by every page. `onStart` is only passed on the home page.
export default function Layout({ onStart, backdrop, children }) {
  return (
    <div className="relative isolate mx-auto flex min-h-screen max-w-[1440px] flex-col overflow-x-clip border-x border-dashed border-line">
      {backdrop}
      <Navbar onStart={onStart} />
      <div className="flex-1">{children}</div>
      <Footer />
    </div>
  )
}
