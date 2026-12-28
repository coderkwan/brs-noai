import { checkoutTimestamp, daysBetween, overdueFee } from './rules.mjs'

export function loanCharges(r, date) {
  const active = r.status === 'active' && r.requiresReturn !== 0
  const days = r.requiresReturn === 0 ? 0 : daysBetween(r.dueDate, active ? date : r.returnDate)
  const overdue = active && days > 0
  const missingPrice = overdue && r.book?.bookPrice == null
  const replacement = overdue ? r.book?.bookPrice ?? 0 : 0
  const late = r.requiresReturn === 0 ? 0 : active ? overdueFee(days,r.terms) : r.lateFee ?? 0
  return { ...r, days, late, replacement, missingPrice, amount:Math.round((late + replacement)*100)/100 }
}

export function studentStatement(rentals, date) {
  const totals = { active: 0, bookValue: 0, late: 0, replacement: 0, amount: 0 }
  const rows = rentals.map(r => {
    const row = loanCharges(r, date)
    const { late, replacement, amount } = row
    if (r.status === 'active' && r.requiresReturn !== 0) totals.active++
    totals.bookValue = Math.round((totals.bookValue + (r.book?.bookPrice ?? 0))*100)/100
    totals.late = Math.round((totals.late + late)*100)/100
    totals.replacement = Math.round((totals.replacement + replacement)*100)/100
    totals.amount = Math.round((totals.amount + amount)*100)/100
    return row
  }).sort((a,b) => b.checkoutDate.localeCompare(a.checkoutDate))
  return { rows, totals }
}

export async function loadStatement(db, id) {
  const history = await db.studentHistory(id)
  if (!history.ok) return null
  const generated = checkoutTimestamp()
  const { rows, totals } = studentStatement(history.rentals, generated.slice(0,10))
  rows.sort((a,b) => a.status.localeCompare(b.status))
  return { student: history.student, generated, rows, totals }
}
