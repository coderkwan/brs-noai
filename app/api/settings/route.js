import { api, readBody } from '@/lib/api'
import { checkApiSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'
import { settingsError } from '@/lib/settings.mjs'

export const PUT = api(async request => {
  const { response } = await checkApiSession()
  if (response) return response
  const body = await readBody(request)
  const apply = body?.apply === true
  const error = settingsError(body?.config, apply)
  if (error) return Response.json({ok:false,error}, {status:400})
  const db = await getDatabase()
  const {days,weekly,deadlines} = body.config
  return Response.json(await db.saveSettings({days,weekly,deadlines},apply))
})
