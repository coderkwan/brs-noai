import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { online } from '../lib/online.mjs'
import { addDays, today } from '../lib/rules.mjs'
import { inventoryReport, localActivity } from '../lib/inventoryReport.mjs'

test('inventory counts repeated returns, active loans, overdue value and assessed fees independently',async t=>{
  const client=createClient({url:'file::memory:'})
  t.after(()=>client.close())
  await setup(client)
  const db=online(client)
  const studentId='0000000000001'
  await db.addStudent({id:studentId,studentNumber:'00000001',name:'Test'})
  const input={isbn:'100',title:'History',department:'History',startCode:'H01',bookPrice:100.25,quantity:2}
  await db.addBook(input)
  await db.addBook({...input,isbn:'200',title:'Math',startCode:'M01',bookPrice:null,quantity:1})
  for(const code of ['H01','H01','H01','M01']){
    assert.ok((await db.checkoutBook({studentId,code,conditions:['Good']})).ok)
    if((await db.allRentals()).length<=2) {
      await client.execute({sql:"UPDATE rentals SET dueDate=? WHERE status='active'",args:[addDays(today(),-1)]})
      await db.checkinBook({code,returnCondition:'Fair'})
    }
  }
  await client.execute({sql:"UPDATE rentals SET dueDate=? WHERE status='active' AND copyCode='H01'",args:[addDays(today(),-8)]})
  const report=await db.inventoryReport()
  assert.deepEqual(report.totals,{
    quantity:3,available:1,kept:0,issued:4,returned:2,out:2,overdue:1,unpriced:1,
    stockValue:200.50,outValue:100.25,overdueValue:100.25,replacement:100.25,late:20,accrued:20,charges:140.25
  })
  assert.equal(report.items[1].stockValue,null)
  assert.equal(report.items[0].returned,2)
  const books=await db.listBooks()
  const local=inventoryReport(books,localActivity(books,await db.allRentals(),today()),report.generated)
  assert.deepEqual(local.totals,report.totals)
})

test('one table per ISBN even with different formatting and prices',()=>{
  const books=[
    {id:'A',title:'Math',isbn:'978-1 23',quantity:2,available:1,bookPrice:20},
    {id:'B',title:'Math',isbn:'978123',quantity:1,available:1,bookPrice:30},
    {id:'C',title:'Math',isbn:'978124',quantity:1,available:1,bookPrice:50}
  ]
  const report=inventoryReport(books,[{bookId:'A',out:1,rental:15},{bookId:'B',returned:1,rental:20}],'2026-12-28')
  assert.equal(report.items.length,2)
  const first=report.items[0]
  assert.equal(first.quantity,3)
  assert.equal(first.issued,2)
  assert.equal(first.stockValue,70)
  assert.equal(first.bookPrice,null)
  assert.equal(first.charges,0)
  assert.equal(report.totals.stockValue,120)
})
