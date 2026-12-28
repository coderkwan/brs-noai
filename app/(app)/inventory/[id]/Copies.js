'use client'

import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'

const PAGE_SIZE = 24

export default function Copies({ copies, page, total }) {
  const start = (page-1)*PAGE_SIZE
  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-ink-950">Copies and QR codes</h2>
        {(total > PAGE_SIZE || page > 1) && (
          <nav aria-label="Copies" className="flex gap-3 text-sm text-forest-700">
            {page>1 && <Link prefetch={false} href={`?page=${page-1}`}>Previous</Link>}
            <span>{start+1}–{start+copies.length} of {total}</span>
            {start+PAGE_SIZE<total && <Link prefetch={false} href={`?page=${page+1}`}>Next</Link>}
          </nav>
        )}
      </div>
      {!copies.length && <p className="text-sm text-ink-600">No copies recorded.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {copies.map(({ code, condition, status }) => (
          <li key={code} className="flex flex-col items-center bg-white rounded-2xl border border-ink-100 p-4 text-sm">
            <QRCodeSVG value={code} marginSize={4} size={160} title={`QR code for ${code}`} />
            <p className="font-mono font-semibold break-all">{code}</p>
            <p className="mt-2 text-ink-600">Condition: {condition}</p>
            {status === 'available'
              ? <span className="text-forest-700">Available</span>
              : <span className="text-amber-700">Checked out</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}
