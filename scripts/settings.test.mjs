import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { online } from '../lib/online.mjs'
import { defaults, dueFor, settingsError } from '../lib/settings.mjs'
import { today, addDays } from '../lib/rules.mjs'
import { studentStatement } from '../lib/statement.mjs'
import { snapshot,restore } from './snapshot.mjs'

test('class overrides grade, unlisted students use the default period',()=>{
  const config = {...defaults,days:21,deadlines:[{grade:'11',date:'2030-11-01'},{grade:'11A',date:'2030-10-15'}]}
  assert.equal(dueFor(config,'11a','2030-01-01'),'2030-10-15')
  assert.equal(dueFor(config,'11 B','2030-01-01'),'2030-11-01')
  assert.equal(dueFor(config,null,'2030-01-01'),'2030-01-22')
  assert.ok(settingsError({...config,deadlines:[...config.deadlines,...config.deadlines]}))
  assert.ok(settingsError({...config,deadlines:[{grade:'11',date:'2030-02-30'}]}))
  assert.ok(settingsError({...config,weekly:-1}))
})

test('changing grade deadlines preserves agreed fees and returned history across restore',async t=>{
  const client = createClient({url:'file::memory:'})
  const copy = createClient({url:'file::memory:'})
  t.after(()=>{client.close(); copy.close()})
  await setup(client)
  const db = online(client)
  await db.addStudent({id:'0000000000001',studentNumber:'00012026',name:'Test',grade:'11A'})
  await db.addBook({isbn:'100',title:'Math',bookPrice:250,condition:'Good',startCode:'A01',quantity:2})
  const loan = {studentId:'0000000000001',code:'A01'}
  const deadline = days => [{grade:'11',date:addDays(today(),days)}]
  await db.saveSettings({...defaults,deadlines:deadline(-1)},false)
  assert.equal((await db.checkoutBook(loan)).ok,false)
  const config = structuredClone(defaults)
  config.weekly = 7.5
  config.deadlines = deadline(20)
  await db.saveSettings(config,false)
  assert.equal((await db.checkoutBook(loan)).dueDate,addDays(today(),20))
  const changed = {...defaults,deadlines:deadline(40)}
  await db.saveSettings(changed,false)
  assert.equal((await db.activeRentals())[0].dueDate,addDays(today(),20))
  assert.equal((await db.saveSettings(changed,true)).updated,1)
  assert.equal((await db.activeRentals())[0].dueDate,addDays(today(),40))
  await client.execute({sql:'UPDATE rentals SET dueDate=?',args:[addDays(today(),-8)]})
  assert.equal((await db.dashboard()).accruedLateFees,15)
  assert.equal((await db.historyPage('0000000000001',{page:1,size:25})).accruedLateFees,15)
  assert.equal((await db.generateReport()).accruedLateFees,15)
  assert.equal((await db.dashboard()).replacementFees,250)
  assert.equal((await db.inventoryReport()).totals.charges,265)
  assert.equal(studentStatement(await db.allRentals(),today()).totals.amount,265)
  assert.equal((await db.checkinBook({...loan,returnCondition:'Fair'})).totalFee,15)
  assert.equal((await db.saveSettings(changed,true)).updated,0)
  await restore(copy,await snapshot(client))
  assert.deepEqual(await online(copy).getSettings(),changed)
  assert.equal(studentStatement(await online(copy).allRentals(),today()).totals.amount,15)
})
