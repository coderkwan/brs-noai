import { slicePage } from './pages.mjs'
import { RENTAL_PRICE, RENTAL_DAYS, DAMAGE_MATRIX, today, daysBetween, addDays, overdueFee, generateCodes, codeRanges } from './rules.mjs'
import { v4 as uuid } from 'uuid'
import fs from 'fs'
import path from 'path'

// ── Seed data ────────────────────────────────────────────────────────────────

// A book is the catalogue entry (one per title). ISBN is reference only.
const BOOKS = [
  { id: 'b-001', isbn: '9780134685991', title: 'Effective Java',  author: 'Joshua Bloch',     edition: '3rd', rentalPrice: 20.00 },
  { id: 'b-002', isbn: '9780201633610', title: 'Design Patterns', author: 'Gang of Four',      edition: '1st', rentalPrice: 20.00 },
  { id: 'b-003', isbn: '9780132350884', title: 'Clean Code',      author: 'Robert C. Martin',  edition: '1st', rentalPrice: 20.00 },
]

// A copy is one physical book with its own QR code. status: 'available' | 'out'
const COPIES = [
  { code: 'EJ-01', bookId: 'b-001', condition: 'Good', status: 'available' },
  { code: 'EJ-02', bookId: 'b-001', condition: 'Good', status: 'available' },
  { code: 'DP-01', bookId: 'b-002', condition: 'Fair', status: 'available' },
  { code: 'CC-01', bookId: 'b-003', condition: 'New',  status: 'available' },
  { code: 'CC-02', bookId: 'b-003', condition: 'New',  status: 'available' },
]

const STUDENTS = [
  { id: 'S-1001', name: 'Alice Dube',   grade: '11' },
  { id: 'S-1002', name: 'Bongani Nkosi', grade: '12' },
  { id: 'S-1003', name: 'Chidi Okafor',  grade: '10' },
]

// Rentals: { id, copyCode, bookId, studentId, checkoutDate, dueDate,
//            checkoutCondition, returnDate|null, returnCondition|null,
//            damageFee, lateFee, status }
const RENTALS = []

// ── Persistence ─────────────────────────────────────────────────────────────
// Read on startup, write after every change. Arrays are updated in place so
// all the functions below keep working against the same references.

const DATA_FILE = path.join(process.cwd(), 'data.json')

function save() {
  const data = { books: BOOKS, copies: COPIES, students: STUDENTS, rentals: RENTALS }
  const temp = DATA_FILE + "." + uuid() + ".tmp"
  try {
    fs.writeFileSync(temp, JSON.stringify(data, null, 2), { flag: "wx", mode: 0o600, flush: true })
    fs.renameSync(temp, DATA_FILE)
  } catch (error) {
    fs.rmSync(temp, { force: true })
    if (fs.existsSync(DATA_FILE)) load()
    throw error
  }
}

function load() {
  if (!fs.existsSync(DATA_FILE)) {
    save() // first run — write the seed data out
    return
  }
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
  BOOKS.length = 0; BOOKS.push(...data.books)
  COPIES.length = 0; COPIES.push(...data.copies)
  STUDENTS.length = 0; STUDENTS.push(...data.students)
  RENTALS.length = 0; RENTALS.push(...data.rentals)
}

load()

// ── Helpers ───────────────────────────────────────────────────────────────────

// Attach copy counts to a catalogue book for display.
function bookWithCounts(book) {
  const copies = COPIES.filter(c => c.bookId === book.id)
  return {
    ...book,
    quantity: copies.length,
    available: copies.filter(c => c.status === 'available').length,
  }
}

// ── Inventory ─────────────────────────────────────────────────────────────────

export function bookDetails(id,page=1) {
  load()
  const book = BOOKS.find(b => b.id === id)
  return book ? { ...bookWithCounts(book), copies: COPIES.filter(c => c.bookId === id).slice((page-1)*24,page*24) } : null
}

