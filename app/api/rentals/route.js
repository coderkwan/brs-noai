import { api } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export const GET = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const rentals = searchParams.get('all') ? await db.allRentals() : await db.activeRentals()
  return Response.json(rentals)
})
