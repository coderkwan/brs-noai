import { api, readBody } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'
import { parseStudents } from '@/lib/studentCsv.mjs'

export const POST = api(async request => {
  const { response } = await checkApiSession()
  if (response) return response
  const body = await readBody(request)
  let students
  try {
    students = parseStudents(body?.csv)
  } catch (error) {
    return Response.json({ok:false,error:error.message}, {status:400})
  }
  const db = await getDatabase()
  const commit = body.commit === true
  const result = await db.importStudents(students,commit)
  if (result.ok && !commit) result.preview = students.slice(0,10)
  return Response.json(result, {status:result.ok ? 200 : 400})
})
