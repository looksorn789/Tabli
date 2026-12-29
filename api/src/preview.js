import { isIP } from 'node:net'

// Whether a client's website can be shown in the small preview on its card: it has to be up, and allow being shown
// inside our pages (many sites forbid it). Browsers don't tell the page which, so the API looks at the answer's headers.

const ourSite = () => new URL(process.env.SITE_URL || 'http://localhost:5173').origin

export function allowsFraming(headers, origin = ourSite()) {
  const ancestors = /(?:^|[;,])\s*frame-ancestors\s+([^;,]*)/i.exec(headers.get('content-security-policy') ?? '')?.[1]
  // Browsers ignore X-Frame-Options when frame-ancestors is given.
  if (ancestors !== undefined) return ancestors.trim().split(/\s+/).some((a) => a === '*' || a === 'https:' || a === origin)
  return !headers.has('x-frame-options')
}

// Only ordinary public https addresses, never a numeric or internal one.
export function siteUrl(address, base) {
  let url
  try {
    url = new URL(base ? address : `https://${String(address).replace(/^https?:\/\//i, '')}`, base)
  } catch {
    return null
  }
  const host = url.hostname
  const ordinary = url.protocol === 'https:' && !url.port && !url.username && host.includes('.') && !isIP(host.replace(/^\[|\]$/g, ''))
  return ordinary && !/\.(local|localhost|internal)$/.test(host) ? url : null
}

export async function canPreview(domain, get = fetch) {
  let url = domain ? siteUrl(domain) : null
  const signal = AbortSignal.timeout(6000)
  try {
    for (let hops = 0; url && hops < 4; hops++) {
      const res = await get(url, { redirect: 'manual', signal })
      await res.body?.cancel()
      const next = res.status >= 300 && res.status < 400 && res.headers.get('location')
      if (!next) return res.ok && allowsFraming(res.headers)
      url = siteUrl(next, url)
    }
  } catch {
    // Not up, or the address is wrong.
  }
  return false
}
