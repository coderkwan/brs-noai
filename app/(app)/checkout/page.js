// app/checkout/page.js
'use client'
import { conditions as conditionOptions } from '@/lib/settings.mjs'
import StudentStatement from '@/components/StudentStatement'
import { useRead, useRecords, Controls, ScanPreview } from '@/components/Records'
import { submit } from '@/lib/client'
import { useRef, useState } from 'react'

export default function CheckoutPage() {
  const [studentId, setStudentId] = useState('')
  const [query, setQuery] = useState('')
  const [code, setCode] = useState('')
  const [queue, setQueue] = useState([])
  const scanner = useRef(null)
  const [condition, setCondition] = useState('')
  const items = code.trim() ? [...queue,{code:code.trim(),condition}] : queue
  const codes = items.map(item=>item.code)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const q = query.trim()
  const [classFilter, setClassFilter] = useState('')
  const {data: grades, busy: loadingClasses} = useRead('/api/students?grades=1')
  const browsing = !studentId && Boolean(q || classFilter)
  const studentPath = classFilter ? '/api/students?' + classFilter : '/api/students'
  const search = useRecords(browsing ? studentPath : null,8)
  const matches = search.items
  const [revision, setRevision] = useState(0)
  const {data: history, busy} = useRead(studentId ?
    `/api/students?id=${encodeURIComponent(studentId)}&statement=1&revision=${revision}` : null)

  function addCopy() {
    const next = code.trim()
    if (!studentId || !next || loading) return
    if (queue.some(item=>item.code===next)) {
      setResult({ok:false,error:`Copy ${next} is already in the list.`})
    } else {
      setQueue([...queue,{code:next,condition}])
      setResult(null)
    }
    setCode('')
    setCondition('')
    scanner.current.focus()
  }

  async function handleCheckout(e) {
    e.preventDefault()
    if (loading || !studentId || !codes.length) return
    setLoading(true)
    setResult(null)
    const data = await submit('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, codes, conditions:items.map(item=>item.condition) }),
    })
    setLoading(false)
    setResult(data)
    if (data.ok) {
      setQueue([])
      setCondition('')
      setCode('')
      setRevision(n => n + 1)
    }
  }

  // Pick a student from the search results
  function selectStudent(student) {
    setRevision(n => n + 1)
    setStudentId(student.id)
    setQuery(student.name)
    setResult(null)
  }

  // Teacher edited the search box, so any previous selection is no longer valid
  function handleQueryChange(value) {
    setQueue([])
    setCondition('')
    setCode('')
    setResult(null)
    search.search(value)
    setQuery(value)
    setStudentId('')
  }

  return (
    <div className="space-y-8 print:space-y-0">
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold text-ink-950 tracking-tight">Checkout</h1>
        <p className="text-ink-400 text-sm mt-1">Select a student to see the due date and rental fee for a new checkout.</p>
      </div>

      <div className="grid print:!block xl:grid-cols-[350px_minmax(0,1fr)] gap-8 items-start">
        {/* Checkout form */}
        <div className="bg-white border border-ink-100 rounded-2xl p-5 space-y-4 print:hidden">
          <p className="font-medium text-sm text-ink-950">New checkout</p>

          {result && (
            <div className={`px-4 py-3 rounded-xl text-sm ${result.ok ? 'bg-forest-50 text-forest-700' : 'bg-rose-50 text-rose-700'}`}>
              {result.ok
                ? `✓ Checked out ${result.rentals.length === 1 ? result.book.title : result.rentals.length + ' books'} to ${result.student.name}. Issued ${result.rental.checkoutDate}. ${result.dueDate ? 'Returnable books due '+result.dueDate+'.' : 'No return required.'}`
                : result.error}
            </div>
          )}

          <form onSubmit={handleCheckout} className="space-y-3">
            <div>
              <label htmlFor="checkout-class" className="block text-xs text-ink-400 mb-1">Class</label>
              <select id="checkout-class" value={classFilter} disabled={loading || loadingClasses}
                onChange={e => {
                  setClassFilter(e.target.value)
                  handleQueryChange('')
                }}
                className="w-full px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg">
                <option value="">All classes</option>
                {grades?.flatMap(group => group.classes.map(([label,count]) => (
                  <option key={label} value={'section='+encodeURIComponent(label)}>
                    {label || 'Unassigned'} ({count})
                  </option>
                )))}
              </select>
              {!loadingClasses && !grades && <p role="status" className="text-xs mt-1">Classes unavailable. Search all students below.</p>}
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="checkout-student" className="text-xs text-ink-400">Student</label>
                {studentId && <button type="button" disabled={loading} className="text-xs text-forest-700 underline"
                  onClick={()=>handleQueryChange('')}>Change student</button>}
              </div>
              <input
                disabled={loading}
                id="checkout-student"
                type="search"
                value={query}
                onChange={e => handleQueryChange(e.target.value)}
                placeholder="Search name, PIN or student ID…"
                className="w-full px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-forest-400 placeholder:text-ink-300"
              />

              {search.total > search.size && <Controls list={search} disabled={loading} />}
              {matches.length > 0 && (
                <ul className="mt-1 border border-ink-100 rounded-lg divide-y divide-ink-50 overflow-hidden">
                  {matches.map(s => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => selectStudent(s)}
                        className="w-full text-left px-3 py-2 text-sm text-ink-950 hover:bg-ink-50"
                      >
                        {s.name} <span className="text-ink-400">({s.id}{s.grade && ` · Grade ${s.grade}`}{s.studentNumber && ` · Student ID ${s.studentNumber}`})</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {search.busy && <p role="status">Searching…</p>}
              {browsing && !search.busy && !search.data && <p role="alert" className="text-xs mt-1">
                Could not load students. <button type="button" className="underline" onClick={search.refresh}>Retry</button>
              </p>}
              {browsing && search.data && matches.length === 0 && (
                <p className="mt-1 text-xs text-ink-400">No students found.</p>
              )}
            </div>
            <div>
              <label className="block text-xs text-ink-400 mb-1">Barcode or QR code</label>
              <input
                disabled={loading}
                type="text"
                ref={scanner}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCopy()
                  }
                }}
                value={code}
                onChange={e => {setCode(e.target.value);setCondition('')}}
                placeholder="Scan or enter a copy code"
                className="w-full px-3 py-2 text-sm bg-ink-50 border border-ink-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-forest-400 font-mono placeholder:text-ink-300 placeholder:font-sans"
              />
              <p className="text-xs text-ink-600 mt-2">Press Enter or Add book after each scan. One copy per ISBN.</p>
              {code.trim() && <>
                <ScanPreview code={code} />
                <ConditionSelect code={code.trim()} value={condition} disabled={loading} onChange={setCondition} />
              </>}
              <button type="button" onClick={addCopy} disabled={!studentId || !code.trim() || loading}
                className="mt-2 w-full border border-forest-600 text-forest-700 rounded py-2 text-sm disabled:opacity-50">+ Add book</button>
            </div>
            {queue.length > 0 && <ul className="divide-y divide-ink-100">
              {queue.map(item => <li key={item.code} className="py-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <strong className="break-all">{item.code}</strong>
                  <button type="button" disabled={loading} className="text-rose-600 text-xs"
                    onClick={()=>{setQueue(queue.filter(c=>c!==item));setResult(null)}}>Remove</button>
                </div>
                <ScanPreview code={item.code} />
                <ConditionSelect code={item.code} value={item.condition} disabled={loading}
                  onChange={value=>setQueue(queue.map(c=>c===item ? {...c,condition:value} : c))} />
              </li>)}
            </ul>}
            {history && codes.length > 0 && <p className="text-sm">Rental total {money(history.rentalFee * codes.length)} · Returnable books due {history.nextDueDate}</p>}
            <button
              type="submit"
              disabled={loading || !studentId || !codes.length}
              className="w-full py-2.5 bg-forest-600 text-white text-sm font-medium rounded-xl hover:bg-forest-700 disabled:opacity-50 transition-colors"
            >
              {loading ? 'Processing…' : codes.length > 1 ? `Check out ${codes.length} books` : 'Check out book'}
            </button>
          </form>
        </div>

        {/* Student history panel */}
        <div>
          {studentId && !history && <p role="status">{busy ? 'Loading statement…' : 'Statement unavailable.'}</p>}
          {!studentId && (
            <div className="bg-ink-50 border border-ink-100 rounded-2xl p-8 text-center">
              <p className="text-sm text-ink-400">Select a student to see their rental history.</p>
            </div>
          )}
          {history && <>
            <div className="flex flex-wrap justify-between gap-3 mb-4 text-sm print:hidden">
              <p>New checkout · {money(history.rentalFee)} · Returnable books due {history.nextDueDate}
                {history.expired && <a className="text-rose-600 underline" href="/settings"> · Update expired deadline</a>}
              </p>
              <a href={`/students/${encodeURIComponent(studentId)}`} className="font-medium text-forest-700 underline">View / print statement</a>
            </div>
            <StudentStatement statement={history.statement} />
          </>}
        </div>
      </div>
    </div>
  )
}

const money = value => value == null ? '—' : `R${value.toFixed(2)}`

function ConditionSelect({code,value,disabled,onChange}) {
  return (
    <label className="block mt-2 text-xs">
      Condition at checkout
      <select required aria-label={`Condition at checkout for ${code}`} disabled={disabled} value={value}
        onChange={event=>onChange(event.target.value)}
        className="mt-1 w-full rounded border px-3 py-2 text-sm font-normal text-ink-950">
        <option value="">Select actual condition</option>
        {conditionOptions.map(option=><option key={option}>{option}</option>)}
      </select>
    </label>
  )
}
