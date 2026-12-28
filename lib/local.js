import { inventoryReport as summarizeInventory, localActivity } from './inventoryReport.mjs'
import { matchesGrade } from './grades.mjs'
import { checkStudents } from './studentCsv.mjs'
import { prepareCheckout } from './checkout.mjs'
import { identifierError } from './studentIds.mjs'
import { slicePage } from './pages.mjs'
import { defaults, gradeDeadline } from './settings.mjs'
import { normalizeIsbn, checkoutTimestamp, RENTAL_PRICE, DAMAGE_MATRIX, today, daysBetween, overdueFee, generateCodes, codeRanges } from './rules.mjs'
import { v4 as uuid } from 'uuid'
import fs from 'fs'
import path from 'path'

// ── Seed data ────────────────────────────────────────────────────────────────

// Each catalogue entry groups physical copies by ISBN.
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
let settings = defaults

export function getSettings() {
  load()
  return settings
}

export function saveSettings(config, apply) {
  load()
  let updated = 0
  if (apply) for (const rental of RENTALS) {
    if (rental.status !== 'active' || rental.requiresReturn === 0) continue
    const date = gradeDeadline(config, getStudent(rental.studentId)?.grade)
    if (date && date !== rental.dueDate) {
      rental.dueDate = date
      updated++
    }
  }
  settings = config
  save()
  return {ok:true, updated}
}

// ── Persistence ─────────────────────────────────────────────────────────────
// Read on startup, write after every change. Arrays are updated in place so
// all the functions below keep working against the same references.

const DATA_FILE = path.join(process.cwd(), 'data.json')

