import test from 'node:test'
import { codeRanges } from '../lib/rules.mjs'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { online } from '../lib/online.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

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
  assert.ok((await db.addStudent({id:'001',name:'Test'})).ok)
  assert.deepEqual((await db.searchBooks({query:'math'}))[0].codeRanges, ['ABC01 – ABC02'])
  const loan = {studentId:'001',code:'ABC01'}
  assert.ok((await db.checkoutBook(loan)).ok)
  const details = await db.bookDetails((await db.listBooks())[0].id)
  assert.equal(details.title, 'Math')
  assert.equal((await db.deleteBook(details.id)).ok, false)
  assert.deepEqual(details.copies.map(c => [c.code, c.condition, c.status]), [
    ['ABC01', 'Good', 'out'], ['ABC02', 'Good', 'available']
  ])
  assert.equal(await db.bookDetails('missing'), null)
  assert.equal((await db.checkoutBook(loan)).ok,false)
  assert.equal((await db.checkoutBook({...loan,code:'ABC02'})).ok,false)
  assert.ok((await db.updateStudent({originalId:'001',id:'002',name:'Test'})).ok)
  assert.equal((await db.studentHistory('002')).rentals.length,1)
  assert.equal((await db.generateReport()).totalAvailable,1)
  assert.equal((await db.deleteStudent('002')).ok,false)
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
