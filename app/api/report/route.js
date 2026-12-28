import { api } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export const GET = api(async () => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  return Response.json(await db.generateReport())
})
