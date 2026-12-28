// app/inventory/page.js
'use client'
import {normalizeIsbn} from '@/lib/rules.mjs'
import {scannable} from '@/lib/isbn.mjs'
import {useRead, useRecords, Controls} from '@/components/Records'
import {submit} from '@/lib/client'
import Link from 'next/link'
import {useState} from 'react'

const CONDITIONS = ['New', 'Good', 'Fair', 'Poor']

const EMPTY_FORM = {isbn: '', condition: 'New', startCode: '', quantity: '1'}

export default function InventoryPage() {
    const list = useRecords('/api/inventory')
    const books = list.items
    const [form, setForm] = useState(EMPTY_FORM)
    const [msg, setMsg] = useState(null)
    const [loading, setLoading] = useState(false)

    const isbn = normalizeIsbn(form.isbn)
    const lookup = useRead(scannable(isbn) ? '/api/inventory?isbn='+isbn : null, isbn.length === 10 ? 650 : 220)
    const match = lookup.data?.book
    const existing = lookup.data?.source === 'inventory'
    const fieldValue = key => form[key] ?? match?.[key] ?? ''
    const lookupMessage = lookup.busy ? 'Looking up ISBN…'
        : match ? existing ? 'Found in inventory. Add copies using a new QR code.' : 'Details from Open Library. Check them before saving.'
        : scannable(isbn) ? (!lookup.data || lookup.data.unavailable ? 'Lookup unavailable. Enter details manually.' : 'ISBN not found. Enter details manually.')
        : 'Scan or type an ISBN. New ISBNs are checked with Open Library.'

    async function handleAdd(e) {
        e.preventDefault()
        if (loading || lookup.busy) return
        setLoading(true)
        setMsg(null)
        const data = await submit('/api/inventory', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                ...form, isbn: match?.isbn ?? form.isbn.trim(), quantity: Number(form.quantity),
                title: fieldValue('title'), author: fieldValue('author'), edition: fieldValue('edition'),
                department: form.department ?? '', bookPrice: form.bookPrice ?? '',
            }),
        })
        setLoading(false)
        if (data.ok) {
            const copies = `${data.added} ${data.added === 1 ? 'copy' : 'copies'}`
            setMsg({type: 'success', text: data.created ? `"${data.book.title}" added with ${copies}.` : `Added ${copies} — ${data.book.available} now available.`})
            setForm(EMPTY_FORM)
            list.refresh()
        } else {
            setMsg({type: 'error', text: data.error})
        }
    }

    return (
        <div className="space-y-8">
            <div>
                <h1 className="text-2xl font-semibold text-ink-950 tracking-tight">Inventory</h1>
            </div>

            <div className="grid xl:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
                {/* Book list + search */}
                <div className="min-w-0 space-y-4">

                    <div className="bg-white border border-ink-100 rounded-2xl overflow-x-auto">
                        <div className="px-3 py-3 border-b border-ink-50 bg-ink-50 flex items-center justify-between">
                            <p className="text-xs font-medium text-ink-600 uppercase tracking-widest">Books</p>

                        </div>
                        <Controls list={list} placeholder="Search title, ISBN, author, department or copy code" disabled={loading} />
                        {!list.data ? null : books.length === 0 ? (
                            <p className="text-sm text-ink-400 text-center py-12">No books found.</p>
                        ) : (
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-ink-50">
                                        {['Title', 'Author', 'Department', 'ISBN', 'Book price', 'Returnable', 'QR code range', 'Available'].map(h => (
                                            <th key={h} className="text-left px-3 py-2 text-xs text-ink-400 font-medium">{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-ink-50">
                                    {books.map(b => (
                                        <tr key={b.id} className="relative hover:bg-forest-50 focus-within:bg-forest-50">
                                            <td className="px-3 py-3 font-medium text-forest-700">
                                                <Link href={`/inventory/${encodeURIComponent(b.id)}`} prefetch={false}
                                                    className="after:absolute after:inset-0 hover:underline">
                                                    {b.title}
                                                </Link>
                                            </td>
                                            <td className="px-3 py-3 text-ink-600">{b.author}</td>
                                            <td className="px-3 py-3">{b.department || '—'}</td>
                                            <td className="px-3 py-3 font-mono text-xs text-ink-400">{b.isbn}</td>
                                            <td className="px-3 py-3 tabular-nums">{b.bookPrice == null ? '—' : `R${b.bookPrice.toFixed(2)}`}</td>
                                            <td className="px-3 py-3">{b.returnable === 0 ? 'No' : 'Yes'}</td>
                                            <td className="px-3 py-3 font-mono text-xs text-ink-600">
                                                {b.codeRanges.length ? b.codeRanges.map(range => (
                                                    <div key={range} className="whitespace-nowrap">{range}</div>
                                                )) : '—'}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span className={`font-medium ${b.available === 0 ? 'text-rose-600' : 'text-forest-600'}`}>
                                                    {b.available}/{b.quantity}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>

                {/* Add book form */}
                <div className="bg-white border border-ink-100 rounded-2xl p-5">
                    <p className="font-medium text-sm text-ink-950 mb-4">Add a book</p>
                    {msg && (
                        <div className={`mb-4 px-4 py-3 rounded-xl text-sm ${msg.type === 'success' ? 'bg-forest-50 text-forest-700' : 'bg-rose-50 text-rose-700'}`}>
                            {msg.text}
                        </div>
                    )}
                    <form onSubmit={handleAdd} className="space-y-3">
                        {[
                            {name: 'isbn', label: 'ISBN (scan or type)', placeholder: '9780134685991'},
                            {name: 'title', label: 'Title', placeholder: 'Effective Java'},
                            {name: 'author', label: 'Author', placeholder: 'Joshua Bloch'},
                            {name: 'edition', label: 'Edition (optional)', placeholder: '3rd'},
                            {name: 'department', label: 'Department', placeholder: 'History or Geography'},
                        ].map(f => (
                            <div key={f.name}>
                                <label htmlFor={f.name} className="block text-xs text-ink-400 mb-1">{f.label}</label>
                                <input disabled={loading}
                                    id={f.name}
                                    type="text"
                                    value={fieldValue(f.name)}
                                    onKeyDown={f.name === 'isbn' ? e => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault()
                                            e.currentTarget.select()
                                        }
                                    } : undefined}
                                    onChange={e => setForm(p => ({...p, [f.name]: e.target.value}))}
                                    placeholder={f.placeholder}
                                    required={f.name === 'isbn' || f.name === 'title'}
                                    className="w-full px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-forest-400 placeholder:text-ink-300"
                                />
                                {f.name === 'isbn' && <p role="status" className="text-xs text-ink-600 mt-1">{lookupMessage}</p>}
                            </div>
                        ))}
                        <label className="block text-xs text-ink-600">
                            Book price (R)
                            <input disabled={loading} type="number" min="0" step="0.01" placeholder="0.00"
                                value={fieldValue('bookPrice')} onChange={e => setForm(p => ({...p, bookPrice: e.target.value}))}
                                className="block w-full mt-1 px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg" />
                            Applies to all copies of this ISBN. Leave blank to keep the current price.
                        </label>
                        <label className="block text-xs text-ink-600">
                            Returnable
                            <select disabled={loading || lookup.busy} value={form.returnable ?? match?.returnable ?? 1}
                                onChange={e => setForm(p => ({...p, returnable: Number(e.target.value)}))}
                                className="block w-full mt-1 px-3 py-2 text-sm border rounded-lg">
                                <option value="1">Yes</option>
                                <option value="0">No</option>
                            </select>
                            Choose No for books students keep. Applies to future issues of this ISBN.
                        </label>
                        <div>
                            <label className="block text-xs text-ink-400 mb-1">Initial condition</label>
                            <select disabled={loading}
                                value={form.condition}
                                onChange={e => setForm(p => ({...p, condition: e.target.value}))}
                                className="w-full px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-forest-400"
                            >
                                {CONDITIONS.map(c => <option key={c}>{c}</option>)}
                            </select>
                            <p className="mt-1 text-xs text-ink-600">Confirm each copy’s actual condition at checkout.</p>
                        </div>
                        <div className="grid grid-cols-[1fr_100px] gap-3">
                            <div>
                                <label className="block text-xs text-ink-400 mb-1">QR code (first copy)</label>
                                <input disabled={loading}
                                    type="text"
                                    value={form.startCode}
                                    onChange={e => setForm(p => ({...p, startCode: e.target.value}))}
                                    placeholder="EJ-01"
                                    required
                                    className="w-full px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-forest-400 font-mono placeholder:text-ink-300 placeholder:font-sans"
                                />
                            </div>
                            <div>
                                <label className="block text-xs text-ink-400 mb-1">Quantity</label>
                                <input disabled={loading}
                                    type="number"
                                    min="1"
                                    value={form.quantity}
                                    onChange={e => setForm(p => ({...p, quantity: e.target.value}))}
                                    required
                                    className="w-full px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-forest-400"
                                />
                            </div>
                        </div>
                        <p className="text-xs text-ink-400 -mt-2">
                            Scan the first copy — the rest are numbered automatically (e.g. EJ-01, EJ-02, EJ-03…).
                        </p>
                        <button
                            type="submit"
                            disabled={loading || lookup.busy}
                            className="w-full py-2.5 bg-forest-600 text-white text-sm font-medium rounded-xl hover:bg-forest-700 disabled:opacity-50 transition-colors mt-2"
                        >
                            {loading ? 'Adding…' : 'Add to inventory'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    )
}
