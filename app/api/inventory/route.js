import { lookupIsbn } from '@/lib/isbn.mjs'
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
  if (searchParams.has('isbn')) {
    const result = await lookupIsbn(db, searchParams.get('isbn'))
    return Response.json(result,{status:result.error ? 400 : 200})
  }
  const code = searchParams.get('code')?.trim()
  if (code) return Response.json({ copy: await db.copyInfo(code) })
  return Response.json(await db.bookPage(options))
})

function parseBookPrice(body) {
  const value = body.bookPrice
  if (value === undefined || value === '' || value === null) return null
  if (!['number', 'string'].includes(typeof value) || !/^\d+(?:\.\d{1,2})?$/.test(String(value))) {
    return NaN
  }
  return Number(value) <= Number.MAX_SAFE_INTEGER / 100 ? Number(value) : NaN
}

function invalidPrice() {
  return Response.json({ ok:false, error:'Enter a non-negative book price with up to two decimal places.' }, { status:400 })
}

export const POST = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  if (body.returnable !== undefined) {
    if (![0,1,'0','1',true,false].includes(body.returnable)) {
      return Response.json({ok:false,error:'Choose Yes or No for Returnable.'},{status:400})
    }
    body.returnable = Number(body.returnable)
  }
  const bookPrice = parseBookPrice(body)
  if (Number.isNaN(bookPrice)) return invalidPrice()
  const result = await db.addBook({ ...body, bookPrice })
  return Response.json(result, { status: result.ok ? 200 : 400 })
})

export const PUT = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  if (body.returnable !== undefined) {
    if (![0,1,'0','1',true,false].includes(body.returnable)) {
      return Response.json({ok:false,error:'Choose Yes or No for Returnable.'},{status:400})
    }
    body.returnable = Number(body.returnable)
  }
  const fields = {}
  if (body.returnable !== undefined) fields.returnable = body.returnable
  if (typeof body.department === 'string') fields.department = body.department.trim()
  if (body.bookPrice !== undefined) {
    fields.bookPrice = parseBookPrice(body)
    if (Number.isNaN(fields.bookPrice)) return invalidPrice()
  }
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
