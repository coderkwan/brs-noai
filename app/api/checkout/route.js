import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export async function POST(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await request.json()
  const result = await db.checkoutBook(body)
  return Response.json(result, { status: result.ok ? 200 : 400 })
}
