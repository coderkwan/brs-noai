'use client'
import { useState } from 'react'

const pageSize = 25
const money = value => value == null ? '—' : `R${value.toFixed(2)}`

export default function StudentBooksTable({ rows, totals }) {
  const [page, setPage] = useState(0)
  const last = Math.max(0,Math.ceil(rows.length / pageSize) - 1)
  const current = Math.min(page,last)
  return (
    <>
    {last > 0 && <nav aria-label="Statement pages" className="flex justify-end items-center gap-4 mb-3 text-sm print:hidden">
      <button disabled={!current} onClick={()=>setPage(current-1)} className="text-forest-700 disabled:opacity-50">Previous</button>
      <span>Page {current+1} of {last+1}</span>
      <button disabled={current===last} onClick={()=>setPage(current+1)} className="text-forest-700 disabled:opacity-50">Next</button>
    </nav>}
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full min-w-[620px] print:min-w-0 text-xs text-left tabular-nums">
        <thead>
          <tr>
            {['QR code', 'ISBN', 'Book name', 'Author', 'Returned', 'Price'].map(label => (
              <th key={label} scope="col" className={`p-2 ${label === 'Price' ? 'text-right' : ''}`}>{label}</th>
            ))}
          </tr>
        </thead>
        {rows.map((r,index) => (
          <tbody key={r.id} className={`border-b border-ink-200 break-inside-avoid ${Math.floor(index/pageSize) === current ? '' : 'hidden print:table-row-group'}`}>
            <tr className="align-top text-ink-950">
              <td className="p-2 font-mono">{r.copyCode}</td>
              <td className="p-2">{r.book?.isbn || '—'}</td>
              <td className="p-2 font-semibold">{r.book?.title || 'Title unavailable'}</td>
              <td className="p-2">{r.book?.author || '—'}</td>
              <td className="p-2">{r.requiresReturn === 0 ? 'N/A' : r.status === 'returned' ? 'Yes' : 'No'}</td>
              <td className="p-2 text-right whitespace-nowrap">{money(r.book?.bookPrice)}</td>
            </tr>
            <tr>
              <td colSpan={6} className="p-2 text-ink-600">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span>Issued {r.checkoutDate} by {r.issuedBy || 'Unknown'}</span>
                  <strong>{r.requiresReturn === 0 ? 'No return required' : `Due ${r.dueDate}`}</strong>
                  {r.returnDate && <span>Returned {r.returnDate}</span>}
                  {r.days > 0 && <strong className="text-rose-600">{r.days} {r.days === 1 ? 'day' : 'days'} late</strong>}
                  {r.book?.edition && <span>Edition {r.book.edition}</span>}
                  <span>Condition at issue {r.checkoutCondition}</span>
                  {r.returnCondition && <span>Condition at return {r.returnCondition}</span>}
                </div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Rental {money(r.rental)}</span>
                  <span>Late fee {money(r.late)}</span>
                  <span>Damage {money(r.damage)}</span>
                  <strong>Total charges {money(r.amount)}</strong>
                  <span className="break-all">Rental ID {r.id}</span>
                </div>
              </td>
            </tr>
          </tbody>
        ))}
        {!rows.length && <tbody><tr><td colSpan={6}>No books have been issued to this student.</td></tr></tbody>}
        <tbody className="border-t-2 border-forest-600 font-bold">
          <tr>
            <th scope="row" colSpan={6}>Total charges · Rental {money(totals.rental)} · Late fees {money(totals.late)} · Damage {money(totals.damage)} · Total {money(totals.amount)}</th>
          </tr>
        </tbody>
      </table>
    </div>
    </>
  )
}
