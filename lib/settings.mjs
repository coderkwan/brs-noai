import { RENTAL_PRICE, RENTAL_DAYS, OVERDUE_FEE_PER_WEEK, DAMAGE_MATRIX, addDays, today } from './rules.mjs'

export const defaults = {
  days: RENTAL_DAYS, rental: RENTAL_PRICE, weekly: OVERDUE_FEE_PER_WEEK,
  damage: DAMAGE_MATRIX, deadlines: []
}
export const conditions = Object.keys(DAMAGE_MATRIX)

const money = n => typeof n === 'number' && n >= 0 && n <= Number.MAX_SAFE_INTEGER / 100 &&
  Number(n.toFixed(2)) === n
const normalize = grade => String(grade ?? '').trim().toUpperCase()

export function settingsError(s, apply = false) {
  if (!Number.isInteger(s?.days) || s.days < 1 || s.days > 3650) return 'Enter a loan period between 1 and 3650 days.'
  if (!money(s.rental) || !money(s.weekly)) return 'Enter non-negative fees with up to two decimal places.'
  for (const from of conditions) for (const to of conditions) {
    if (!money(s.damage?.[from]?.[to])) return 'Check the damage fees. Use non-negative amounts with up to two decimal places.'
  }
  if (!Array.isArray(s.deadlines)) return 'Check the grade deadlines.'
  const grades = new Set()
  for (const row of s.deadlines) {
    const grade = normalize(row?.grade)
    if (typeof row?.grade !== 'string' || !grade || grades.has(grade)) return 'Enter a unique grade for each deadline.'
    grades.add(grade)
    const date = row.date
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || addDays(date,0) !== date) return 'Enter a valid date for each grade.'
    if (apply && date < today()) return 'Update expired deadlines before applying them to existing loans.'
  }
  return null
}

export function gradeDeadline(settings, grade) {
  const key = normalize(grade)
  const exact = settings.deadlines.find(row => normalize(row.grade) === key)
  const year = key.match(/^(\d+)\s*[A-Z]+$/)?.[1]
  return exact?.date ?? (year && settings.deadlines.find(row => normalize(row.grade) === year)?.date)
}

export function dueFor(settings, grade, date) {
  return gradeDeadline(settings, grade) || addDays(date, settings.days)
}

export function issueTerms({rental, weekly, damage}, condition) {
  return JSON.stringify({rental, weekly, damage:damage[condition]})
}
