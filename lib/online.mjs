import { inventoryReport } from './inventoryReport.mjs'
import { checkStudents } from './studentCsv.mjs'
import { prepareCheckout } from './checkout.mjs'
import { identifierError } from './studentIds.mjs'
import { queries, late } from './queries.mjs'
import { randomUUID } from 'node:crypto'
import { defaults, gradeDeadline } from './settings.mjs'
import { checkoutTimestamp, RENTAL_PRICE, DAMAGE_MATRIX, today, daysBetween, overdueFee, generateCodes, codeRanges } from './rules.mjs'

const fail = error => ({ ok: false, error })
const text = value => typeof value === 'string' ? value.trim() : ''
const inventory = `SELECT b.*, count(c.code) AS quantity,
  sum(CASE WHEN c.status='available' THEN 1 ELSE 0 END) AS available
  FROM books b LEFT JOIN copies c ON b.id=c.bookId`
const loanFields = "r.*, b.isbn,b.title,b.author,b.edition,b.department,b.bookPrice,b.rentalPrice,s.name"
const loanFrom = `FROM rentals r JOIN books b ON r.bookId=b.id JOIN students s ON r.studentId=s.id`
const loans = `SELECT ${loanFields} ${loanFrom}`
function details({ isbn,title,author,edition,department,bookPrice,rentalPrice,name,...r }) {
  return { ...r, dueDate:r.dueDate || null, book: { id:r.bookId,isbn,title,author,edition,department,bookPrice,rentalPrice },
    student: { id:r.studentId,name }, overdueDays: r.requiresReturn ? daysBetween(r.dueDate, r.returnDate || today()) : 0 }
}

