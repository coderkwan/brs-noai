import { normalizeIsbn } from './rules.mjs'
import { loanCharges } from './statement.mjs'

const counts = ['quantity','available','issued','returned','kept','out','overdue','unpriced']
const money = ['stockValue','outValue','overdueValue','rental','late','accrued','damage','charges']
const round = amount => Math.round(amount * 100) / 100

export function inventoryReport(books, activity, generated) {
  const byBook = new Map(activity.map(a=>[a.bookId,a]))
  const totals = Object.fromEntries([...counts,...money].map(key=>[key,0]))
  const groups = new Map()
  for (const book of books) {
    const row = {...book,...byBook.get(book.id)}
    for (const key of counts) row[key] ??= 0
    row.issued = row.out + row.returned + row.kept
    row.unpriced = row.bookPrice == null ? row.quantity : 0
    for (const [count,key] of [['quantity','stockValue'],['out','outValue'],['overdue','overdueValue']]) {
      row[key] = row[count] && row.bookPrice == null ? null : round(row[count] * (row.bookPrice ?? 0))
    }
    for (const key of ['rental','late','accrued','damage']) row[key] = round(row[key] ?? 0)
    row.charges = round(row.rental + row.late + row.accrued + row.damage)
    for (const key of counts) totals[key] += row[key]
    for (const key of money) totals[key] = round(totals[key] + (row[key] ?? 0))
    const isbn = normalizeIsbn(book.isbn)
    const group = groups.get(isbn)
    if (!group) {
      groups.set(isbn,row)
      continue
    }
    for (const key of counts) group[key] += row[key]
    for (const key of money) {
      if (group[key] != null || row[key] != null) group[key] = round((group[key] ?? 0) + (row[key] ?? 0))
    }
    if (group.bookPrice !== row.bookPrice) group.bookPrice = null
  }
  return { generated, items:[...groups.values()], totals }
}

export function localActivity(books, rentals, date) {
  const rows = new Map(books.map(book=>[book.id,{
    bookId:book.id, out:0, returned:0, overdue:0, rental:0, late:0, accrued:0, damage:0
  }]))
  const catalogue = new Map(books.map(book=>[book.id,book]))
  for (const loan of rentals) {
    const row = rows.get(loan.bookId)
    if (!row) continue
    const charges = loanCharges({...loan,book:catalogue.get(loan.bookId)},date)
    row.rental += charges.rental
    if (loan.requiresReturn === 0) {
      row.kept = (row.kept ?? 0) + 1
    } else if (loan.status === 'active') {
      row.out++
      if (charges.days > 0) row.overdue++
      row.accrued += charges.late
    } else {
      row.returned++
      row.late += charges.late
      row.damage += charges.damage
    }
  }
  return [...rows.values()]
}
