import { useEffect, useState } from 'react'
import * as config from './config.js'

// Plans, pricing notes and Zelle details: what you saved on the admin Settings page, or config.js until then.
export const defaults = {
  plans: config.plans,
  pricingPromo: config.pricingPromo,
  pricingNote: config.pricingNote,
  payment: config.payment,
}

let loading
// `fresh` asks the server again, for when prices changed while the page was open.
export function loadSettings(fresh = false) {
  if (fresh) loading = null
  loading ??= fetch('/api/settings', { cache: fresh ? 'reload' : 'default' })
    .then((r) => (r.ok ? r.json() : {}))
    .then((body) => ({ ...defaults, ...(body.settings ?? {}) }))
    .catch(() => defaults) // the API being down shouldn't break the page
  return loading
}

// After the Settings page saves, everything on this page uses the new values straight away.
export function setLoadedSettings(settings) {
  loading = Promise.resolve({ ...defaults, ...settings })
}

// null while loading, then the settings.
export function useSettings() {
  const [settings, setSettings] = useState(null)
  useEffect(() => {
    let current = true
    loadSettings().then((s) => current && setSettings(s))
    return () => {
      current = false
    }
  }, [])
  return settings
}
