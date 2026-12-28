import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@libsql/client'
import { setup } from '../lib/turso.mjs'
import { online } from '../lib/online.mjs'
import { parseStudents, checkStudents } from '../lib/studentCsv.mjs'

const header = 'Name,Student ID,PIN\n'
test('reads UTF-8 spreadsheet exports with leading zeros and quoted values',()=>{
  const rows = parseStudents('\uFEFF"PIN","Name","Student ID","Parent phone","Grade"\r\n0000000000001,"Test, ""One""",00000001,+268 0000 0000,11A\r\n')
  assert.deepEqual(rows,[{line:2,id:'0000000000001',name:'Test, "One"',studentNumber:'00000001',parentPhone:'+268 0000 0000',grade:'11A'}])
  for (const bad of ['',header,header+'A,123',header+'"A,123,123','PIN,PIN,Name\n1,2,a']) assert.throws(()=>parseStudents(bad))
})

test('invalid identifiers and duplicate rows report original line numbers',()=>{
  const rows = parseStudents(header+'A,00000001,0000000000001\n\nB,00000001,0000000000001\nC,abc,123')
  const check = checkStudents(rows,[])
  assert.equal(check.ok,false)
  assert.match(check.errors.join(' '),/Row 4: PIN repeats row 2/)
  assert.match(check.errors.join(' '),/Row 4: Student ID repeats row 2/)
  assert.match(check.errors.join(' '),/Row 5: PIN/)
})

test('rechecks conflicts at commit and leaves other rows untouched',async t=>{
  const client=createClient({url:'file::memory:'})
  t.after(()=>client.close())
  await setup(client)
  const db=online(client)
  const rows=parseStudents(header+'A,00000001,0000000000001\nB,00000002,0000000000002')
  assert.ok((await db.importStudents(rows,false)).ok)
  assert.equal((await db.listStudents()).length,0)
  assert.ok((await db.addStudent({...rows[1],id:'0000000000003'})).ok)
  assert.equal((await db.importStudents(rows,true)).ok,false)
  assert.equal((await db.listStudents()).length,1)
  rows[1].studentNumber='00000003'
  assert.ok((await db.importStudents(rows,true)).ok)
  assert.equal((await db.listStudents()).length,3)
})
