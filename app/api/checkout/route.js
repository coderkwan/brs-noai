import { api, readBody } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export const POST = api(async (request) => {
  const { response, session } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  if (!Array.isArray(body.conditions)) {
    return Response.json({ok:false,error:'Select a condition for every book.'}, {status:400})
  }
  const result = await db.checkoutBook({ ...body, issuedBy: session.u })
  return Response.json(result, { status: result.ok ? 200 : 400 })
})
