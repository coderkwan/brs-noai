import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'

export async function GET(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (id) {
    const result = await db.studentHistory(id)
    return Response.json(result, { status: result.ok ? 200 : 404 })
  }
  return Response.json(await db.listStudents())
}

export async function POST(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await request.json()
  const result = await db.addStudent(body)
  return Response.json(result, { status: result.ok ? 200 : 400 })
}

export async function PUT(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const body = await request.json()
  const result = await db.updateStudent(body)
  return Response.json(result, { status: result.ok ? 200 : 400 })
}

export async function DELETE(request) {
  const { response } = await checkApiSession()
  if (response) return response
  const db = await getDatabase()
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  const result = await db.deleteStudent(id)
  return Response.json(result, { status: result.ok ? 200 : 400 })
}
