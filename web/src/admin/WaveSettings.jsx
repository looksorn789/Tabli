import { useEffect, useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'

// Whether invoices can be made in Wave, and in which of your Wave businesses.
export default function WaveSettings({ wave }) {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let here = true
    wave().then((s) => here && setState(s), (err) => here && setError(err.message))
    return () => {
      here = false
    }
    // Asked once, when Settings opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (error) return <p className="text-[15px] text-red-400">{error}</p>
  if (!state) return <p className="text-[15px] text-muted">Checking…</p>
  if (!state.connected) {
    return (
      <div className="text-[15px]">
        {state.error && <p className="mb-3 text-red-400">{state.error}</p>}
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-muted">
          <li>
            Follow{' '}
            <a href="https://support.waveapps.com/hc/en-us/articles/32752267432468-Wave-s-Developer-Portal" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">
              Wave’s Developer Portal <ExternalLink className="size-3.5" />
            </a>
            : create an application, then a Full Access token.
          </li>
          <li>
            Paste it after <code className="text-fg">WAVE_TOKEN=</code> in <code className="text-fg">api/.env</code>, and start the site again.
          </li>
        </ol>
        <p className="mt-3 text-sm text-muted">Keep the token private: it opens all of your Wave account.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3 text-[15px]">
      <p className="flex items-center gap-2">
        <Check className="size-4 text-emerald-400" /> Connected
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Business
        <select
          value={state.businessId ?? ''}
          onChange={(e) => wave(e.target.value).then((s) => (setState(s), setError('')), (err) => setError(err.message))}
          className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-[15px] text-fg outline-none focus:border-accent"
        >
          {!state.businessId && <option value="">Choose one</option>}
          {state.businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
