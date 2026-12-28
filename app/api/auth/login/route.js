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

  const { AUTH_PASSWORD: admin, AUTH_PRINCIPAL_PASSWORD: principal, AUTH_SECRET: secret } = process.env
  if (!secret || (!admin && !principal)) {
    return NextResponse.json({ ok: false, error: 'Staff login is not configured' }, { status: 503 })
  }

  const expected = username === 'admin' ? admin : username === 'principal' ? principal : undefined
  const valid = Boolean(expected) && safeEqual(password, expected)
  if (process.env.NODE_ENV === 'production' && (secret.length < 32 || (expected && expected.length < 16))) {
    return NextResponse.json({ ok:false, error:'Check production login configuration.' }, { status:503 })
  }
  if (!await allowLogin(getClient(), valid)) {
    return NextResponse.json({ ok:false, error:'Too many attempts. Try again in one minute.' }, { status:429, headers:{'Retry-After':'60'} })
  }
  if (!valid) {
    return NextResponse.json({ ok: false, error: 'Invalid username or password' }, { status: 401 })
  }

  const exp = Date.now() + SESSION_MAX_AGE * 1000
  const token = await signSession({ u: username, exp }, secret)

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
