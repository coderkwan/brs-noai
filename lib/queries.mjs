import { matchesGrade } from './grades.mjs'
import { codeRanges, today, overdueFee, OVERDUE_FEE_PER_WEEK } from './rules.mjs'

const match = columns => columns.map(column => `instr(lower(${column}),lower(?))>0`).join(' OR ')
export const late = `CASE WHEN status='active' AND requiresReturn=1 AND dueDate<? THEN
  CAST((julianday(?)-julianday(dueDate)+6)/7 AS INTEGER)*coalesce(json_extract(terms,'$.weekly'),${OVERDUE_FEE_PER_WEEK}) ELSE 0 END`

export function queries(client, loanFields, loanFrom, details) {
  const loans = `SELECT ${loanFields} ${loanFrom}`
  async function page(from, order, args, {page,size}, fields='*', countFrom=from, orderArgs=[]) {
    const [count,records] = await client.batch([
      {sql:'SELECT count(*) AS total '+countFrom,args},
      {sql:`SELECT ${fields} ${from} ORDER BY ${order} LIMIT ? OFFSET ?`,args:[...args,...orderArgs,size,(page-1)*size]}
    ],'read')
    return {total:count.rows[0].total,items:records.rows}
  }

  return {
    async gradeCounts() {
      return (await client.execute('SELECT grade,count(*) AS count FROM students GROUP BY grade')).rows
    },
    async studentPage(options) {
      const {q,grade,section} = options
      const filters = []
      const args = []
      if (grade != null || section != null) {
        const values = (await client.execute('SELECT DISTINCT grade FROM students')).rows
          .filter(row=>matchesGrade(row.grade,options)).map(row=>row.grade ?? '')
        filters.push("coalesce(grade,'') IN (SELECT value FROM json_each(?))")
        args.push(JSON.stringify(values))
      }
      if (q) {
        filters.push('('+match(['id','name','studentNumber'])+')')
        args.push(q,q,q)
      }
      const where = filters.length ? ' WHERE '+filters.join(' AND ') : ''
      const order = (q ? '(id=? OR studentNumber=?) DESC,' : '')+'name COLLATE NOCASE,id'
      return page('FROM students'+where,order,args,options,'*',undefined,q?[q,q]:[])
    },
    async bookPage(options) {
      const {q,summary} = options
      const where = q ? ' WHERE '+match(['isbn','title','author','department'])+' OR id=(SELECT bookId FROM copies WHERE code=?)' : ''
      const from = 'FROM books'+where
      const codes = summary ? '' : ', (SELECT json_group_array(code) FROM copies WHERE bookId=books.id) AS codes'
      const result = await page(from,'title COLLATE NOCASE,id',q?[q,q,q,q,q]:[],options,
        `*, (SELECT count(*) FROM copies WHERE bookId=books.id) AS quantity,
        (SELECT count(*) FROM copies WHERE bookId=books.id AND status='available') AS available${codes}`)
      if (!summary) result.items = result.items.map(({codes,...b})=>({...b,codeRanges:codeRanges(JSON.parse(codes))}))
      return result
    },
    async rentalPage(options) {
      const {q,all,overdue} = options
      const conditions = []
      const args = []
      if (!all || overdue) conditions.push("r.status='active' AND r.requiresReturn=1")
      if (overdue) { conditions.push('r.dueDate<?'); args.push(today()) }
      if (q) {
        const fields = ['r.studentId','s.studentNumber','s.name','b.title','b.isbn','r.copyCode','r.issuedBy','r.checkoutDate']
        conditions.push('('+match(fields)+')')
        args.push(...fields.map(()=>q))
      }
      const where = conditions.length ? ' WHERE '+conditions.join(' AND ') : ''
      const from = loanFrom+where
      const result = await page(from,all?'r.checkoutDate DESC,r.id':'r.dueDate,r.id',args,options,
        loanFields, q?from:'FROM rentals r'+where)
      result.items = result.items.map(row=>{
        const rental = details(row)
        return overdue ? {...rental,fineAccrued:(rental.book.bookPrice ?? 0) + overdueFee(rental.overdueDays,rental.terms)} : rental
      })
      return result
    },
    async historyPage(id,{page,size}) {
      const date = today()
      const [student,totals,records] = await client.batch([
        {sql:'SELECT * FROM students WHERE id=?',args:[id]},
        {sql:`SELECT count(*) total,count(*) FILTER (WHERE status='active' AND requiresReturn=1) activeCount,coalesce(sum(${late}),0) accruedLateFees FROM rentals WHERE studentId=?`,args:[date,date,id]},
        {sql:loans+' WHERE r.studentId=? ORDER BY r.status,r.checkoutDate DESC,r.id LIMIT ? OFFSET ?',args:[id,size,(page-1)*size]}
      ],'read')
      return student.rows.length ? {ok:true,student:student.rows[0],...totals.rows[0],items:records.rows.map(details)}
        : {ok:false,error:'Student not found'}
    },
    async copyInfo(code) {
      const {rows} = await client.execute({sql:`SELECT c.code,c.condition,c.status,b.title,b.isbn,coalesce(r.requiresReturn,b.returnable) AS returnable,s.name
        FROM copies c JOIN books b ON c.bookId=b.id
        LEFT JOIN rentals r ON r.copyCode=c.code AND r.status='active'
        LEFT JOIN students s ON s.id=r.studentId WHERE c.code=?`,args:[code]})
      return rows[0] || null
    },
    async dashboard() {
      const date = today()
      const [stock,active,returned,overdue] = await client.batch([
        "SELECT count(*) totalBooks,count(*) FILTER(WHERE status='available') totalAvailable FROM copies",
        {sql:`SELECT count(*) activeRentals,coalesce(sum(b.bookPrice) FILTER(WHERE dueDate<?),0) replacementFees,count(*) FILTER(WHERE dueDate<?) overdueCount,
          coalesce(sum(${late}),0) accruedLateFees FROM rentals JOIN books b ON b.id=rentals.bookId WHERE status='active' AND requiresReturn=1`,args:[date,date,date,date]},
        "SELECT count(*) returnedRentals,coalesce(sum(lateFee),0) returnedFees FROM rentals WHERE status='returned'",
        {sql:loans+" WHERE r.status='active' AND r.requiresReturn=1 AND r.dueDate<? ORDER BY r.dueDate,r.id LIMIT 10",args:[date]}
      ],'read')
      return {...stock.rows[0],...active.rows[0],...returned.rows[0],
        overdueRentals:overdue.rows.map(details).map(r=>({...r,fineAccrued:(r.book.bookPrice ?? 0) + overdueFee(r.overdueDays,r.terms)}))}
    }
  }
}
