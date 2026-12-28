import { pageOptions } from '@/lib/pages.mjs'
import { api } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export const GET = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const options = pageOptions(searchParams)
  return Response.json(await db.rentalPage(options))
})
