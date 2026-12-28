// Build a throwaway copy without any .env files and replace only the Turso transport.
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { signSession } from '../lib/auth.js'
import { today,addDays } from '../lib/rules.mjs'

const cwd = mkdtempSync(join(tmpdir(),'brs-e2e-'))
const env = {PATH:process.env.PATH, HOME:cwd, NEXT_TELEMETRY_DISABLED:'1', NODE_ENV:'production',
  AUTH_USERNAME:'test', AUTH_PASSWORD:randomUUID(), AUTH_SECRET:randomUUID()}
const next = join(process.cwd(),'node_modules/next/dist/bin/next')
const port = 32000 + Math.floor(Math.random()*10000)
const base = 'http://127.0.0.1:'+port
let server
let cookie = ''
async function call(path, body, expected=200, method=body?'POST':'GET') {
  const response = await fetch(base+path,{method,redirect:'manual',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})
  assert.equal(response.status,expected,path+' HTTP '+response.status)
  if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
  return response.headers.get('content-type')?.includes('application/json') ? response.json() : response.text()
}
try {
  for (const name of ['app','components','lib','public','package.json','next.config.js','tailwind.config.js','postcss.config.js','jsconfig.json'])
    cpSync(name,join(cwd,name),{recursive:true})
  symlinkSync(join(process.cwd(),'node_modules'),join(cwd,'node_modules'),'dir')
  appendFileSync(join(cwd,'next.config.js'),"\nmodule.exports.serverExternalPackages=['@libsql/client']\n")
  const url='file:'+join(cwd,'test.db')
  const db=createClient({url})
  await setup(db)
  db.close()
  writeFileSync(join(cwd,'lib/turso.mjs'),`import {createClient} from '@libsql/client'
    export function connect(){return createClient({url:${JSON.stringify(url)}})}`)
  execFileSync(process.execPath,[next,'build'],{cwd,env,stdio:'inherit'})
  server=spawn(process.execPath,[next,'start','-H','127.0.0.1','-p',String(port)],{cwd,env,stdio:'inherit'})
  for(let i=0;i<100;i++) {
    if(server.exitCode!==null) throw Error('Server exited')
    try {await fetch(base+'/login');break} catch {await wait(100)}
  }
  await call('/students',undefined,307)
  await call('/api/students',undefined,401)
  cookie='brs_session='+await signSession({u:'test',exp:Date.now()-1000},env.AUTH_SECRET)
  await call('/api/report',undefined,401)
  const login={username:'test',password:env.AUTH_PASSWORD}
  await call('/api/auth/login',login)
  assert.match(cookie,/^brs_session=.+/)
  for(const path of ['/','/students','/checkout','/returns','/inventory','/reports','/rentals']) await call(path)
  await call('/api/students',[],400)
  const student={id:'001',name:'Test Student'}
  await call('/api/students',student)
  await call('/api/students',student,400)
  await call('/api/students',{...student,originalId:'001',name:'Updated'},200,'PUT')
  const book={isbn:'123',title:'Testing',condition:'Good',startCode:'A01',quantity:2}
  const {book:{id}}=await call('/api/inventory',book)
  await call('/api/inventory',book,400)
  assert.match(await call('/inventory/'+id),/Testing/)
  assert.equal((await call('/api/students?q=updated&size=8')).items[0].id,'001')
  assert.equal((await call('/api/inventory?q=A02')).total,1)
  assert.equal((await call('/api/inventory?code=A01')).copy.status,'available')
  const loan={studentId:'001',code:'A01'}
  assert.equal((await call('/api/checkout',loan)).dueDate,addDays(today(),14))
  await call('/api/checkout',loan,400)
  assert.equal((await call('/api/report')).totalAvailable,1)
  assert.equal((await call('/api/inventory?code=A01')).copy.name,'Updated')
  assert.equal((await call('/api/students?id=001')).total,1)
  assert.equal((await call('/api/rentals?q=A01')).items[0].copyCode,'A01')
  assert.equal((await call('/api/rentals?overdue=1')).total,0)
  const back={code:'A01',returnCondition:'Fair'}
  assert.equal((await call('/api/checkin',back)).totalFee,20)
  await call('/api/checkin',back,400)
  assert.equal((await call('/api/report')).returnedFees,20)
  assert.equal((await call('/api/rentals?all=1')).items.length,1)
  await call('/api/auth/logout',{})
  await call('/api/report',undefined,401)
  for(let i=0;i<10;i++) await call('/api/auth/login',{username:'test',password:'bad'},401)
  await call('/api/auth/login',login,429)
  console.log('Production HTTP workflow passed')
} finally {
  if (server && server.exitCode===null) {server.kill();await once(server,'exit')}
  rmSync(cwd,{recursive:true,force:true})
}
