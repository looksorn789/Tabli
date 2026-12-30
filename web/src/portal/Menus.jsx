import { useEffect, useRef } from 'react'
import { Bell, ChevronDown, CircleCheck, LogOut } from 'lucide-react'
import ThemeToggle from '../components/ThemeToggle.jsx'
import { allNeeds } from './needs.js'

// Menus that open from a button: the bell, the account menu, and those on files.

export const nameOf = ({ account, client }) => `${account.firstName ?? ''} ${account.lastName ?? ''}`.trim() || client.name || account.email

// Closes when they choose something, click elsewhere or press Escape.
export function Menu({ label, button, buttonClass, panelClass, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const close = () => ref.current && (ref.current.open = false)
    const onClick = (e) => (!ref.current?.contains(e.target) || e.target.closest('[role=menuitem]')) && close()
    const onKey = (e) => {
      if (e.key !== 'Escape' || !ref.current?.open) return
      close()
      ref.current.querySelector('summary').focus()
    }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', close)
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', close)
    }
  }, [])
  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} className={`cursor-pointer list-none outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden ${buttonClass}`}>
        {button}
      </summary>
      <div className={`absolute z-40 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl ${panelClass}`}>{children}</div>
    </details>
  )
}

const Avatar = ({ name }) => <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-violet-700 font-semibold text-white">{name[0]?.toUpperCase()}</span>

export function AccountMenu({ data, logOut, wide }) {
  const name = nameOf(data)
  return (
    <Menu
      label={`Your account: ${name}`}
      buttonClass={wide ? 'flex items-center gap-3 rounded-2xl p-2 transition hover:bg-surface-2' : 'rounded-full'}
      panelClass={wide ? 'bottom-full left-0 mb-2 w-full' : 'top-full right-0 mt-2 w-64'}
      button={
        <>
          <Avatar name={name} />
          {wide && (
            <>
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{name}</span>
              <ChevronDown className="size-4 shrink-0 text-muted" />
            </>
          )}
        </>
      }
    >
      <div className="flex flex-col items-start gap-3 p-4">
        <p className="w-full truncate text-sm text-muted">{data.account.email}</p>
        <ThemeToggle />
        <button type="button" onClick={logOut} className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-fg">
          <LogOut className="size-4 text-accent" /> Log out
        </button>
      </div>
    </Menu>
  )
}

export function NeedsBell({ data }) {
  const needs = allNeeds(data)
  return (
    <Menu
      label={needs.length ? `${needs.length} waiting for you` : 'Nothing is waiting for you'}
      buttonClass="relative grid size-10 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-fg"
      panelClass="top-full -right-13 mt-2 w-[min(88vw,24rem)]"
      button={
        <>
          <Bell className="size-6" />
          {needs.length > 0 && <span className="absolute top-0.5 right-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red-500 px-1 text-[11px] font-semibold text-white">{needs.length}</span>}
        </>
      }
    >
      <p className="px-4 py-3.5 font-semibold">Waiting for you</p>
      {needs.length ? (
        <ul className="max-h-[60svh] overflow-y-auto">
          {needs.map(({ icon: Icon, text, note, site, urgent, href }) => (
            <li key={`${href} ${text}`} className="border-t border-line">
              <a href={href} className="flex items-center gap-3 px-4 py-3 outline-none transition hover:bg-surface-2 focus-visible:bg-surface-2">
                <span className={`grid size-9 shrink-0 place-items-center rounded-full ${urgent ? 'bg-amber-400/15 text-amber-400' : 'bg-accent/15 text-accent'}`}>
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{text}</span>
                  <span className="block truncate text-sm text-muted">{site ? site.siteName : note}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2.5 border-t border-line px-4 py-4 text-sm text-muted">
          <CircleCheck className="size-5 text-emerald-500" /> You’re all caught up.
        </p>
      )}
    </Menu>
  )
}
