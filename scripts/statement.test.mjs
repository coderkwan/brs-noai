import test from 'node:test'
import assert from 'node:assert/strict'
import { studentStatement } from '../lib/statement.mjs'

test('statement uses accrued and final penalties once and includes only outstanding overdue book prices', () => {
  const loan = { checkoutDate:'2026-01-01', dueDate:'2026-01-15', status:'active',
    terms:JSON.stringify({rental:20,weekly:10}), book:{ rentalPrice:20, bookPrice:450 } }
  const { rows, totals } = studentStatement([
    { ...loan, status:'returned', returnDate:'2026-01-16', lateFee:10, damageFee:20 },
    { ...loan, checkoutDate:'2026-01-09', dueDate:'2026-01-23' },
    loan
  ], '2026-01-23')
  assert.deepEqual(totals, { active:2, late:30, replacement:450, amount:480 })
  assert.deepEqual(rows.map(r=>r.amount), [0,10,470])
  assert.equal(studentStatement([], '2026-01-23').totals.amount, 0)
  assert.equal(studentStatement(Array(201).fill(loan), '2026-01-15').totals.amount, 0)
})

test('first overdue day, unpriced books, permanent issues and on-time returns', () => {
  const issue = { status:'active', dueDate:'2026-01-15', terms:JSON.stringify({weekly:10}), book:{bookPrice:450} }
  const charges = changes => studentStatement([{ ...issue, ...changes }], '2026-01-16').rows[0]
  assert.equal(charges({}).amount, 460)
  assert.equal(charges({ book:{} }).missingPrice, true)
  assert.equal(charges({ book:{} }).amount, 10)
  assert.equal(charges({ requiresReturn:0 }).amount, 0)
  assert.equal(charges({ status:'returned', returnDate:issue.dueDate, damageFee:90 }).amount, 0)
})
