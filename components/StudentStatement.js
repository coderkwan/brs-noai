import Image from 'next/image'
import StudentBooksTable from './StudentBooksTable'
import { PrintTimestamp } from './PrintButton'

const money = value => `R${value.toFixed(2)}`

export default function StudentStatement({ statement }) {
  const { student, generated, rows, totals } = statement
  const kept = rows.filter(row=>row.requiresReturn === 0).length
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
          <p className="text-sm text-ink-600">{rows.length} issued · {totals.active} still out · {rows.length - totals.active - kept} returned{kept > 0 && ` · ${kept} to keep`}</p>
        </div>
        <div className="text-right">
          <p className="text-sm">Amount owed before payments</p>
          <strong className="text-2xl text-forest-700">{money(totals.amount)}</strong>
          <p className="text-xs">Includes {money(totals.late + totals.damage)} in penalties</p>
        </div>
      </div>
      <StudentBooksTable rows={rows} totals={totals} />
      <p className="mt-4 text-xs text-ink-600">
        Charges include one rental fee per issue, late fees through return or the statement date, and recorded damage fees.
        Book prices are for reference only. Payments are not tracked here. Deduct any payments already made.
      </p>
    </article>
  )
}
