const pending = new Map()

async function request(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) })
  if (response.status === 401 && url !== '/api/auth/login') {
    window.location.replace('/login')
    throw Error('Session expired')
  }
  const data = await response.json()
  if (!response.ok && !data?.error) throw Error('Unexpected response')
  return data
}

// Share one in-flight write even if a scanner fires submit twice before React renders.
export function submit(url, options) {
  const key = [options.method,url,options.body].join('\n')
  if (!pending.has(key)) {
    pending.set(key, request(url,options).catch(() => ({
      ok:false, error:url.startsWith('/api/auth/')
        ? 'Could not confirm the request. Check your connection and try again.'
        : 'Connection interrupted. Refresh and check the records before retrying.'
    })).finally(() => pending.delete(key)))
  }
  return pending.get(key)
}

export async function readRecords(url) {
  try {
    const data = await request(url)
    if (data?.ok === false) throw Error('Read failed')
    return data
  } catch {
    window.dispatchEvent(new Event('records-unavailable'))
    return null
  }
}
