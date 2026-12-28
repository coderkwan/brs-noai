import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { allowLogin } from '../lib/limit.mjs'
import { today, addDays } from '../lib/rules.mjs'
import { encrypt, decrypt, snapshot, restore } from './snapshot.mjs'
import { submit } from '../lib/client.js'
import { api } from '../lib/api.js'

test('school midnight and year rollover', () => {
  assert.equal(today(new Date('2026-12-31T21:59:59Z')), '2026-12-31')
  assert.equal(today(new Date('2026-12-31T22:00:00Z')), '2027-01-01')
  assert.equal(addDays('2026-12-31',14),'2027-01-14')
})

test('shared limit blocks after ten failures, then expires',async t=>{
  const db=createClient({url:'file::memory:'})
  t.after(()=>db.close())
  await setup(db)
  for(let i=0;i<10;i++) assert.ok(await allowLogin(db,false))
  assert.equal(await allowLogin(db,true),false)
  await db.execute('UPDATE login_limit SET expires=0')
  assert.ok(await allowLogin(db,true))
})

test('encrypted snapshot verifies integrity and refuses an occupied destination',async t=>{
  const db=createClient({url:'file::memory:'})
  const copy=createClient({url:'file::memory:'})
  t.after(()=>{db.close();copy.close()})
  await setup(db)
  await db.execute("INSERT INTO students(id,name) VALUES ('1','Example')")
  const data=await snapshot(db)
  const key=randomBytes(32)
  const encrypted=encrypt(data,key)
  await restore(copy,decrypt(encrypted,key))
  assert.deepEqual(await snapshot(copy),data)
  await assert.rejects(restore(copy,data),/empty database/)
  encrypted[30]^=1
  assert.throws(()=>decrypt(encrypted,key))
})

test('duplicate writes share one request, failure clears pending state',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')})
  const send=()=>submit('/api/checkin',{method:'POST',body:'{}'})
  const results=await Promise.all([send(),send()])
  assert.equal(fetch.mock.callCount(),1)
  assert.match(results[0].error,/check the records/)
  await send()
  assert.equal(fetch.mock.callCount(),2)
})

test('database errors return 503 without internal details',async t=>{
  t.mock.method(console,'error',()=>{})
  const route=api(async()=>{throw Error('private database details')})
  const response=await route(new Request('https://example.org/api/report'))
  assert.equal(response.status,503)
  assert.doesNotMatch(await response.text(),/private/)
})

test('restore a backup from before issuer tracking', async t => {
  const source = createClient({url:'file::memory:'})
  const copy = createClient({url:'file::memory:'})
  t.after(()=>{ source.close(); copy.close() })
  await setup(source)
  await source.execute('DROP TABLE settings')
  await source.execute('ALTER TABLE books DROP COLUMN returnable')
  await source.execute('ALTER TABLE rentals DROP COLUMN requiresReturn')
  await source.execute('ALTER TABLE rentals DROP COLUMN terms')
  await source.execute('ALTER TABLE rentals DROP COLUMN issuedBy')
  await source.execute('ALTER TABLE books DROP COLUMN department')
  await source.execute('ALTER TABLE books DROP COLUMN bookPrice')
  await source.execute('ALTER TABLE students DROP COLUMN studentNumber')
  await source.execute('ALTER TABLE students DROP COLUMN parentPhone')
  await source.execute("INSERT INTO students(id,name) VALUES ('001','Example')")
  await source.execute('ALTER TABLE students DROP COLUMN grade')
  const legacy = await snapshot(source)
  await restore(copy, legacy)
  await setup(source)
  assert.deepEqual(await snapshot(copy), await snapshot(source))
})
