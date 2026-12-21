// Rental rules (all money is in ZAR — R)
const RENTAL_PRICE = 20.00       // standard price to rent any book
const RENTAL_DAYS = 14           // books are due 2 weeks after checkout
const OVERDUE_FEE_PER_WEEK = 10  // R10 for each week overdue (part-week rounds up)

// Damage fee matrix (checkout condition → return condition → fee)
const DAMAGE_MATRIX = {
  New:  { New: 0,  Good: 15, Fair: 40, Poor: 80 },
  Good: { New: 0,  Good: 0,  Fair: 20, Poor: 55 },
  Fair: { New: 0,  Good: 0,  Fair: 0,  Poor: 30 },
  Poor: { New: 0,  Good: 0,  Fair: 0,  Poor: 0  },
}

function today() {
  return new Date().toISOString().split('T')[0]
}

function daysBetween(a, b) {
  return Math.max(0, Math.round((new Date(b) - new Date(a)) / 86_400_000))
}

// Add days to a YYYY-MM-DD date and return YYYY-MM-DD.
function addDays(dateStr, days) {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

// Overdue fine: R10 for each week (or part of a week) past the due date.
function overdueFee(overdueDays) {
  return Math.ceil(overdueDays / 7) * OVERDUE_FEE_PER_WEEK
}

function generateCodes(startCode, quantity) {
  const match = startCode.match(/^(.*?)(\d+)$/)
  if (!match) return quantity === 1 ? [startCode] : null
  const [, prefix, digits] = match
  const start = parseInt(digits, 10)
  return Array.from({ length: quantity }, (_, i) => prefix + String(start + i).padStart(digits.length, '0'))
}

export { RENTAL_PRICE, RENTAL_DAYS, DAMAGE_MATRIX, today, daysBetween, addDays, overdueFee, generateCodes }