export function updateBook(id, fields) {
  load()
  const book = BOOKS.find(b => b.id === id)
  if (!book) return { ok: false, error: 'Book not found' }
  if (BOOKS.some(b => b.id !== id && b.isbn === fields.isbn)) {
    return { ok: false, error: 'ISBN already in use' }
  }
  Object.assign(book, fields)
  save()
  return { ok: true }
}

export function deleteBook(id) {
  load()
  const index = BOOKS.findIndex(b => b.id === id)
  if (index < 0) return { ok: false, error: 'Book not found' }
  if (RENTALS.some(r => r.bookId === id)) {
    return { ok: false, error: 'Books with rental history cannot be deleted.' }
  }
  BOOKS.splice(index, 1)
  for (let i = COPIES.length - 1; i >= 0; i--) {
    if (COPIES[i].bookId === id) COPIES.splice(i, 1)
  }
  save()
  return { ok: true }
}

function inventoryBook(book) {
  const codes = COPIES.filter(c => c.bookId === book.id).map(c => c.code)
  return { ...bookWithCounts(book), codeRanges: codeRanges(codes) }
}

export function listBooks() {
  load()
  return BOOKS.map(inventoryBook)
}

export function searchBooks({ query }) {
  load()
  const q = query.toLowerCase()
  return BOOKS
    .filter(b => b.isbn.includes(q) || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q))
    .map(inventoryBook)
}

// Builds `quantity` QR codes from the first one scanned, by incrementing its
// trailing number. e.g. startCode "EJ-01", quantity 3 -> EJ-01, EJ-02, EJ-03.
// Returns null if the code doesn't end in a number and more than one is needed.
// Add a book and its physical copies. `startCode` is the QR code scanned for
// the first copy; the rest are auto-generated by incrementing it.
// All copies in this batch share the given starting condition.
export function addBook({ isbn, title, author, edition, condition, startCode, quantity }) {
  const code = (startCode || '').trim()
  const qty = Number(quantity)
  if (!code) return { ok: false, error: 'Scan or enter the QR code for the first copy' }
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, error: 'Quantity must be at least 1' }

  const list = generateCodes(code, qty)
  if (!list) return { ok: false, error: 'QR code must end in a number to add more than one copy' }

  // No duplicates inside the batch, and no codes already in use.
  const seen = new Set()
  for (const code of list) {
    if (seen.has(code)) return { ok: false, error: `Duplicate QR code in the list: ${code}` }
    seen.add(code)
    if (COPIES.find(c => c.code === code)) return { ok: false, error: `QR code already in use: ${code}` }
  }

  // Find the catalogue entry by ISBN, or create it.
  let book = BOOKS.find(b => b.isbn === isbn)
  const created = !book
  if (!book) {
    book = { id: 'b-' + uuid().slice(0, 6), isbn, title, author, edition, rentalPrice: RENTAL_PRICE }
    BOOKS.push(book)
  }

  // One copy per QR code.
  for (const code of list) {
    COPIES.push({ code, bookId: book.id, condition, status: 'available' })
  }

  save()
  return { ok: true, book: bookWithCounts(book), created, added: list.length }
}

// ── Students ──────────────────────────────────────────────────────────────────

export function getStudent(studentId) {
  return STUDENTS.find(s => s.id === studentId) || null
}

export function listStudents() {
  return STUDENTS
}

// Add a new student. `id` is the 13-digit birth-certificate number.
export function addStudent({ id, name }) {
  id = (id || '').trim()
  name = (name || '').trim()

  if (!name) return { ok: false, error: 'Full name is required' }
  if (!id) return { ok: false, error: 'ID number is required' }
  if (!/^\d+$/.test(id)) return { ok: false, error: 'ID number must contain digits only' }
  if (getStudent(id)) return { ok: false, error: `Student ${id} already exists` }

  const student = { id, name }
  STUDENTS.push(student)
  save()
  return { ok: true, student }
}