export function online(client) {
  async function write(action) {
    const tx = await client.transaction('write')
    try {
      const execute = (sql,...args) => tx.execute({ sql,args })
      const one = async (...args) => (await execute(...args)).rows[0]
      const result = await action(execute, one)
      if (result.ok) await tx.commit()
      else await tx.rollback()
      return result
    } finally {
      tx.close()
    }
  }
  async function rows(sql,...args) {
    return (await client.execute({ sql,args })).rows
  }
  async function inventoryBooks(query) {
    const where = query ? ' WHERE b.isbn LIKE ? OR b.title LIKE ? OR b.author LIKE ? OR b.department LIKE ?' : ''
    const books = await rows(`SELECT b.*, json_group_array(c.code) FILTER (WHERE c.code IS NOT NULL) AS codes,
      sum(CASE WHEN c.status='available' THEN 1 ELSE 0 END) AS available
      FROM books b LEFT JOIN copies c ON b.id=c.bookId${where} GROUP BY b.id`,
      ...(query ? Array(4).fill('%'+query+'%') : []))
    return books.map(({ codes, ...book }) => {
      const values = JSON.parse(codes)
      return { ...book, quantity: values.length, codeRanges: codeRanges(values) }
    })
  }
  function studentChange({id,name,originalId,studentNumber,parentPhone,grade}, edit) {
    const error = identifierError(id, studentNumber)
    if (error) return fail(error)
    name = text(name)
    if (!name) return fail('Full name is required')
    return write(async (execute, one) => {
      if ((!edit || id !== originalId) && await one('SELECT id FROM students WHERE id=?',id)) return fail('PIN already exists')
      if (edit) {
        const result = await execute(`UPDATE students SET id=?,name=?,
          studentNumber=?,parentPhone=coalesce(?,parentPhone),
          grade=coalesce(?,grade) WHERE id=?`,
          id,name,studentNumber,
          parentPhone === undefined ? null : text(parentPhone),grade === undefined ? null : text(grade),originalId)
        if (!result.rowsAffected) return fail('Student not found')
        if (originalId !== id) await execute('UPDATE rentals SET studentId=? WHERE studentId=?',id,originalId)
      } else await execute('INSERT INTO students(id,name,studentNumber,parentPhone,grade) VALUES(?,?,?,?,?)',
        id,name,studentNumber,text(parentPhone),text(grade))
      return {ok:true,student:await one('SELECT * FROM students WHERE id=?',id)}
    })
  }
  const settingsSQL = 'SELECT config FROM settings WHERE id=1'
  const configOf = row => row ? JSON.parse(row.config) : defaults
  const activeSQL = loans + " WHERE r.status='active' AND r.requiresReturn=1"
  return {
    ...queries(client, loanFields, loanFrom, details),
    getSettings: async () => configOf((await rows(settingsSQL))[0]),
    saveSettings: (config,apply) => write(async execute => {
      await execute('INSERT OR REPLACE INTO settings(id,config) VALUES(1,?)',JSON.stringify(config))
      let updated = 0
      if (apply) {
        const grades = await execute("SELECT DISTINCT grade FROM students WHERE grade IS NOT NULL")
        for (const {grade} of grades.rows) {
          const date = gradeDeadline(config,grade)
          if (!date) continue
          const result = await execute(`UPDATE rentals SET dueDate=? WHERE status='active' AND requiresReturn=1 AND dueDate<>?
            AND studentId IN (SELECT id FROM students WHERE grade=?)`,date,date,grade)
          updated += result.rowsAffected
        }
      }
      return {ok:true,updated}
    }),
    importStudents: async (students,commit) => {
      const sql = `SELECT id,studentNumber FROM students
        WHERE id IN (SELECT value FROM json_each(?))
           OR studentNumber IN (SELECT value FROM json_each(?))`
      const args = ['id','studentNumber'].map(key=>JSON.stringify(students.map(s=>s[key])))
      if (!commit) return checkStudents(students,await rows(sql,...args))
      return write(async execute => {
        const result = checkStudents(students,(await execute(sql,...args)).rows)
        if (!result.ok) return result
        await execute(`INSERT INTO students(id,name,studentNumber,parentPhone,grade)
          SELECT value->>'$.id',value->>'$.name',value->>'$.studentNumber',value->>'$.parentPhone',value->>'$.grade'
          FROM json_each(?)`,JSON.stringify(students))
        return result
      })
    },
    listStudents: () => rows('SELECT * FROM students'),
    addStudent: input => studentChange(input,false),
    updateStudent: input => studentChange(input,true),
    deleteStudent: id => write(async (execute,one) => {
      if (await one('SELECT id FROM rentals WHERE studentId=? LIMIT 1',id)) return fail('Student has rental history and cannot be deleted')
      return (await execute('DELETE FROM students WHERE id=?',id)).rowsAffected ? {ok:true} : fail('Student not found')
    }),
    async studentHistory(id) {
      const [students, history] = await client.batch([
        {sql:'SELECT * FROM students WHERE id=?',args:[id]},
        {sql:loans+' WHERE r.studentId=?',args:[id]}
      ],'read')
      if (!students.rows.length) return fail('Student not found')
      const rentals = history.rows.map(details)
      const accruedLateFees = rentals.reduce((sum,r) => sum + (r.status==='active' ? overdueFee(r.overdueDays,r.terms) : 0),0)
      return {ok:true,student:students.rows[0],rentals,accruedLateFees}
    },
    updateBook: (id, { isbn, title, author, edition, department, bookPrice, returnable }) => write(async (execute, one) => {
      if (await one('SELECT id FROM books WHERE isbn=? AND id<>?', isbn, id)) return fail('ISBN already in use')
      const result = await execute('UPDATE books SET isbn=?,title=?,author=?,edition=?,returnable=coalesce(?,returnable),department=coalesce(?,department),bookPrice=CASE WHEN ? THEN ? ELSE bookPrice END WHERE id=?',
        isbn, title, author, edition, returnable ?? null, department ?? null, Number(bookPrice !== undefined), bookPrice ?? null, id)
      return result.rowsAffected ? { ok: true } : fail('Book not found')
    }),
    deleteBook: id => write(async (execute, one) => {
      if (await one('SELECT id FROM rentals WHERE bookId=? LIMIT 1', id)) {
        return fail('Books with rental history cannot be deleted.')
      }
      await execute('DELETE FROM copies WHERE bookId=?', id)
      const result = await execute('DELETE FROM books WHERE id=?', id)
      return result.rowsAffected ? { ok: true } : fail('Book not found')
    }),
    async bookDetails(id, page=1) {
      const [books, copies] = await client.batch([
        { sql: inventory+' WHERE b.id=? GROUP BY b.id', args: [id] },
        { sql: 'SELECT * FROM copies WHERE bookId=? ORDER BY code LIMIT 24 OFFSET ?', args: [id,(page-1)*24] }
      ], 'read')
      return books.rows.length ? { ...books.rows[0], copies: copies.rows } : null
    },
    async bookByIsbn(isbn) {
      const matches = await rows(`SELECT isbn,title,author,edition,department,bookPrice,returnable FROM books
        WHERE upper(replace(replace(isbn,'-',''),' ',''))=? ORDER BY (isbn=?) DESC LIMIT 1`,isbn,isbn)
      return matches[0]
    },
    listBooks: () => inventoryBooks(),
    searchBooks: ({query}) => inventoryBooks(query),
    addBook({isbn,title,author,edition,department,returnable,bookPrice = null,condition = 'New',startCode,quantity}) {
      const qty = Number(quantity)
      if (!text(isbn) || !text(title) || !text(startCode) || !Object.hasOwn(DAMAGE_MATRIX,condition) ||
          !Number.isSafeInteger(qty) || qty < 1 || qty > 5000) return fail('Check book details and quantity (1–5000)')
      const codes = generateCodes(text(startCode),qty)
      if (!codes || new Set(codes).size !== qty) return fail('Use a unique sequential copy code')
      return write(async (execute,one) => {
        const existing = await one('SELECT id FROM books WHERE isbn=?',text(isbn))
        const id = existing?.id || randomUUID()
        if (!existing) await execute('INSERT INTO books(id,isbn,title,author,edition,rentalPrice,bookPrice,department,returnable) VALUES(?,?,?,?,?,?,?,?,?)',id,text(isbn),text(title),text(author),text(edition),RENTAL_PRICE,bookPrice,text(department),returnable ?? 1)
        else if (bookPrice != null || text(department) || returnable != null) {
          await execute('UPDATE books SET returnable=coalesce(?,returnable),bookPrice=coalesce(?,bookPrice),department=coalesce(?,department) WHERE id=?',
            returnable ?? null,bookPrice,text(department) || null,id)
        }
        const result = await execute(`INSERT INTO copies(code,bookId,condition,status)
          SELECT value,?,?,'available' FROM json_each(?) WHERE true ON CONFLICT(code) DO NOTHING`,id,condition,JSON.stringify(codes))
        if (result.rowsAffected !== qty) return fail('A QR code is already in use')
        const book = await one(inventory+' WHERE b.id=? GROUP BY b.id',id)
        return {ok:true,book,created:!existing,added:qty}
      })
    },
    checkoutBook: ({studentId,code,codes = [code],conditions,issuedBy = null}) => write(async (execute,one) => {
      const student = await one('SELECT * FROM students WHERE id=?',studentId)
      const selected = JSON.stringify(codes)
      const copies = await execute(`SELECT c.*, b.isbn,b.returnable FROM copies c JOIN books b ON b.id=c.bookId
        WHERE c.code IN (SELECT value FROM json_each(?))`,selected)
      const active = await execute(`SELECT r.copyCode, b.isbn FROM rentals r JOIN books b ON b.id=r.bookId
        WHERE r.studentId=? AND r.status='active'`,studentId)
      const settings = configOf(await one(settingsSQL))
      const result = prepareCheckout({student,settings,codes,conditions,copies:copies.rows,active:active.rows,issuedBy,newId:randomUUID})
      if (!result.ok) return result
      await execute(`INSERT INTO rentals(id,copyCode,bookId,studentId,checkoutDate,dueDate,checkoutCondition,status,issuedBy,terms,requiresReturn)
        SELECT value->>'$.id',value->>'$.copyCode',value->>'$.bookId',?,?,coalesce(value->>'$.dueDate',''),
          value->>'$.checkoutCondition','active',?,value->>'$.terms',value->>'$.requiresReturn'
        FROM json_each(?)`,studentId,result.rental.checkoutDate,issuedBy,JSON.stringify(result.rentals))
      await execute(`UPDATE copies SET status='out',condition=entry.value->>'$.checkoutCondition'
        FROM json_each(?) AS entry WHERE copies.code=entry.value->>'$.copyCode'`,JSON.stringify(result.rentals))
      const book = await one(inventory+' WHERE b.id=? GROUP BY b.id',result.rental.bookId)
      return {...result,book}
    }),
    checkinBook: ({code,returnCondition}) => write(async (execute,one) => {
      if (!Object.hasOwn(DAMAGE_MATRIX,returnCondition)) return fail('Invalid condition')
      const loan = await one(activeSQL+' AND r.copyCode=?',code)
      if (!loan) return fail('No active rental for this copy')
      const date = today()
      const overdueDays = daysBetween(loan.dueDate,date)
      const lateFee = overdueFee(overdueDays,loan.terms)
      const damageFee = (loan.terms ? JSON.parse(loan.terms).damage : DAMAGE_MATRIX[loan.checkoutCondition])[returnCondition]
      const rental = await one(`UPDATE rentals SET status='returned',returnDate=?,returnCondition=?,lateFee=?,damageFee=?
        WHERE id=? RETURNING *`,date,returnCondition,lateFee,damageFee,loan.id)
      await execute("UPDATE copies SET status='available',condition=? WHERE code=?",returnCondition,code)
      const book = await one(inventory+' WHERE b.id=? GROUP BY b.id',loan.bookId)
      return {ok:true,rental,book,student:details(loan).student,overdueDays,lateFee,damageFee,totalFee:lateFee+damageFee}
    }),
    activeRentals: async () => (await rows(activeSQL)).map(details),
    allRentals: async () => (await rows(loans)).map(details),
    async inventoryReport() {
      const generated = checkoutTimestamp()
      const date = generated.slice(0,10)
      // Aggregate copies and rental history separately so reissues never inflate stock.
      const [books,activity] = await client.batch([
        inventory+' GROUP BY b.id ORDER BY b.title COLLATE NOCASE,b.isbn',
        {sql:`SELECT bookId,
          count(*) FILTER (WHERE status='returned') AS returned,
          count(*) FILTER (WHERE requiresReturn=0) AS kept,
          count(*) FILTER (WHERE status='active' AND requiresReturn=1) AS "out",
          count(*) FILTER (WHERE status='active' AND requiresReturn=1 AND dueDate<?) AS overdue,
          sum(coalesce(json_extract(terms,'$.rental'),b.rentalPrice)) AS rental,
          sum(lateFee) FILTER (WHERE status='returned') AS late,
          sum(${late}) AS accrued,
          sum(damageFee) FILTER (WHERE status='returned') AS damage
          FROM rentals r JOIN books b ON b.id=r.bookId GROUP BY bookId`,args:[date,date,date]}
      ],'read')
      return inventoryReport(books.rows,activity.rows,generated)
    },
    async generateReport() {
      const [books,active,returned] = await client.batch([inventory+' GROUP BY b.id',activeSQL,
        "SELECT count(*) AS returnedRentals,coalesce(sum(lateFee+damageFee),0) AS returnedFees FROM rentals WHERE status='returned'"],'read')
      const overdueRentals = active.rows.map(details).filter(r=>r.overdueDays>0).map(r=>({...r,fineAccrued:overdueFee(r.overdueDays,r.terms)}))
      return {...returned.rows[0],inventory:books.rows,activeRentals:active.rows.length,
        totalBooks:books.rows.reduce((n,b)=>n+b.quantity,0),totalAvailable:books.rows.reduce((n,b)=>n+b.available,0),
        overdueRentals,overdueCount:overdueRentals.length,accruedLateFees:overdueRentals.reduce((n,r)=>n+r.fineAccrued,0)}
    }
  }
}
