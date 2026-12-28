import { limitSchema } from './limit.mjs'
import { createClient } from '@libsql/client/web'

export function connect(url = process.env.TURSO_DATABASE_URL, authToken = process.env.TURSO_AUTH_TOKEN) {
  if (!/^libsql:\/\/[a-z0-9.-]+\.turso\.io\/?$/i.test(url || '') || !authToken?.trim()) {
    throw Error('Configure TURSO_DATABASE_URL and TURSO_AUTH_TOKEN')
  }
  return createClient({ url: url.replace('libsql:', 'https:'), authToken,
    fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10000) }) })
}

export async function setup(client) {
  await client.batch([
    limitSchema,
    'CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, config TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS students (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS books (id TEXT PRIMARY KEY NOT NULL, isbn TEXT UNIQUE NOT NULL, title TEXT NOT NULL, author TEXT, edition TEXT, rentalPrice REAL NOT NULL)',
    `CREATE TABLE IF NOT EXISTS copies (code TEXT PRIMARY KEY NOT NULL, bookId TEXT NOT NULL REFERENCES books(id),
      condition TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('available','out')))`,
    `CREATE TABLE IF NOT EXISTS rentals (id TEXT PRIMARY KEY NOT NULL, copyCode TEXT NOT NULL REFERENCES copies(code),
      bookId TEXT NOT NULL REFERENCES books(id), studentId TEXT NOT NULL REFERENCES students(id) ON UPDATE CASCADE,
      checkoutDate TEXT NOT NULL, dueDate TEXT NOT NULL, checkoutCondition TEXT NOT NULL,
      returnDate TEXT, returnCondition TEXT, damageFee REAL DEFAULT 0, lateFee REAL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('active','returned')))`,
    "CREATE UNIQUE INDEX IF NOT EXISTS active_copy ON rentals(copyCode) WHERE status='active'",
    "CREATE UNIQUE INDEX IF NOT EXISTS active_title ON rentals(studentId,bookId) WHERE status='active'",
    'CREATE INDEX IF NOT EXISTS by_student ON rentals(studentId)',
    'CREATE INDEX IF NOT EXISTS by_book ON copies(bookId)',
    'CREATE INDEX IF NOT EXISTS student_names ON students(name COLLATE NOCASE,id)',
    'CREATE INDEX IF NOT EXISTS book_titles ON books(title COLLATE NOCASE,id)',
    'CREATE INDEX IF NOT EXISTS copy_order ON copies(bookId,code)',
    'CREATE INDEX IF NOT EXISTS copy_status ON copies(bookId,status)',
    'CREATE INDEX IF NOT EXISTS rental_book ON rentals(bookId)',
    'CREATE INDEX IF NOT EXISTS student_history ON rentals(studentId,checkoutDate DESC,id)',
    'CREATE INDEX IF NOT EXISTS rental_dates ON rentals(checkoutDate DESC,id)',
    "CREATE INDEX IF NOT EXISTS active_due ON rentals(dueDate,id) WHERE status='active'",
    "CREATE INDEX IF NOT EXISTS returned_fees ON rentals(lateFee,damageFee) WHERE status='returned'",

  ], 'write')
  const students = await client.execute('PRAGMA table_info(students)')
  for (const field of ['studentNumber', 'parentPhone', 'grade']) {
    if (!students.rows.some(column => column.name === field)) {
      await client.execute(`ALTER TABLE students ADD COLUMN ${field} TEXT`)
    }
  }
  const books = await client.execute('PRAGMA table_info(books)')
  if (!books.rows.some(column => column.name === 'bookPrice')) {
    await client.execute('ALTER TABLE books ADD COLUMN bookPrice REAL CHECK(bookPrice >= 0)')
  }
  if (!books.rows.some(column => column.name === 'department')) {
    await client.execute('ALTER TABLE books ADD COLUMN department TEXT')
  }
  if (!books.rows.some(column => column.name === 'returnable')) {
    await client.execute('ALTER TABLE books ADD COLUMN returnable INTEGER NOT NULL DEFAULT 1 CHECK(returnable IN (0,1))')
  }
  const columns = await client.execute('PRAGMA table_info(rentals)')
  for (const field of ['issuedBy', 'terms']) {
    if (!columns.rows.some(column => column.name === field)) {
      await client.execute(`ALTER TABLE rentals ADD COLUMN ${field} TEXT`)
    }
  }
  if (!columns.rows.some(column => column.name === 'requiresReturn')) {
    await client.execute('ALTER TABLE rentals ADD COLUMN requiresReturn INTEGER NOT NULL DEFAULT 1 CHECK(requiresReturn IN (0,1))')
  }

}
