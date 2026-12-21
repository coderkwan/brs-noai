import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export async function GET(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const query = searchParams.get('q')
  const books = query ? await db.searchBooks({ query }) : await db.listBooks()
  return Response.json(books)
}

export async function POST(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await request.json()
  const result = await db.addBook(body)
  return Response.json(result, { status: result.ok ? 200 : 400 })
}
