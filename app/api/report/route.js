import { api } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export const GET = api(async request => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  if (new URL(request.url).searchParams.get('inventory') === '1') {
    return Response.json(await db.inventoryReport())
  }
  return Response.json(await db.dashboard())
})