function save() {
  const data = { books: BOOKS, copies: COPIES, students: STUDENTS, rentals: RENTALS, settings }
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
  settings = data.settings ?? defaults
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

export function bookByIsbn(isbn) {
  load()
  return BOOKS.find(book => book.isbn === isbn) || BOOKS.find(book => normalizeIsbn(book.isbn) === isbn)
}

export function listBooks() {
  load()
  return BOOKS.map(inventoryBook)
}

export function searchBooks({ query }) {
  load()
  const q = query.toLowerCase()
  return BOOKS
    .filter(b => b.isbn.includes(q) || b.title.toLowerCase().includes(q) || (b.author || '').toLowerCase().includes(q) || (b.department || '').toLowerCase().includes(q))
    .map(inventoryBook)
}

// Builds `quantity` QR codes from the first one scanned, by incrementing its
// trailing number. e.g. startCode "EJ-01", quantity 3 -> EJ-01, EJ-02, EJ-03.
// Returns null if the code doesn't end in a number and more than one is needed.
// Add a book and its physical copies. `startCode` is the QR code scanned for
// the first copy; the rest are auto-generated by incrementing it.
// All copies in this batch share the given starting condition.
export function addBook({ isbn, title, author, edition, department, returnable, bookPrice = null, condition = 'New', startCode, quantity }) {
  load()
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
  if (typeof department === 'string' && department.trim()) book.department = department.trim()
  book.returnable = returnable ?? book.returnable ?? 1
  if (bookPrice != null) book.bookPrice = bookPrice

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

export function importStudents(students, commit) {
  load()
  const result = checkStudents(students,STUDENTS)
  if (result.ok && commit) {
    STUDENTS.push(...students.map(({line,...student})=>student))
    save()
  }
  return result
}

export function listStudents() {
  load()
  return STUDENTS
}

// Add a new student. `id` is the 13-digit birth-certificate number.
export function addStudent({ id, name, studentNumber, parentPhone, grade }) {
  load()
  const error = identifierError(id, studentNumber)
  if (error) return { ok:false, error }
  name = typeof name === 'string' ? name.trim() : ''

  if (!name) return { ok: false, error: 'Full name is required' }
  if (getStudent(id)) return { ok: false, error: `Student ${id} already exists` }

  const student = { id, name, studentNumber,
    parentPhone: typeof parentPhone === 'string' ? parentPhone.trim() : '',
    grade: typeof grade === 'string' ? grade.trim() : '' }
  STUDENTS.push(student)
  save()
  return { ok: true, student }
}

// Edit a student's name and/or ID. `originalId` finds the existing record.
export function updateStudent({ originalId, id, name, studentNumber, parentPhone, grade }) {
  load()
  const student = getStudent(originalId)
  if (!student) return { ok: false, error: 'Student not found' }

  const error = identifierError(id, studentNumber)
  if (error) return { ok:false, error }
  name = typeof name === 'string' ? name.trim() : ''

  if (!name) return { ok: false, error: 'Full name is required' }
  if (id !== originalId && getStudent(id)) return { ok: false, error: `Student ${id} already exists` }

  // If the ID changed, keep any rental history pointing at the new ID
  if (id !== originalId) {
    RENTALS.filter(r => r.studentId === originalId).forEach(r => { r.studentId = id })
  }

  student.id = id
  student.name = name
  student.studentNumber = studentNumber
  if (typeof parentPhone === 'string') student.parentPhone = parentPhone.trim()
  if (typeof grade === 'string') student.grade = grade.trim()
  save()
  return { ok: true, student }
}

// Remove a student. Blocked if they still have books checked out.
export function deleteStudent(id) {
  load()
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
  load()
  const student = getStudent(studentId)
  if (!student) return { ok: false, error: 'Student not found' }
  const rentals = RENTALS.filter(r => r.studentId === studentId).map(r => ({
    ...r,
    book: BOOKS.find(b => b.id === r.bookId),
  }))
  const accruedLateFees = rentals
    .filter(r => r.status === 'active' && r.requiresReturn !== 0)
    .reduce((sum, r) => sum + overdueFee(daysBetween(r.dueDate, today()), r.terms), 0)
  return { ok: true, student, rentals, accruedLateFees }
}

// ── Checkout ──────────────────────────────────────────────────────────────────

export function checkoutBook({ studentId, code, codes = [code], conditions, issuedBy = null }) {
  load()
  const requested = new Set(Array.isArray(codes) ? codes : [])
  const books = new Map(BOOKS.map(book => [book.id,book]))
  const selected = COPIES.filter(copy => requested.has(copy.code))
  const copies = selected.map(copy => ({...copy,returnable:books.get(copy.bookId).returnable,isbn:books.get(copy.bookId).isbn}))
  const active = RENTALS.filter(r => r.studentId === studentId && r.status === 'active')
    .map(r => ({copyCode:r.copyCode,isbn:books.get(r.bookId).isbn}))
  const result = prepareCheckout({student:getStudent(studentId),settings,codes,conditions,copies,active,issuedBy,
    newId:()=> 'r-' + uuid().slice(0,8)})
  if (!result.ok) return result
  RENTALS.push(...result.rentals)
  const byCode = new Map(selected.map(copy => [copy.code,copy]))
  for (const rental of result.rentals) {
    const copy = byCode.get(rental.copyCode)
    copy.status = 'out'
    copy.condition = rental.checkoutCondition
  }
  save()
  return {...result,book:bookWithCounts(books.get(result.rental.bookId))}
}

// ── Check-in ──────────────────────────────────────────────────────────────────

// Check in one copy, identified by its scanned QR code.
export function checkinBook({ code, returnCondition }) {
  load()
  const copy = COPIES.find(c => c.code === code)
  if (!copy) return { ok: false, error: `No book found for QR code ${code}` }

  const rental = RENTALS.find(r => r.copyCode === code && r.status === 'active')
  if (rental?.requiresReturn === 0) return {ok:false,error:'No return required for this copy.'}
  if (!rental) return { ok: false, error: `Copy ${code} is not checked out` }

  const book = BOOKS.find(b => b.id === rental.bookId)
  const student = getStudent(rental.studentId)

  const returnDate = today()
  const overdueDays = daysBetween(rental.dueDate, returnDate)
  const lateFee = overdueFee(overdueDays, rental.terms)
  const damageFee = (rental.terms ? JSON.parse(rental.terms).damage : DAMAGE_MATRIX[rental.checkoutCondition])?.[returnCondition] ?? 0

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
  load()
  return RENTALS.filter(r => r.status === 'active' && r.requiresReturn !== 0).map(r => ({
    ...r,
    book: BOOKS.find(b => b.id === r.bookId),
    student: getStudent(r.studentId),
    overdueDays: daysBetween(r.dueDate, today()),
  }))
}

export function allRentals() {
  load()
  return RENTALS.map(r => ({
    overdueDays: r.requiresReturn === 0 ? 0 : daysBetween(r.dueDate, r.returnDate || today()),
    ...r,
    book: BOOKS.find(b => b.id === r.bookId),
    student: getStudent(r.studentId),
  }))
}

// ── Reports ───────────────────────────────────────────────────────────────────

export function inventoryReport() {
  load()
  const generated = checkoutTimestamp()
  const books = BOOKS.map(bookWithCounts).sort((a,b)=>a.title.localeCompare(b.title))
  return summarizeInventory(books,localActivity(books,RENTALS,generated.slice(0,10)),generated)
}

export function generateReport() {
  load()
  const active = RENTALS.filter(r => r.status === 'active' && r.requiresReturn !== 0)
  const returned = RENTALS.filter(r => r.status === 'returned')
  const overdueList = active.filter(r => daysBetween(r.dueDate, today()) > 0)
  const returnedFees = returned.reduce((s, r) => s + r.lateFee + r.damageFee, 0)
  const accruedLateFees = active.reduce((s, r) => s + overdueFee(daysBetween(r.dueDate, today()), r.terms), 0)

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
      fineAccrued: overdueFee(daysBetween(r.dueDate, today()), r.terms),
    })),
  }
}