// Edit a student's name and/or ID. `originalId` finds the existing record.
export function updateStudent({ originalId, id, name }) {
  const student = getStudent(originalId)
  if (!student) return { ok: false, error: 'Student not found' }

  id = (id || '').trim()
  name = (name || '').trim()

  if (!name) return { ok: false, error: 'Full name is required' }
  if (!id) return { ok: false, error: 'ID number is required' }
  if (!/^\d+$/.test(id)) return { ok: false, error: 'ID number must contain digits only' }
  if (id !== originalId && getStudent(id)) return { ok: false, error: `Student ${id} already exists` }

  // If the ID changed, keep any rental history pointing at the new ID
  if (id !== originalId) {
    RENTALS.filter(r => r.studentId === originalId).forEach(r => { r.studentId = id })
  }

  student.id = id
  student.name = name
  save()
  return { ok: true, student }
}

// Remove a student. Blocked if they still have books checked out.
export function deleteStudent(id) {
  const student = getStudent(id)
  if (!student) return { ok: false, error: 'Student not found' }

  const hasActive = RENTALS.some(r => r.studentId === id && r.status === 'active')
  if (hasActive) return { ok: false, error: `Cannot remove ${student.name} — they have active rentals` }

  const index = STUDENTS.findIndex(s => s.id === id)
  STUDENTS.splice(index, 1)
  save()
  return { ok: true }
}

export function studentHistory(studentId) {
  const student = getStudent(studentId)
  if (!student) return { ok: false, error: 'Student not found' }
  const rentals = RENTALS.filter(r => r.studentId === studentId).map(r => ({
    ...r,
    book: BOOKS.find(b => b.id === r.bookId),
  }))
  const accruedLateFees = rentals
    .filter(r => r.status === 'active')
    .reduce((sum, r) => sum + overdueFee(daysBetween(r.dueDate, today())), 0)
  return { ok: true, student, rentals, accruedLateFees }
}

// ── Checkout ──────────────────────────────────────────────────────────────────

// Check out one copy, identified by its scanned QR code.
export function checkoutBook({ studentId, code }) {
  const student = getStudent(studentId)
  if (!student) return { ok: false, error: `Student ${studentId} not found` }

  const copy = COPIES.find(c => c.code === code)
  if (!copy) return { ok: false, error: `No book found for QR code ${code}` }
  if (copy.status !== 'available') return { ok: false, error: `Copy ${code} is already checked out` }

  const book = BOOKS.find(b => b.id === copy.bookId)

  // Don't let a student hold two copies of the same title at once.
  const already = RENTALS.find(
    r => r.studentId === studentId && r.bookId === book.id && r.status === 'active'
  )
  if (already) return { ok: false, error: `${student.name} already has "${book.title}" checked out` }

  const checkoutDate = today()
  const dueDate = addDays(checkoutDate, RENTAL_DAYS)
  const rental = {
    id: 'r-' + uuid().slice(0, 8),
    copyCode: copy.code,
    bookId: book.id,
    studentId,
    checkoutDate,
    dueDate,
    checkoutCondition: copy.condition,
    returnDate: null,
    returnCondition: null,
    damageFee: 0,
    lateFee: 0,
    status: 'active',
  }
  RENTALS.push(rental)
  copy.status = 'out'
  save()
  return { ok: true, rental, book: bookWithCounts(book), student, dueDate }
}

// ── Check-in ──────────────────────────────────────────────────────────────────

