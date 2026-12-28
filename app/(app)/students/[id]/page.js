import { notFound } from 'next/navigation'
import { requireSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'
import { loadStatement } from '@/lib/statement.mjs'
import StudentStatement from '@/components/StudentStatement'
import PrintButton from '@/components/PrintButton'

export default async function StatementPage({ params }) {
  await requireSession()
  const { id } = await params
  const statement = await loadStatement(await getDatabase(), id)
  if (!statement) notFound()
  return (
    <div>
      <nav className="flex items-center justify-between mb-5 text-sm print:hidden">
        <a href="/students" className="text-forest-700 hover:underline">← Students</a>
        <PrintButton />
      </nav>
      <StudentStatement statement={statement} />
    </div>
  )
}
