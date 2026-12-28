'use client'
import { useSearchParams } from 'next/navigation'
import { useRecords, Controls } from '@/components/Records'

const views = [
  ['All issues', '/rentals', '/api/rentals?all=1'],
  ['On loan', '/rentals?active=1', '/api/rentals'],
  ['Overdue', '/rentals?overdue=1', '/api/rentals?overdue=1'],
]

export default function RentalsPage() {
  const params = useSearchParams()
  const view = params.get('overdue') === '1' ? 2 : params.get('active') === '1' ? 1 : 0
  const list = useRecords(views[view][2])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink-950 tracking-tight">Issued books</h1>
        <p className="text-ink-600 text-sm mt-1">Issue times are shown in Eswatini local time.</p>
      </div>
      <div className="bg-white border border-ink-100 rounded-2xl overflow-hidden">
        <nav aria-label="Filter issued books" className="flex gap-2 px-4 py-3 border-b border-ink-100">
          {views.map(([label, href], index) => (
            <a key={href} href={href} aria-current={index === view ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 text-sm ${index === view ? 'bg-forest-50 font-medium text-forest-700' : 'text-ink-600 hover:bg-ink-50'}`}>
              {label}
            </a>
          ))}
        </nav>
        <Controls list={list} placeholder="Search student, title, ISBN, copy code, issuer or date" />
        {list.data && !list.items.length && <p className="text-sm text-ink-600 text-center py-12">No matching issues.</p>}
        {!!list.items.length && <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-ink-950">
            <thead className="bg-ink-50">
              <tr>
                {['Student', 'Book / copy', 'Issued by', 'Issue date & time', 'Due date', 'Status'].map(h => (
                  <th key={h} scope="col" className="px-4 py-3 text-xs text-ink-600 font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-50">
              {list.items.map(r => (
                <tr key={r.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">{r.student?.name || 'Unknown'}</p>
                    <p className="text-xs text-ink-600">{r.studentId}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{r.book?.title}</p>
                    <p className="text-xs font-mono text-ink-600">{r.copyCode}</p>
                    <details className="text-xs mt-1 text-ink-600">
                      <summary className="cursor-pointer text-forest-700">Details</summary>
                      <p>ISBN {r.book?.isbn}</p>
                      <p>Issued in {r.checkoutCondition} condition</p>
                      {r.status === 'active' && r.overdueDays > 0 && <p>Book price {r.missingPrice ? 'missing' : 'R'+r.replacement.toFixed(2)} · Late fee R{r.late.toFixed(2)}</p>}
                      {r.returnDate && <>
                        <p>Returned in {r.returnCondition} condition</p>
                        <p>Late fee R{r.lateFee.toFixed(2)}</p>
                      </>}
                      <p className="break-all">Issue ID {r.id}</p>
                    </details>
                  </td>
                  <td className="px-4 py-3">{r.issuedBy || 'Unknown'}</td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                    {r.checkoutDate.slice(0,10)}
                    <p className="text-xs text-ink-600">{r.checkoutDate.slice(11) || 'Time unknown'}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{r.dueDate || '—'}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {r.requiresReturn === 0 ? 'No return required' : r.status === 'returned' ? <>Returned<p className="text-xs text-ink-600">{r.returnDate}</p></>
                      : r.overdueDays > 0 ? <span className="text-rose-600">{r.overdueDays}d overdue</span>
                      : <span className="text-forest-700">On loan</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
      </div>
    </div>
  )
}