// Check in one copy, identified by its scanned QR code.
export function checkinBook({ code, returnCondition }) {
  const copy = COPIES.find(c => c.code === code)
  if (!copy) return { ok: false, error: `No book found for QR code ${code}` }

  const rental = RENTALS.find(r => r.copyCode === code && r.status === 'active')
  if (!rental) return { ok: false, error: `Copy ${code} is not checked out` }

  const book = BOOKS.find(b => b.id === rental.bookId)
  const student = getStudent(rental.studentId)

  const returnDate = today()
  const overdueDays = daysBetween(rental.dueDate, returnDate)
  const lateFee = overdueFee(overdueDays)
  const damageFee = DAMAGE_MATRIX[rental.checkoutCondition]?.[returnCondition] ?? 0

  rental.returnDate = returnDate
  rental.returnCondition = returnCondition
  rental.lateFee = lateFee
  rental.damageFee = damageFee
  rental.status = 'returned'

  copy.status = 'available'
  copy.condition = returnCondition // this copy now carries its returned condition

  save()
  return {
    ok: true, rental, book: bookWithCounts(book), student,
    overdueDays, lateFee, damageFee,
    totalFee: lateFee + damageFee,
  }
}

// ── Active rentals ────────────────────────────────────────────────────────────

export function activeRentals() {
  return RENTALS.filter(r => r.status === 'active').map(r => ({
    ...r,
    book: BOOKS.find(b => b.id === r.bookId),
    student: getStudent(r.studentId),
    overdueDays: daysBetween(r.dueDate, today()),
  }))
}

export function allRentals() {
  return RENTALS.map(r => ({
    ...r,
    book: BOOKS.find(b => b.id === r.bookId),
    student: getStudent(r.studentId),
  }))
}

// ── Reports ───────────────────────────────────────────────────────────────────

export function generateReport() {
  const active = RENTALS.filter(r => r.status === 'active')
  const returned = RENTALS.filter(r => r.status === 'returned')
  const overdueList = active.filter(r => daysBetween(r.dueDate, today()) > 0)
  const returnedFees = returned.reduce((s, r) => s + r.lateFee + r.damageFee, 0)
  const accruedLateFees = active.reduce((s, r) => s + overdueFee(daysBetween(r.dueDate, today())), 0)

  return {
    totalBooks: COPIES.length,
    totalAvailable: COPIES.filter(c => c.status === 'available').length,
    activeRentals: active.length,
    returnedRentals: returned.length,
    overdueCount: overdueList.length,
    returnedFees,
    accruedLateFees,
    inventory: BOOKS.map(bookWithCounts),
    overdueRentals: overdueList.map(r => ({
      ...r,
      book: BOOKS.find(b => b.id === r.bookId),
      student: getStudent(r.studentId),
      overdueDays: daysBetween(r.dueDate, today()),
      fineAccrued: overdueFee(daysBetween(r.dueDate, today())),
    })),
  }
}

const matches = (q,...values) => values.some(v=>v?.toLowerCase().includes(q.toLowerCase()))
export function studentPage(options) {
  return slicePage(listStudents().filter(s=>matches(options.q,s.id,s.name)),options)
}
export function bookPage(options) {
  const code = copyInfo(options.q)
  return slicePage(listBooks().filter(b=>matches(options.q,b.title,b.author,b.isbn)||code?.isbn===b.isbn),options)
}
export function historyPage(id,options) {
  const {rentals,...result} = studentHistory(id)
  return result.ok ? {...result,...slicePage(rentals,options)} : result
}
export function rentalPage(options) {
  const list = options.overdue ? generateReport().overdueRentals : options.all ? allRentals() : activeRentals()
  return slicePage(list.filter(r=>matches(options.q,r.studentId,r.student?.name,r.book?.title)||options.q===r.copyCode),options)
}
export function copyInfo(code) {
  load()
  const copy = COPIES.find(c=>c.code===code)
  if (!copy) return null
  const book = BOOKS.find(b=>b.id===copy.bookId)
  const rental = RENTALS.find(r=>r.copyCode===code && r.status==='active')
  return {...copy,title:book.title,isbn:book.isbn,name:rental && getStudent(rental.studentId)?.name}
}
export function dashboard() {
  const {inventory,overdueRentals,...totals} = generateReport()
  return {...totals, overdueRentals:overdueRentals.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,10)}
}
