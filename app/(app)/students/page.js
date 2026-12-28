// app/students/page.js — Manage students (add, edit, remove)
'use client'
import StudentImport from './StudentImport'
import { pinPattern, studentIdPattern } from '@/lib/studentIds.mjs'
import { useRecords, useRead, Controls } from '@/components/Records'
import { submit } from '@/lib/client'
import { useState } from 'react'

const EMPTY_FORM = { name: '', id: '', studentNumber: '', parentPhone: '', grade: '' }

export default function StudentsPage() {
  const [revision,setRevision] = useState(0)
  const [grade,setGrade] = useState(null)
  const [section,setSection] = useState(null)
  const {data:groups} = useRead('/api/students?grades=1&revision='+revision)
  const group = groups?.find(item=>item.grade === grade)
  const params = new URLSearchParams({revision})
  if (grade !== null) params.set('grade',grade)
  if (section !== null) params.set('section',section)
  const list = useRecords('/api/students?'+params)

  function selectGrade(value) {
    setGrade(value)
    setSection(null)
    list.go(1)
  }

  const students = list.items
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null) // original ID when editing, null when adding
  const [msg, setMsg] = useState(null)
  const [imported, setImported] = useState(0)
  const [loading, setLoading] = useState(false)

  // Switch the form back to "add" mode
  function startAdd() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setMsg(null)
  }

  // Load a student into the form for editing
  function startEdit(student) {
    setEditingId(student.id)
    setForm({ name: student.name, id: student.id,
      studentNumber: student.studentNumber ?? '', parentPhone: student.parentPhone ?? '', grade: student.grade ?? '' })
    setMsg(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setMsg(null)
    const isEdit = editingId !== null
    const data = await submit('/api/students', {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(isEdit ? { originalId: editingId, ...form } : form),
    })
    setLoading(false)
    if (data.ok) {
      setMsg({ type: 'success', text: isEdit ? `${data.student.name} updated.` : `${data.student.name} added.` })
      startAdd()
      setRevision(n=>n+1)
    } else {
      setMsg({ type: 'error', text: data.error })
    }
  }

  async function handleRemove(student) {
    if (loading || !confirm(`Remove ${student.name}?`)) return
    setLoading(true)
    const data = await submit(`/api/students?id=${encodeURIComponent(student.id)}`, { method: 'DELETE' })
    setLoading(false)
    if (data.ok) {
      setMsg({ type: 'success', text: `${student.name} removed.` })
      if (editingId === student.id) startAdd()
      setRevision(n=>n+1)
    } else {
      setMsg({ type: 'error', text: data.error })
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-forest-600 uppercase tracking-widest mb-1">Students</p>
        <h1 className="text-2xl font-semibold text-ink-950 tracking-tight">Students</h1>
        <p className="text-ink-400 text-sm mt-1">Select a student to view or print their book statement.</p>
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
        {/* Student list */}
        <div className="bg-white border border-ink-100 rounded-2xl overflow-x-auto">
          <div className="px-5 py-3 border-b border-ink-50 bg-ink-50 flex items-center justify-between">
            <p className="text-xs font-medium text-ink-600 uppercase tracking-widest">Students</p>

            <StudentImport disabled={loading} onImported={count=>{
              setImported(count)
              selectGrade(null)
              list.search('')
              setRevision(n=>n+1)
            }} />
          </div>
          {imported > 0 && <div role="status" className="px-5 py-3 text-sm bg-forest-50 text-forest-700 flex justify-between">
            Imported {imported} {imported===1?'student':'students'}.
            <button onClick={()=>setImported(0)}>Dismiss</button>
          </div>}
          <nav aria-label="Filter students by grade" className="flex flex-wrap items-center gap-2 border-b border-ink-100 px-4 py-3 text-sm">
            {[{grade:null,count:groups?.reduce((sum,g)=>sum+g.count,0)},...(groups || [])].map(item=>(
              <button key={JSON.stringify(item.grade)} type="button" aria-pressed={grade===item.grade}
                onClick={()=>selectGrade(item.grade)}
                className={`rounded-md px-3 py-2 ${grade===item.grade ? 'bg-forest-700 text-white' : 'bg-ink-50 text-ink-600 hover:bg-forest-50'}`}>
                {item.grade===null ? 'All grades' : item.grade ? 'Grade '+item.grade : 'Unassigned'}
                {item.count != null && <span className="ml-2 text-xs tabular-nums">({item.count})</span>}
              </button>
            ))}
            {group && (group.classes.some(([label])=>label!==grade) || section!==null) && (
              <label className="flex items-center gap-2 text-xs">Class
                <select value={section ?? ''} className="rounded border px-2 py-2 text-sm"
                  onChange={e=>{setSection(e.target.value || null);list.go(1)}}>
                  <option value="">All classes</option>
                  {group.classes.map(([label,count])=><option key={label} value={label}>{label} ({count})</option>)}
                  {section && !group.classes.some(([label])=>label===section) && <option value={section}>{section} (0)</option>}
                </select>
              </label>
            )}
            {groups && grade!==null && !group && <span>{grade || 'Unassigned'} (0)</span>}
          </nav>
          <Controls list={list} placeholder="Search name, PIN or student ID" disabled={loading} />
          {!list.data ? null : students.length === 0 ? (
            <p className="text-sm text-ink-400 text-center py-12">No matching students.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-50">
                  {['Name', 'Grade', 'PIN', 'Student ID', 'Parent phone', ''].map((h, i) => (
                    <th key={i} className="text-left px-5 py-2 text-xs text-ink-400 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-50">
                {students.map(s => (
                  <tr key={s.id} className={`relative hover:bg-forest-50 ${editingId === s.id ? "bg-forest-50" : ""}`}>
                    <td className="px-5 py-3 font-medium text-forest-700">
                      <a href={`/students/${encodeURIComponent(s.id)}`} className="after:absolute after:inset-0 hover:underline">{s.name}</a>
                    </td>
                    <td className="px-5 py-3">{s.grade || '—'}</td>
                    <td className="px-5 py-3 font-mono text-xs text-ink-400">{s.id}</td>
                    <td className="px-5 py-3">{s.studentNumber || '—'}</td>
                    <td className="px-5 py-3 whitespace-nowrap">{s.parentPhone || '—'}</td>
                    <td className="relative px-5 py-3 text-right whitespace-nowrap">
                      <button
                        disabled={loading} onClick={() => startEdit(s)}
                        className="text-xs font-medium text-forest-600 hover:text-forest-700"
                      >
                        Edit
                      </button>
                      <button
                        disabled={loading} onClick={() => handleRemove(s)}
                        className="ml-3 text-xs font-medium text-rose-600 hover:text-rose-700"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Add / edit form */}
        <div className="bg-white border border-ink-100 rounded-2xl p-5">
          <p className="font-medium text-sm text-ink-950 mb-4">{editingId ? 'Edit student' : 'Add a student'}</p>
          {msg && (
            <div className={`mb-4 px-4 py-3 rounded-xl text-sm ${msg.type === 'success' ? 'bg-forest-50 text-forest-700' : 'bg-rose-50 text-rose-700'}`}>
              {msg.text}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-3">
            {[
              { key: 'name', label: 'Full name', placeholder: 'Alice Dube', required: true },
              { key: 'id', label: 'PIN (13 digits)', pattern: pinPattern, placeholder: '1234567890123', required: true },
              { key: 'studentNumber', label: 'Student ID (8 digits)', placeholder: '00420001', required: true, pattern: studentIdPattern },
              { key: 'grade', label: 'Grade', placeholder: '11 or 11A' },
              { key: 'parentPhone', label: 'Parent phone', placeholder: '+268 7600 0000' },
            ].map(({key, label, placeholder, required, pattern}) => (
              <label key={key} className="block text-xs">
                {label}
                <input disabled={loading} name={key}
                  type={key === 'parentPhone' ? 'tel' : 'text'}
                  inputMode={pattern ? 'numeric' : undefined} pattern={pattern} title={pattern ? label : undefined}
                  value={form[key]}
                  onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                  placeholder={placeholder} required={required}
                  className="mt-1 w-full px-3 py-2 text-sm font-normal text-ink-950 bg-ink-50 border border-ink-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-forest-400 placeholder:text-ink-300"
                />
              </label>
            ))}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-forest-600 text-white text-sm font-medium rounded-xl hover:bg-forest-700 disabled:opacity-50 transition-colors"
            >
              {loading ? 'Saving…' : editingId ? 'Save changes' : 'Add student'}
            </button>
            {editingId && (
              <button
                type="button"
                disabled={loading} onClick={startAdd}
                className="w-full py-2 border border-ink-100 text-sm rounded-xl hover:bg-ink-50 transition-colors"
              >
                Cancel
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
