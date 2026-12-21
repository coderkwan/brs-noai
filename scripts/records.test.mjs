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
  const loan = { studentId: 'S-1001', code: 'EJ-01' }
  assert.ok(db.checkoutBook(loan).ok)
  assert.equal(db.checkoutBook(loan).ok, false)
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
  assert.equal(restarted.generateReport().returnedFees, 40)
  assert.equal(restarted.generateReport().accruedLateFees, 0)
  const returned = read()
  run('restore', file)
  assert.equal(read(), returned)
  overdue.copies[0].status = 'available'
  fs.writeFileSync('bad.json', JSON.stringify(overdue))
  assert.equal(spawnSync(process.execPath, [cli, 'restore', 'bad.json', '--apply']).status, 1)
  assert.equal(read(), returned)
  run('restore', file, '--apply')
  assert.equal(read(), issued)
  const previous = fs.readdirSync('backups').find(name => name.startsWith('before-restore'))
  assert.equal(fs.readFileSync('backups/' + previous, 'utf8'), returned)
})
