const pending = new Map()

async function request(url, options) {
  const timeout = AbortSignal.timeout(30000)
  const signal = options?.signal ? AbortSignal.any([timeout, options.signal]) : timeout
  const response = await fetch(url, { ...options, signal })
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

export async function readRecords(url, signal) {
  try {
    const data = await request(url, {signal})
    if (data?.ok === false) throw Error('Read failed')
    return data
  } catch {
    if (signal?.aborted) return null
    window.dispatchEvent(new Event('records-unavailable'))
    return null
  }
}

// Exports must include every page, even when the dashboard only shows a preview.
export async function readExport(path) {
  const items = []
  let total
  for (let page=1; ; page++) {
    const url = path+(path.includes('?')?'&':'?')+'size=200&page='+page
    const result = await readRecords(url)
    if (!result) return null
    total ??= result.total
    if (total !== result.total || (!result.items.length && items.length < total))
      throw Error('Records changed while exporting')
    items.push(...result.items)
    if (items.length >= total) return items
  }
}
