import { gradeGroups } from '@/lib/grades.mjs'
import { loadStatement, loanCharges } from '@/lib/statement.mjs'
import { dueFor } from '@/lib/settings.mjs'
import { today } from '@/lib/rules.mjs'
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
    if (searchParams.get('statement') === '1') {
      const statement = await loadStatement(db,id)
      if (!statement) return Response.json({ok:false,error:'Student not found'}, {status:404})
      const settings = await db.getSettings()
      const date = statement.generated.slice(0,10)
      const nextDueDate = dueFor(settings,statement.student.grade,date)
      return Response.json({statement,nextDueDate,expired:nextDueDate < date,rentalFee:settings.rental})
    }
    const result = await db.historyPage(id, options)
    if (!result.ok) return Response.json(result, { status: 404 })
    const date = today()
    const settings = await db.getSettings()
    const nextDueDate = dueFor(settings,result.student.grade,date)
    return Response.json({ ...result, nextDueDate, expired:nextDueDate < date, rentalFee:settings.rental, items: result.items.map(r => loanCharges(r, date)) })
  }
  if (searchParams.get('grades') === '1') return Response.json(gradeGroups(await db.gradeCounts()))
  return Response.json(await db.studentPage({...options,grade:searchParams.get('grade'),section:searchParams.get('section')}))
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
