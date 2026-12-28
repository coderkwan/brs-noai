import { api, readBody } from '@/lib/api'
import { getClient } from '@/lib/db'
import { allowLogin } from '@/lib/limit.mjs'
import { NextResponse } from 'next/server'
import { signSession, safeEqual } from '@/lib/auth'

const SESSION_MAX_AGE = 12 * 60 * 60 // 12 hours, in seconds

export const POST = api(async (request) => {
  const body = await readBody(request)
  if (!body) return Response.json({ ok:false, error:'Invalid request.' }, { status:400 })
  const { username, password } = body

  if (!process.env.AUTH_USERNAME || !process.env.AUTH_PASSWORD || !process.env.AUTH_SECRET) {
    return NextResponse.json({ ok: false, error: "Staff login is not configured" }, { status: 503 })
  }

  const okUser = safeEqual(username || '', process.env.AUTH_USERNAME || '')
  const okPass = safeEqual(password || '', process.env.AUTH_PASSWORD || '')
  if (process.env.NODE_ENV === 'production' && (process.env.AUTH_PASSWORD.length < 16 || process.env.AUTH_SECRET.length < 32)) {
    return NextResponse.json({ ok:false, error:'Check production login configuration.' }, { status:503 })
  }
  if (!await allowLogin(getClient(), okUser && okPass)) {
    return NextResponse.json({ ok:false, error:'Too many attempts. Try again in one minute.' }, { status:429, headers:{'Retry-After':'60'} })
  }
  if (!okUser || !okPass) {
    return NextResponse.json({ ok: false, error: 'Invalid username or password' }, { status: 401 })
  }

  const exp = Date.now() + SESSION_MAX_AGE * 1000
  const token = await signSession({ u: username, exp }, process.env.AUTH_SECRET)

  const res = NextResponse.json({ ok: true })
  res.cookies.set('brs_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
  return res
})
