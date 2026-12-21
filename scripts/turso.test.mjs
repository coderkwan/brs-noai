import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { online } from '../lib/online.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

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
  const loan = {studentId:'001',code:'ABC01'}
  assert.ok((await db.checkoutBook(loan)).ok)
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
