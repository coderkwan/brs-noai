'use client'

import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

const PAGE_SIZE = 24

export default function Copies({ copies }) {
  const [start, setStart] = useState(0)
  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-ink-950">Copies and QR codes</h2>
        {copies.length > PAGE_SIZE && (
          <nav aria-label="Copies" className="flex gap-3 text-sm text-forest-700">
            <button disabled={!start} className="disabled:opacity-40" onClick={() => setStart(start - PAGE_SIZE)}>Previous</button>
            <span>{start + 1}–{Math.min(start + PAGE_SIZE, copies.length)} of {copies.length}</span>
            <button disabled={start + PAGE_SIZE >= copies.length} className="disabled:opacity-40" onClick={() => setStart(start + PAGE_SIZE)}>Next</button>
          </nav>
        )}
      </div>
      {!copies.length && <p className="text-sm text-ink-600">No copies recorded.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {copies.slice(start, start + PAGE_SIZE).map(({ code, condition, status }) => (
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
