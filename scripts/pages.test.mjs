import {gradeGroups} from '../lib/grades.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup, connect } from '../lib/turso.mjs'
import { online } from '../lib/online.mjs'
import { pageOptions } from '../lib/pages.mjs'
import { today, addDays } from '../lib/rules.mjs'
import { readExport } from '../lib/client.js'

const options = query => pageOptions(new URLSearchParams(query))
test('search, stable pages, copy scans and overdue totals across page boundaries',async t=>{
  const db=createClient({url:'file::memory:'})
  t.after(()=>db.close())
  await setup(db)
  await setup(db)
  const store=online(db)
  await db.batch([
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<5000)
      INSERT INTO students(id,name) SELECT printf('%05d',i),'Student '||i FROM n`,
    "INSERT INTO books(id,isbn,title,author,edition,rentalPrice,bookPrice) SELECT id,id,'Title '||id,'Author','1',20,NULL FROM students LIMIT 250",
    "INSERT INTO copies SELECT 'QR-'||id,id,'Good','out' FROM books",
    {sql:`INSERT INTO rentals(id,copyCode,bookId,studentId,checkoutDate,dueDate,checkoutCondition,status)
       SELECT id,'QR-'||id,id,'00001',?,?,'Good','active' FROM books`,args:[addDays(today(),-22),addDays(today(),-8)]}
  ],'write')
  assert.equal(options('page=-1&size=50000').page,1)
  assert.equal(options('size=50000').size,200)
  await db.execute(`UPDATE students SET grade=CASE
    WHEN id<='00020' THEN '11a' WHEN id<='00030' THEN '11 B'
    WHEN id='00031' THEN '9' WHEN id='00032' THEN '' END`)
  const groups=gradeGroups(await store.gradeCounts())
  assert.deepEqual(groups.map(g=>[g.grade,g.count]),[['9',1],['11',30],['',4969]])
  assert.deepEqual(groups[1].classes,[['11A',20],['11B',10]])
  const gradePage=await store.studentPage({...options('page=2'),grade:'11'})
  assert.equal(gradePage.total,30)
  assert.equal(gradePage.items.length,5)
  assert.equal((await store.studentPage({...options('q=student'),grade:'11',section:'11B'})).total,10)
  assert.equal((await store.studentPage({...options('q=00031'),grade:'11'})).total,0)
  assert.equal((await store.studentPage({...options(''),grade:''})).total,4969)
  const first=await store.studentPage(options(''))
  assert.equal(first.total,5000)
  assert.equal(first.items.length,25)
  const second=await store.studentPage(options('page=2'))
  assert.equal(new Set([...first.items,...second.items].map(s=>s.id)).size,50)
  assert.equal((await store.studentPage(options('q=student+4999'))).items[0].id,'04999')
  assert.equal((await store.studentPage(options('q=%25'))).total,0)
  assert.equal((await store.bookPage(options('q=QR-00001'))).items[0].codeRanges[0],'QR-00001')
  assert.equal((await store.bookPage(options('q=author&summary=1'))).items[0].codeRanges,undefined)
  assert.equal((await store.copyInfo('QR-00001')).name,'Student 1')
  assert.equal(await store.copyInfo('unknown'),null)
  const report=await store.dashboard()
  assert.equal(report.totalBooks,250)
  assert.equal(report.totalAvailable,0)
  assert.equal(report.overdueCount,250)
  assert.equal(report.overdueRentals.length,10)
  assert.equal(report.accruedLateFees,5000)
  const history=await store.historyPage('00001',options('page=2'))
  assert.equal(history.items.length,25)
  assert.equal(history.accruedLateFees,5000)
  assert.equal((await store.rentalPage(options('q=QR-00001'))).total,1)
  t.mock.method(globalThis,'fetch', async path=>Response.json(await store.rentalPage(options(path.split('?')[1]))))
  const exported=await readExport('/api/rentals?overdue=1')
  assert.equal(exported.length,250)
  assert.equal(new Set(exported.map(r=>r.id)).size,250)
  assert.equal(exported[249].fineAccrued,20)
  await db.execute("INSERT INTO copies SELECT 'B-'||id,'00001','New','available' FROM books")
  const book=await store.bookDetails('00001',2)
  assert.equal(book.quantity,251)
  assert.equal(book.available,250)
  assert.equal(book.copies.length,24)
})

test('database transport has a bounded timeout and never retries a failed write',async t=>{
  let requests=0
  t.mock.method(globalThis,'fetch',async (input,init)=>{
    requests++
    assert.ok(init.signal instanceof AbortSignal)
    throw new DOMException('Timed out','TimeoutError')
  })
  const client=connect('libsql://test.turso.io','fake')
  t.after(()=>client.close())
  await assert.rejects(client.execute('CREATE TABLE test(id INTEGER)'))
  assert.equal(requests,1)
})

test('timeouts return a distinct status and warn before resubmission',async t=>{
  const {api} = await import('../lib/api.js')
  t.mock.method(console,'error',()=>{})
  const route=api(async()=>{throw new Error('Transport failed',{cause:new DOMException('Timeout','TimeoutError')})})
  const response=await route(new Request('https://example.org/api/checkout',{method:'POST'}))
  assert.equal(response.status,504)
  assert.match((await response.json()).error,/Check the records/)
})
