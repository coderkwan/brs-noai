'use client'
import { submit as sendChange } from '@/lib/client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function BookActions({ id, quantity, ...book }) {
  const router = useRouter()
  const dialog = useRef(null)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function open(remove) {
    setDeleting(remove)
    setError('')
    dialog.current.showModal()
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = deleting
        ? await sendChange(`/api/inventory?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
        : await sendChange('/api/inventory', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, ...Object.fromEntries(new FormData(event.currentTarget)) }),
          })
      if (!result.ok) {
        setError(result.error)
        return
      }
      dialog.current.close()
      if (deleting) router.replace('/inventory')
      else router.refresh()
    } catch {
      setError('Could not confirm the change. Refresh the page and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex gap-2 text-sm">
      <button onClick={() => open(false)} className="bg-forest-600 text-white px-4 py-2 hover:bg-forest-700">Edit</button>
      <button onClick={() => open(true)} className="border border-rose-100 text-rose-600 px-4 py-2 hover:bg-rose-50">Delete</button>
      <dialog ref={dialog} aria-labelledby="action-title" onCancel={e => busy && e.preventDefault()}
        onClose={e => e.currentTarget.querySelector('form').reset()}
        className="m-auto w-full max-w-md max-h-[90vh] overflow-y-auto p-6 text-ink-950 backdrop:bg-black/40">
        <form key={JSON.stringify(book)} onSubmit={submit} className="space-y-4">
          <h2 id="action-title" className="text-lg font-semibold">{deleting ? 'Delete book?' : 'Edit book'}</h2>
          {deleting ? (
            <p>This permanently removes “{book.title}” and its {quantity} {quantity === 1 ? 'copy' : 'copies'}, including all QR codes.</p>
          ) : (
            Object.entries({ title: 'Title', author: 'Author', isbn: 'ISBN', edition: 'Edition (optional)', department: 'Department', bookPrice: 'Book price (R)' }).map(([key, label]) => (
              <label key={key} className="block">
                {label}
                <input disabled={busy} name={key}
                  {...(key === 'bookPrice' ? { type: 'number', min: 0, step: '0.01' } : {})}
                  defaultValue={book[key] ?? ''} required={key === 'title' || key === 'isbn'}
                  className="block w-full mt-1 border border-ink-100 p-2 focus:outline-forest-600" />
              </label>
            ))
          )}
          {!deleting && <label className="block">Returnable
            <select name="returnable" defaultValue={book.returnable} disabled={busy}
              className="block w-full mt-1 border border-ink-100 p-2">
              <option value="1">Yes</option>
              <option value="0">No</option>
            </select>
            <span className="text-xs font-normal">Applies to future issues of this ISBN.</span>
          </label>}
          {error && <p role="alert" className="text-rose-600">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
            <button disabled={busy} className={`px-4 py-2 text-white disabled:opacity-50 ${deleting ? 'bg-rose-600' : 'bg-forest-600'}`}>
              {busy ? 'Working…' : deleting ? 'Delete book' : 'Save changes'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
