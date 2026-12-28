import fs from 'node:fs'
import { randomUUID } from 'node:crypto'

function validate(bytes) {
  const data = JSON.parse(bytes)
  function index(table, key) {
    if (!Array.isArray(data[table])) throw Error('Missing table ' + table)
    const rows = new Map()
    for (const row of data[table]) {
      const id = row?.[key]
      if (typeof id !== 'string' || !id.trim() || rows.has(id)) throw Error('Invalid or duplicate key in ' + table)
      rows.set(id, row)
    }
    return rows
  }
  const books = index('books', 'id')
  const copies = index('copies', 'code')
  const students = index('students', 'id')
  const rentals = index('rentals', 'id')
  const active = new Set()
  for (const book of books.values()) {
    if (!book.title || !book.isbn) throw Error('Incomplete book')
  }
  for (const student of students.values()) {
    if (!student.name) throw Error('Incomplete student')
  }
  for (const r of rentals.values()) {
    if (!copies.has(r.copyCode) || copies.get(r.copyCode).bookId !== r.bookId ||
        !['active', 'returned'].includes(r.status) ||
        ![r.damageFee, r.lateFee].every(n => Number.isFinite(n) && n >= 0) ||
        !(r.requiresReturn === 0 && r.dueDate === null ? [r.checkoutDate] : [r.checkoutDate, r.dueDate]).every(d => typeof d === 'string' && Number.isFinite(Date.parse(d)))) {
      throw Error('Invalid rental')
    }
    // The app permits removing students once their loans are returned.
    if (r.status === 'active') {
      if (active.has(r.copyCode) || !students.has(r.studentId)) throw Error('Inconsistent active rental')
      active.add(r.copyCode)
    }
  }
  for (const copy of copies.values()) {
    if (!books.has(copy.bookId) || copy.status !== (active.has(copy.code) ? 'out' : 'available')) {
      throw Error('Inconsistent inventory')
    }
  }
  console.log(books.size, 'titles,', copies.size, 'copies,', students.size, 'students,', rentals.size, 'rentals')
}

function snapshot(bytes, label) {
  fs.mkdirSync('backups', { recursive: true, mode: 0o700 })
  const file = 'backups/' + label + '-' + new Date().toISOString().replaceAll(':', '-') + '-' + randomUUID() + '.json'
  fs.writeFileSync(file, bytes, { flag: 'wx', mode: 0o600, flush: true })
  if (!fs.readFileSync(file).equals(bytes)) throw Error('Snapshot verification failed')
  console.log('Saved', file)
}

function main() {
  const [action, source, confirm] = process.argv.slice(2)
  if (action === 'backup') {
    const bytes = fs.readFileSync('data.json')
    snapshot(bytes, 'backup')
    return validate(bytes)
  }
  if (action !== 'restore' || !source) throw Error('Provide a backup file to restore')
  const bytes = fs.readFileSync(source)
  validate(bytes)
  if (confirm !== '--apply') return console.log('Preview only. Stop the server before using --apply.')
  if (fs.existsSync('data.json')) snapshot(fs.readFileSync('data.json'), 'before-restore')
  const temp = 'data.json.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600, flush: true })
    fs.renameSync(temp, 'data.json')
  } finally {
    fs.rmSync(temp, { force: true })
  }
  console.log('Restored data.json. Restart the server.')
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
