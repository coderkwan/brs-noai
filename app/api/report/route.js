import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export async function GET() {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  return Response.json(await db.generateReport())
}
