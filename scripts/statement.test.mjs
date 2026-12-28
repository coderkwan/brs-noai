import test from 'node:test'
import assert from 'node:assert/strict'
import { studentStatement } from '../lib/statement.mjs'

test('statement uses accrued and final penalties once and excludes inventory value', () => {
  const loan = { checkoutDate:'2026-01-01', dueDate:'2026-01-15', status:'active',
    book:{ rentalPrice:20, bookPrice:450 } }
  const { rows, totals } = studentStatement([
    { ...loan, status:'returned', returnDate:'2026-01-16', lateFee:10, damageFee:20 },
    { ...loan, checkoutDate:'2026-01-09', dueDate:'2026-01-23' },
    loan
  ], '2026-01-23')
  assert.deepEqual(totals, { active:2, rental:60, late:30, damage:20, amount:110 })
  assert.deepEqual(rows.map(r=>r.amount), [20,50,40])
  assert.equal(studentStatement([], '2026-01-23').totals.amount, 0)
  assert.equal(studentStatement(Array(201).fill(loan), '2026-01-15').totals.amount, 4020)
})