const matches = (q,...values) => values.some(v=>v?.toLowerCase().includes(q.toLowerCase()))
export function gradeCounts() {
  const counts = new Map()
  for (const {grade} of listStudents()) counts.set(grade,(counts.get(grade) ?? 0)+1)
  return Array.from(counts,([grade,count])=>({grade,count}))
}

export function studentPage(options) {
  return slicePage(listStudents().filter(s=>matchesGrade(s.grade,options) && matches(options.q,s.id,s.name,s.studentNumber)),options)
}
export function bookPage(options) {
  const code = copyInfo(options.q)
  return slicePage(listBooks().filter(b=>matches(options.q,b.title,b.author,b.department,b.isbn)||code?.isbn===b.isbn),options)
}
export function historyPage(id,options) {
  const {rentals,...result} = studentHistory(id)
  if (!result.ok) return result
  rentals.sort((a,b) => a.status.localeCompare(b.status) || b.checkoutDate.localeCompare(a.checkoutDate))
  const activeCount = rentals.filter(r => r.status === 'active' && r.requiresReturn !== 0).length
  return {...result,activeCount,...slicePage(rentals,options)}
}
export function rentalPage(options) {
  const list = options.overdue ? generateReport().overdueRentals : options.all ? allRentals() : activeRentals()
  if (options.all) list.sort((a,b)=>b.checkoutDate.localeCompare(a.checkoutDate))
  return slicePage(list.filter(r=>matches(options.q,r.studentId,r.student?.name,r.student?.studentNumber,r.book?.title,
    r.book?.isbn,r.copyCode,r.issuedBy,r.checkoutDate)),options)
}
export function copyInfo(code) {
  load()
  const copy = COPIES.find(c=>c.code===code)
  if (!copy) return null
  const book = BOOKS.find(b=>b.id===copy.bookId)
  const rental = RENTALS.find(r=>r.copyCode===code && r.status==='active')
  return {...copy,returnable:rental ? rental.requiresReturn ?? 1 : book.returnable ?? 1,title:book.title,isbn:book.isbn,name:rental && getStudent(rental.studentId)?.name}
}
export function dashboard() {
  const {inventory,overdueRentals,...totals} = generateReport()
  return {...totals, overdueRentals:overdueRentals.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,10)}
}
