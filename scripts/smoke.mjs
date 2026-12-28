import { defaults } from '../lib/settings.mjs'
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
  AUTH_PRINCIPAL_PASSWORD:randomUUID(), AUTH_PASSWORD:randomUUID(), AUTH_SECRET:randomUUID()}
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
  await call('/students/0000000000001',undefined,307)
  await call('/api/students/import',{},401)
  await call('/api/settings',{config:defaults},401,'PUT')
  cookie='brs_session='+await signSession({u:'admin',exp:Date.now()-1000},env.AUTH_SECRET)
  await call('/api/report',undefined,401)
  await call('/api/auth/login',{username:'principal',password:env.AUTH_PRINCIPAL_PASSWORD})
  assert.match(await call('/'), /principal/)
  await call('/api/auth/logout',{})
  const login={username:'admin',password:env.AUTH_PASSWORD}
  await call('/api/auth/login',login)
  assert.match(cookie,/^brs_session=.+/)
  for(const path of ['/','/students','/checkout','/returns','/inventory','/reports','/rentals']) await call(path)
  await call('/api/students',[],400)
  const student={id:'0000000000001',name:'Test Student',grade:'10',studentNumber:'00420001',parentPhone:'+268 7600 0000'}
  await call('/api/students',{...student,id:'123456789012'},400)
  await call('/api/students',{...student,studentNumber:'1234202'},400)
  assert.equal((await call('/api/students',student)).student.grade,'10')
  await call('/api/students',{...student,originalId:student.id,studentNumber:'1234000A'},400,'PUT')
  assert.match(await call('/students/0000000000001'), /No books have been issued/)
  await call('/api/students',student,400)
  await call('/api/students',{...student,originalId:'0000000000001',name:'Updated',grade:'11A',parentPhone:'+268 7600 0001'},200,'PUT')
  const updatedStudent = (await call('/api/students?q=00420001')).items[0]
  assert.equal(updatedStudent.id,'0000000000001')
  assert.equal(updatedStudent.grade,'11A')
  assert.equal(updatedStudent.parentPhone,'+268 7600 0001')
  const book={isbn:'123',title:'Testing',author:'Test Author',bookPrice:'135.50',department:'History',startCode:'A01',quantity:2}
  await call('/api/inventory',{...book,bookPrice:'-1'},400)
  const {book:{id,bookPrice}}=await call('/api/inventory',book)
  assert.equal(bookPrice,135.5)
  assert.equal((await call('/api/inventory?q=history')).items[0].department,'History')
  assert.equal((await call('/api/inventory?code=A01')).copy.condition,'New')
  await call('/api/inventory',{...book,id,bookPrice:'1.234'},400,'PUT')
  await call('/api/inventory',{...book,id,department:'Geography',bookPrice:'140.25'},200,'PUT')
  assert.equal((await call('/api/inventory')).items[0].bookPrice,140.25)
  await call('/api/inventory',book,400)
  assert.match(await call('/inventory/'+id),/Geography/)
  assert.equal((await call('/api/inventory?q=geography')).total,1)
  assert.equal((await call('/api/students?q=updated&size=8')).items[0].id,'0000000000001')
  assert.equal((await call('/api/inventory?q=A02')).total,1)
  assert.equal((await call('/api/inventory?code=A01')).copy.status,'available')
  const loan={studentId:'0000000000001',code:'A01',conditions:['Good']}
  await call('/api/checkout',{...loan,conditions:undefined},400)
  await call('/api/checkout',{...loan,conditions:['Unknown']},400)
  assert.equal((await call('/api/checkout',{...loan,issuedBy:'principal'})).dueDate,addDays(today(),14))
  await call('/api/checkout',loan,400)
  assert.equal((await call('/api/report')).totalAvailable,1)
  assert.equal((await call('/api/inventory?code=A01')).copy.name,'Updated')
  const current = await call('/api/students?id=0000000000001')
  assert.equal(current.activeCount,1)
  assert.equal(current.items[0].book.bookPrice,140.25)
  assert.equal(current.items[0].amount,0)
  assert.equal(current.items[0].issuedBy,'admin')
  assert.equal((await call('/api/rentals?q=A01')).items[0].copyCode,'A01')
  assert.equal((await call('/api/rentals?overdue=1')).total,0)
  assert.equal((await call('/api/rentals?all=1&q=admin')).items[0].issuedBy,'admin')
  const back={code:'A01',returnCondition:'Fair'}
  assert.equal((await call('/api/checkin',back)).totalFee,0)
  await call('/api/checkin',back,400)
  assert.equal((await call('/api/report')).returnedFees,0)
  const inventorySummary = await call('/api/report?inventory=1')
  assert.equal(inventorySummary.totals.returned,1)
  assert.equal(inventorySummary.totals.charges,0)
  assert.equal(inventorySummary.totals.stockValue,280.50)
  assert.match(await call('/reports'),/Inventory report/)
  const returned = await call('/api/students?id=0000000000001')
  assert.equal(returned.activeCount,0)
  assert.equal(returned.items[0].amount,0)
  const statement = await call('/students/0000000000001')
  for (const value of ['Updated','Grade 11A','00420001','+268 7600 0001','Testing','A01','R140.25','R0.00','Print / Save PDF']) assert.ok(statement.includes(value),value)
  const history = (await call('/api/rentals?all=1')).items
  assert.equal(history.length,1)
  assert.equal(history[0].issuedBy,'admin')
  assert.equal(history[0].status,'returned')
  assert.match(await call('/settings'), /Due dates by grade/)
  const date = addDays(today(),45)
  const config = {...defaults,deadlines:[{grade:'11',date}]}
  await call('/api/settings',{config:{...config,days:0}},400,'PUT')
  await call('/api/settings',{config},200,'PUT')
  assert.equal((await call('/api/students?id=0000000000001')).nextDueDate,date)
  assert.equal((await call('/api/checkout',{...loan,code:'A02'})).dueDate,date)
  assert.equal((await call('/api/students?id=0000000000001')).items[0].amount,0)
  const revised = addDays(today(),60)
  config.deadlines[0].date = revised
  assert.equal((await call('/api/settings',{config,apply:true},200,'PUT')).updated,1)
  const updated = await call('/api/students?id=0000000000001')
  assert.equal(updated.items[0].dueDate,revised)
  assert.equal(updated.items[1].returnDate,returned.items[0].returnDate)
  const preview = (await call('/api/students?id='+student.id+'&statement=1')).statement
  assert.equal(preview.rows.length,2)
  assert.equal(preview.totals.amount,0)
  assert.equal(preview.rows[0].dueDate,revised)
  const printed = await call('/students/0000000000001')
  assert.ok(printed.includes(revised))
  const table = printed.match(/<table[\s\S]*?<\/table>/)[0]
  assert.equal((table.match(/<tr[ >]/g) || []).length,4) // Header, two books and totals
  assert.match(table,/>Issue date<\/th>/)
  for (const row of preview.rows) assert.ok(table.includes('>'+row.checkoutDate.slice(0,10)+'</td>'))
  assert.doesNotMatch(table,/Condition at issue|Rental ID/)
  assert.ok(printed.includes('R'+preview.totals.amount.toFixed(2)))
  for (const label of ['QR code','ISBN','Book name','Author','Returned','Price','Test Author','>Yes<','>No<']) {
    assert.ok(printed.includes(label),label)
  }
  assert.ok(printed.includes('Printed / saved · Eswatini time'))
  assert.ok(printed.includes('Statement generated · Eswatini time'))
  await call('/api/inventory',{...book,isbn:'789',title:'Geography',startCode:'B01'})
  await call('/api/inventory',{...book,isbn:'456',title:'History',startCode:'C01'})
  for (const codes of [['B01','B02'],['B01','A01'],['B01','unknown'],['B01','A02'],[]]) {
    await call('/api/checkout',{studentId:student.id,codes,conditions:codes.map(()=>'Good')},400)
    assert.equal((await call('/api/inventory?code=B01')).copy.status,'available')
  }
  const batch = await call('/api/checkout',{studentId:student.id,codes:['B01','C01'],conditions:['Fair','Poor'],issuedBy:'principal'})
  assert.equal(batch.rentals.length,2)
  assert.deepEqual(batch.rentals.map(r=>r.checkoutCondition),['Fair','Poor'])
  assert.equal((await call('/api/inventory?code=B01')).copy.condition,'Fair')
  assert.equal((await call('/api/inventory?code=C01')).copy.condition,'Poor')
  assert.ok(batch.rentals.every(r=>r.issuedBy==='admin' && r.dueDate===revised))
  assert.equal((await call('/api/students?id='+student.id)).activeCount,3)
  assert.match(await call('/students'),/Import CSV/)
  assert.match(await call('/students'),/Filter students by grade/)
  const template = await call('/students-template.csv')
  const csv = template.trim()+'\n0000000000010,"Test, One",00000010,+268 0000 0000,10A\n0000000000011,Second,00000011,,11'
  const csvPreview = await call('/api/students/import',{csv})
  assert.equal(csvPreview.preview[0].name,'Test, One')
  assert.equal((await call('/api/students?q=Second')).total,0)
  assert.equal((await call('/api/students/import',{csv,commit:true})).count,2)
  await call('/api/students/import',{csv,commit:true},400)
  assert.equal((await call('/api/students?q=Second')).items[0].studentNumber,'00000011')
  assert.equal((await call('/api/students?grades=1')).find(g=>g.grade==='11').count,2)
  assert.equal((await call('/api/students?grade=11&section=11A')).total,1)
  assert.match(await call('/checkout'),/checkout-class/)
  assert.equal((await call('/api/students?section=11A&size=8')).items[0].id,student.id)
  assert.equal((await call('/api/students?section=11A&q=Second')).total,0)
  assert.equal((await call('/api/students?section=11&q=Second')).total,1)
  assert.equal((await call('/api/students?section=11A&q=00420001')).total,1)
  assert.equal((await call('/api/students?grade=10&q=Second')).total,0)
  await call('/api/inventory',{...book,isbn:'978-0-13-468599-1',startCode:'ISBN01'})
  const lookup = await call('/api/inventory?isbn=9780134685991')
  assert.equal(lookup.source,'inventory')
  assert.equal(lookup.book.department,'History')
  assert.equal(lookup.book.bookPrice,135.5)
  assert.equal(lookup.book.isbn,'978-0-13-468599-1')
  await call('/api/inventory?isbn=123',undefined,400)
  const workbook = {...book,isbn:'991',title:'Workbook',returnable:0,startCode:'W01'}
  const added = await call('/api/inventory',workbook)
  assert.equal(added.book.returnable,0)
  const permanent = await call('/api/checkout',{...loan,code:'W01'})
  assert.equal(permanent.dueDate,null)
  await call('/api/inventory',{...workbook,id:added.book.id,returnable:'1'},200,'PUT')
  assert.equal((await call('/api/inventory?code=W02')).copy.returnable,1)
  assert.equal((await call('/api/inventory?code=W01')).copy.returnable,0)
  assert.match(await call('/students/'+student.id),/No return required/)
  assert.equal((await call('/api/report?inventory=1')).totals.kept,1)
  await call('/api/auth/logout',{})
  await call('/api/report',undefined,401)
  await call('/api/auth/login',{username:'principal',password:env.AUTH_PASSWORD},401)
  await call('/api/auth/login',{username:'admin',password:env.AUTH_PRINCIPAL_PASSWORD},401)
  await call('/api/auth/login',{username:'staff',password:env.AUTH_PASSWORD},401)
  for(let i=0;i<7;i++) await call('/api/auth/login',{username:'admin',password:'bad'},401)
  await call('/api/auth/login',login,429)
  console.log('Production HTTP workflow passed')
} finally {
  if (server && server.exitCode===null) {server.kill();await once(server,'exit')}
  rmSync(cwd,{recursive:true,force:true})
}
