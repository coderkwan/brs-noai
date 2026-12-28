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
  const id = searchParams.get('id')
  if (id) {
    const result = await db.historyPage(id, options)
    return Response.json(result, { status: result.ok ? 200 : 404 })
  }
  return Response.json(await db.studentPage(options))
})

export const POST = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  const result = await db.addStudent(body)
  return Response.json(result, { status: result.ok ? 200 : 400 })
})

export const PUT = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  const result = await db.updateStudent(body)
  return Response.json(result, { status: result.ok ? 200 : 400 })
})

export const DELETE = api(async (request) => {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  const result = await db.deleteStudent(id)
  return Response.json(result, { status: result.ok ? 200 : 400 })
})
