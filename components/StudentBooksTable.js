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
      <table className="w-full min-w-[710px] print:min-w-0 text-xs text-left tabular-nums">
        <thead>
          <tr>
            {['QR code', 'ISBN', 'Book name', 'Author', 'Issue date', 'Returned', 'Price'].map(label => (
              <th key={label} scope="col" className={`p-2 ${label === 'Price' ? 'text-right' : ''}`}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r,index) => (
            <tr key={r.id} className={`border-b border-ink-200 align-top text-ink-950 ${Math.floor(index/pageSize) === current ? '' : 'hidden print:table-row'}`}>
              <td className="p-2 font-mono">{r.copyCode}</td>
              <td className="p-2">{r.book?.isbn || '—'}</td>
              <td className="p-2 font-semibold">{r.book?.title || 'Title unavailable'}</td>
              <td className="p-2">{r.book?.author || '—'}</td>
              <td className="p-2 whitespace-nowrap">
                {r.checkoutDate?.slice(0, 10) || '—'}
                <span className="block text-ink-600">{r.checkoutDate?.slice(11) || 'Time unknown'}</span>
              </td>
              <td className="p-2">{r.requiresReturn === 0 ? 'N/A' : r.status === 'returned' ? 'Yes' : r.days > 0 ? 'No · Overdue' : 'No'}</td>
              <td className="p-2 text-right whitespace-nowrap">{money(r.book?.bookPrice)}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7}>No books have been issued to this student.</td></tr>}
        </tbody>
        <tbody className="border-t-2 border-forest-600 font-bold">
          <tr>
            <th scope="row" colSpan={6} className="p-2 text-right">Total book value</th>
            <td className="p-2 text-right whitespace-nowrap">{money(totals.bookValue)}</td>
          </tr>
        </tbody>
      </table>
    </div>
    </>
  )
}
