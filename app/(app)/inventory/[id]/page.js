import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireSession } from '@/lib/guard'
import { getDatabase } from '@/lib/db'
import BookActions from './BookActions'
import Copies from './Copies'

export default async function BookPage({ params, searchParams }) {
  await requireSession()
  const { id } = await params
  const db = await getDatabase()
  const requested = Number((await searchParams).page)
  const page = Number.isSafeInteger(requested) && requested>0 && requested<=10000000 ? requested : 1
  const book = await db.bookDetails(id,page)
  if (!book || (page>1 && !book.copies.length)) notFound()

  const settings = await db.getSettings()
  const available = book.available
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/inventory" className="text-sm text-forest-700 hover:underline">← Back to inventory</Link>
        <BookActions id={id} title={book.title} isbn={book.isbn} author={book.author}
          department={book.department} returnable={book.returnable ?? 1} bookPrice={book.bookPrice} edition={book.edition} quantity={book.quantity} />
      </div>
      <header>
        <h1 className="text-2xl font-semibold text-ink-950 tracking-tight">{book.title}</h1>
        <p className="mt-1 text-ink-600">{book.author || 'Unknown author'}</p>
      </header>
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-5 bg-white border border-ink-100 rounded-2xl p-5 text-sm">
        {[
          ['ISBN', book.isbn],
          ['Department', book.department || '—'],
          ['Edition', book.edition || '—'],
          ['Returnable', book.returnable === 0 ? 'No' : 'Yes'],
          ['Book price', book.bookPrice == null ? '—' : `R${book.bookPrice.toFixed(2)}`],
          ['Rental price', `R${settings.rental.toFixed(2)}`],
          ['Available', `${available} of ${book.quantity}`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-ink-600">{label}</dt>
            <dd className="mt-1 font-medium text-ink-950 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <Copies page={page} total={book.quantity} copies={book.copies.map(({ code, condition, status }) => ({ code, condition, status }))} />
    </div>
  )
}
