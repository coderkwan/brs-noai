export function api(handler) {
  return async function handle(request) {
    try {
      const response = await handler(request)
      response.headers.set('Cache-Control','private, no-store')
      return response
    } catch (error) {
      console.error('Request failed', request.method, new URL(request.url).pathname, error?.code || 'server')
      const timedOut = [error,error?.cause,error?.cause?.cause].some(e => e?.name === 'TimeoutError' || e?.code === 'ETIMEDOUT')
      if (timedOut) {
        const message = request.method === 'GET'
          ? 'The database took too long to respond. Reload to try again.'
          : 'Database timeout. Check the records before repeating this request.'
        return Response.json({ok:false,error:message}, {status:504})
      }
      const message = request.method === 'GET'
        ? 'Could not load records. Refresh to try again.'
        : 'Could not confirm the request. Refresh and check the records before retrying.'
      return Response.json({ok:false,error:message},{status:503})
    }
  }
}

export async function readBody(request) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  return body
}
