import test from 'node:test'
import { codeRanges, checkoutTimestamp } from '../lib/rules.mjs'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { online } from '../lib/online.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('checkout uses the school date and time across midnight', () => {
  assert.equal(checkoutTimestamp(new Date('2026-12-28T22:03:04Z')), '2026-12-29 00:03:04')
})

test('inventory ranges preserve gaps, prefixes and numeric order', () => {
  assert.deepEqual(codeRanges(['X10','X9','X12','B01','B02']), ['B01 – B02','X9 – X10','X12'])
  assert.deepEqual(codeRanges([]), [])
})

test('libSQL inventory, checkout, student update, return and reports', async t => {
  const dir = mkdtempSync(path.join(os.tmpdir(),'brs-test-'))
  const client = createClient({url:'file:'+dir+'/test.db'})
  t.after(()=>{ client.close(); rmSync(dir,{recursive:true,force:true}) })
  await setup(client)
  const db = online(client)
  assert.equal((await db.listBooks()).length,0)
  const book = {isbn:'123',title:'Math',condition:'Good',startCode:'ABC01',quantity:2}
  assert.ok((await db.addBook(book)).ok)
  assert.equal((await db.addBook({...book,isbn:'456',startCode:'ABC02'})).ok,false)
  assert.equal((await db.listBooks()).length,1)
  assert.equal((await db.searchBooks({query:'math'}))[0].available,2)
  assert.ok((await db.addStudent({id:'0000000000001',studentNumber:'00012026',name:'Test'})).ok)
  assert.deepEqual((await db.searchBooks({query:'math'}))[0].codeRanges, ['ABC01 – ABC02'])
  const loan = {studentId:'0000000000001',code:'ABC01'}
  const checkout = await db.checkoutBook(loan)
  assert.ok(checkout.ok)
  assert.match(checkout.rental.checkoutDate, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  assert.match(checkout.dueDate, /^\d{4}-\d{2}-\d{2}$/)
  const details = await db.bookDetails((await db.listBooks())[0].id)
  assert.equal(details.title, 'Math')
  assert.equal((await db.deleteBook(details.id)).ok, false)
  assert.deepEqual(details.copies.map(c => [c.code, c.condition, c.status]), [
    ['ABC01', 'Good', 'out'], ['ABC02', 'Good', 'available']
  ])
  assert.equal(await db.bookDetails('missing'), null)
  assert.equal((await db.checkoutBook(loan)).ok,false)
  assert.equal((await db.checkoutBook({...loan,code:'ABC02'})).ok,false)
  assert.ok((await db.updateStudent({originalId:'0000000000001',id:'0000000000002',studentNumber:'00012026',name:'Test'})).ok)
  assert.equal((await db.studentHistory('0000000000002')).rentals.length,1)
  assert.equal((await db.generateReport()).totalAvailable,1)
  assert.equal((await db.deleteStudent('0000000000002')).ok,false)
  assert.equal((await db.checkinBook({...loan,returnCondition:'Fair'})).totalFee,20)
  await setup(client)
  assert.equal((await db.generateReport()).returnedFees,20)
  assert.equal((await db.activeRentals()).length,0)
  assert.equal((await db.allRentals()).length,1)
})

test('inventory edits preserve copies and deletion removes their codes', async t => {
  const client = createClient({ url: 'file::memory:' })
  t.after(() => client.close())
  await setup(client)
  const db = online(client)
  const input = { isbn: '100', title: 'Math', author: 'A', edition: '2', condition: 'Good', startCode: 'M1', quantity: 2 }
  const { book } = await db.addBook(input)
  await db.addBook({ ...input, isbn: '200', startCode: 'B1' })
  assert.equal((await db.updateBook(book.id, { ...input, isbn: '200' })).ok, false)
  assert.ok((await db.updateBook(book.id, { ...input, title: 'Algebra' })).ok)
  const updated = await db.bookDetails(book.id)
  assert.equal(updated.title, 'Algebra')
  assert.equal(updated.copies.length, 2)
  assert.ok((await db.deleteBook(book.id)).ok)
  assert.equal(await db.bookDetails(book.id), null)
  assert.ok((await db.addBook(input)).ok)
})

test('one active copy per student and ISBN, regardless of formatting', async t => {
  const client = createClient({url:'file::memory:'})
  t.after(() => client.close())
  await setup(client)
  const db = online(client)
  for (const id of ['0000000000001','0000000000002']) assert.ok((await db.addStudent({id,studentNumber:id.slice(-4)+'2026',name:'Student '+id})).ok)
  for (const [isbn,startCode] of [['9780134685991','A01'],['978-0 13-468599-1','B01'],['9780132350884','C01']]) {
    assert.ok((await db.addBook({isbn,startCode,title:'Math',condition:'Good',quantity:2})).ok)
  }
  const issue = (code,studentId='0000000000001') => db.checkoutBook({code,studentId})
  assert.ok((await issue('A01')).ok)
  assert.match((await issue('B01')).error,/A01 .*ISBN/)
  assert.ok((await issue('A02','0000000000002')).ok)
  assert.ok((await issue('C01')).ok)
  assert.ok((await db.checkinBook({code:'A01',returnCondition:'Good'})).ok)
  assert.ok((await issue('B01')).ok)
})
