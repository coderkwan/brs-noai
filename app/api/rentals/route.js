import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export async function GET(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const rentals = searchParams.get('all') ? await db.allRentals() : await db.activeRentals()
  return Response.json(rentals)
}
