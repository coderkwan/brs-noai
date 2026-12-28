import { checkoutTimestamp, daysBetween, overdueFee, RENTAL_PRICE } from './rules.mjs'

export function loanCharges(r, date) {
  const active = r.status === 'active' && r.requiresReturn !== 0
  const days = r.requiresReturn === 0 ? 0 : daysBetween(r.dueDate, active ? date : r.returnDate)
  const rental = r.terms ? JSON.parse(r.terms).rental : r.book?.rentalPrice ?? RENTAL_PRICE
  const late = active ? overdueFee(days, r.terms) : r.lateFee
  const damage = active ? 0 : r.damageFee
  const amount = rental + late + damage
  return { ...r, days, rental, late, damage, amount }
}

export function studentStatement(rentals, date) {
  const totals = { active: 0, rental: 0, late: 0, damage: 0, amount: 0 }
  const rows = rentals.map(r => {
    const row = loanCharges(r, date)
    const { rental, late, damage, amount } = row
    if (r.status === 'active' && r.requiresReturn !== 0) totals.active++
    totals.rental += rental
    totals.late += late
    totals.damage += damage
    totals.amount += amount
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
