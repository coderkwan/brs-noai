import { pageOptions } from '@/lib/pages.mjs'
import { api, readBody } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export const GET = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const options = pageOptions(searchParams)
  const code = searchParams.get('code')?.trim()
  if (code) return Response.json({ copy: await db.copyInfo(code) })
  return Response.json(await db.bookPage(options))
})

export const POST = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  const result = await db.addBook(body)
  return Response.json(result, { status: result.ok ? 200 : 400 })
})

export const PUT = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  const fields = {}
  for (const key of ['title', 'isbn', 'author', 'edition']) {
    fields[key] = typeof body[key] === 'string' ? body[key].trim() : ''
  }
  if (!fields.title || !fields.isbn || typeof body.id !== 'string') {
    return Response.json({ ok: false, error: 'Title and ISBN are required.' }, { status: 400 })
  }
  const db = await getDatabase()
  const result = await db.updateBook(body.id, fields)
  return Response.json(result, { status: result.ok ? 200 : 400 })
})

export const DELETE = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return Response.json({ ok: false, error: 'Book ID required.' }, { status: 400 })
  const db = await getDatabase()
  const result = await db.deleteBook(id)
  return Response.json(result, { status: result.ok ? 200 : 400 })
})
