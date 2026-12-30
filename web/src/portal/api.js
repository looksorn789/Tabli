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

export const auth = (path, body) => send(`/api/auth/${path}`, body === undefined ? 'GET' : 'POST', body)

let refreshing // several requests can find the login expired together; they share one refresh
// With `file`, the answer is a file instead of data.
export async function portal(path = '', method = 'GET', body, file) {
  try {
    return await send(`/api/portal${path}`, method, body, file)
  } catch (err) {
    if (err.code !== 'LOGGED_OUT') throw err
    refreshing ??= auth('refresh', {}).finally(() => {
      refreshing = null
    })
    await refreshing
    return send(`/api/portal${path}`, method, body, file)
  }
}
