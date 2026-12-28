import { limitSchema } from './limit.mjs'
import { createClient } from '@libsql/client/web'

export function connect(url = process.env.TURSO_DATABASE_URL, authToken = process.env.TURSO_AUTH_TOKEN) {
  if (!/^libsql:\/\/[a-z0-9.-]+\.turso\.io\/?$/i.test(url || '') || !authToken?.trim()) {
    throw Error('Configure TURSO_DATABASE_URL and TURSO_AUTH_TOKEN')
  }
  return createClient({ url: url.replace('libsql:', 'https:'), authToken,
    fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) })
}

export async function setup(client) {
  await client.batch([
    limitSchema,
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
    'CREATE INDEX IF NOT EXISTS by_book ON copies(bookId)'
  ], 'write')
}
