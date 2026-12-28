import Image from 'next/image'
import StudentBooksTable from './StudentBooksTable'
import { PrintTimestamp } from './PrintButton'

const money = value => `R${value.toFixed(2)}`

export default function StudentStatement({ statement }) {
  const { student, generated, rows, totals } = statement
  const unpriced = rows.filter(row=>row.book?.bookPrice == null)
  const kept = rows.filter(row=>row.requiresReturn === 0).length
  const nextDue = rows.filter(r=>r.status === 'active' && r.dueDate).map(r=>r.dueDate).sort()[0]
  return (
    <article className="student-statement border border-ink-100 bg-white p-6">
      <header className="flex flex-wrap items-center gap-4 border-b-2 border-forest-600 pb-4">
        <Image src="/logo.png" alt="" width={52} height={52} priority />
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-forest-700">Manzini Central High School</p>
          <h2 className="text-2xl">Student book statement</h2>
        </div>
        <PrintTimestamp generated={generated} />
      </header>
      <div className="flex flex-wrap justify-between gap-4 my-5">
        <div>
          <h3 className="text-xl">{student.name}</h3>
          <p className="text-sm">PIN {student.id}{student.grade && ` · Grade ${student.grade}`}</p>
          <p className="text-sm">Student ID {student.studentNumber || '—'}</p>
          <p className="text-sm">Parent phone {student.parentPhone || '—'}</p>
          {nextDue && <p className="text-sm">Earliest outstanding due date {nextDue}</p>}
          <p className="text-sm text-ink-600">{rows.length} issued · {totals.active} still out · {rows.length - totals.active - kept} returned{kept > 0 && ` · ${kept} to keep`}</p>
        </div>
        <div className="text-right">
          <p className="text-sm">Total book value</p>
          <strong className="text-2xl text-forest-700">{money(totals.bookValue)}</strong>
        </div>
      </div>
      <StudentBooksTable rows={rows} totals={totals} />
      {kept > 0 && <p className="mt-2 text-xs text-ink-600">N/A · No return required</p>}
      {unpriced.length > 0 && <p className="mt-3 text-sm font-bold text-amber-600">
        Book value excludes copies with missing prices ({unpriced.map(r=>r.copyCode).join(', ')}).
      </p>}
    </article>
  )
}
