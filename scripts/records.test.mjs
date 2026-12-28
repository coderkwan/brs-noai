import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

test('checkout, backup, return and offline recovery', async t => {
  const original = process.cwd()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brs-'))
  process.chdir(dir)
  t.after(() => {
    process.chdir(original)
    fs.rmSync(dir, { recursive: true, force: true })
  })
  const cli = fileURLToPath(new URL('./records.mjs', import.meta.url))
  function run(...args) {
    const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
  }
  const db = await import('../lib/local.js')
  const imported = [{line:2,id:'0000000000001',studentNumber:'00000001',name:'Example',grade:'11',parentPhone:''}]
  assert.ok(db.importStudents(imported,false).ok)
  assert.equal(db.getStudent(imported[0].id),null)
  assert.ok(db.importStudents(imported,true).ok)
  assert.equal(db.importStudents(imported,true).ok,false)
  assert.equal(db.getStudent(imported[0].id).grade,'11')
  assert.equal(db.studentPage({page:1,size:25,q:'',grade:'11'}).total,2)
  assert.equal(db.gradeCounts().find(g=>g.grade==='11').count,2)
  const loan = { studentId: 'S-1001', code: 'EJ-01' }
  db.saveSettings({...db.getSettings(), deadlines:[{grade:'11', date:'2099-12-01'}]},false)
  for (const codes of [['DP-01','unknown'],['EJ-01','EJ-02'],['EJ-01','EJ-01'],[]]) {
    assert.equal(db.checkoutBook({studentId:loan.studentId,codes}).ok,false)
    assert.equal(db.activeRentals().length,0)
  }
  const checkout = db.checkoutBook(loan)
  assert.equal(checkout.dueDate,'2099-12-01')
  assert.ok(checkout.ok)
  assert.match(checkout.rental.checkoutDate, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  assert.match(checkout.dueDate, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(db.checkoutBook(loan).ok, false)
  assert.match(db.checkoutBook({...loan,code:'EJ-02'}).error, /EJ-01 .*9780134685991/)
  const read = () => fs.readFileSync('data.json', 'utf8')
  const issued = read()
  run('backup')
  const file = 'backups/' + fs.readdirSync('backups')[0]
  const overdue = JSON.parse(issued)
  overdue.rentals[0].dueDate = new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10)
  fs.writeFileSync('data.json', JSON.stringify(overdue))
  const restarted = await import('../lib/local.js?restart')
  assert.equal(restarted.studentHistory(loan.studentId).accruedLateFees, 20)
  assert.equal(restarted.generateReport().accruedLateFees, 20)
  assert.ok(restarted.checkinBook({ code: loan.code, returnCondition: 'Fair' }).ok)
  assert.equal(restarted.generateReport().returnedFees, 20)
  assert.equal(restarted.generateReport().accruedLateFees, 0)
  assert.ok(restarted.checkoutBook({...loan,code:'EJ-02'}).ok)
  const returned = read()
  run('restore', file)
  assert.equal(read(), returned)
  overdue.copies[0].status = 'available'
  fs.writeFileSync('bad.json', JSON.stringify(overdue))
  assert.equal(spawnSync(process.execPath, [cli, 'restore', 'bad.json', '--apply']).status, 1)
  assert.equal(read(), returned)
  run('restore', file, '--apply')
  assert.equal(read(), issued)
  const batch = db.checkoutBook({studentId:loan.studentId,codes:['DP-01','CC-01'],conditions:['Poor','Good'],issuedBy:'principal'})
  assert.equal(batch.rentals.length,2)
  assert.equal(db.copyInfo('DP-01').condition,'Poor')
  assert.equal(db.copyInfo('CC-01').condition,'Good')
  assert.ok(batch.rentals.every(r=>r.issuedBy==='principal' && r.checkoutDate===batch.rental.checkoutDate))
  assert.equal(db.activeRentals().length,3)
  db.addBook({isbn:'123',title:'Workbook',startCode:'W01',quantity:1,returnable:0})
  assert.equal(db.checkoutBook({...loan,code:'W01'}).dueDate,null)
  assert.equal(db.inventoryReport().totals.kept,1)
  assert.equal(db.activeRentals().length,3)
  assert.equal(db.checkinBook({code:'W01',returnCondition:'Fair'}).ok,false)
  run('backup')
  const previous = fs.readdirSync('backups').find(name => name.startsWith('before-restore'))
  assert.equal(fs.readFileSync('backups/' + previous, 'utf8'), returned)
})
