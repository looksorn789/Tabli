// Calls the API as the logged-in customer. The login itself is in cookies this code can't see.

async function send(path, method, body, file) {
  let res
  try {
    res = await fetch(path, {
      method,
      // x-tabli shows the request came from our own pages; the API refuses changes without it.
      headers: { 'content-type': 'application/json', 'x-tabli': '1' },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw Object.assign(new Error("Couldn't reach the server. Check your connection and try again."), { status: 0 })
  }
  if (file && res.ok) return res.blob()
  const data = await res.json().catch(() => ({}))
  // `busy`: AWS turned it away for a moment, so trying again soon works.
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status, code: data.code, busy: !data.error && [429, 503].includes(res.status) })
  return data
}

// The login cookies can't be read here, so this remembers that someone is signed in. It only decides what the header's
// button says: if the login has ended, the portal still sends them to log in.
const SIGNED_IN = 'tabli-signed-in'
export function isSignedIn() {
  try {
    return localStorage.getItem(SIGNED_IN) === '1'
  } catch {
    return false // storage is blocked
  }
}
function rememberSignedIn(yes) {
  try {
    if (yes) localStorage.setItem(SIGNED_IN, '1')
    else localStorage.removeItem(SIGNED_IN)
  } catch {
    // Storage is blocked: the header keeps saying "Sign up".
  }
}

export async function auth(path, body) {
  try {
    const data = await send(`/api/auth/${path}`, body === undefined ? 'GET' : 'POST', body)
    if (path === 'logout') rememberSignedIn(false)
    else if (data.next === 'portal' || path === 'refresh') rememberSignedIn(true)
    return data
  } catch (err) {
    if (err.code === 'LOGGED_OUT') rememberSignedIn(false)
    throw err
  }
}

let refreshing // several requests can find the login expired together; they share one refresh
// With `file`, the answer is a file instead of data.
export async function portal(path = '', method = 'GET', body, file) {
  try {
    const data = await send(`/api/portal${path}`, method, body, file)
    rememberSignedIn(true) // also after signing in with Google or Facebook
    return data
  } catch (err) {
    if (err.code !== 'LOGGED_OUT') throw err
    refreshing ??= auth('refresh', {}).finally(() => {
      refreshing = null
    })
    await refreshing
    return send(`/api/portal${path}`, method, body, file)
  }
}
