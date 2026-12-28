'use client'

import { useRef, useState } from 'react'
import { submit } from '@/lib/client'

export default function StudentImport({disabled,onImported}) {
  const dialog = useRef(null)
  const [busy,setBusy] = useState(false)
  const [csv,setCsv] = useState('')
  const [result,setResult] = useState(null)

  async function checkFile(file) {
    setResult(null)
    setCsv('')
    if (!file) return
    if (file.size > 1048576) return setResult({error:'Choose a CSV file up to 1 MB.'})
    setBusy(true)
    try {
      const text = await file.text()
      const checked = await send(text,false)
      if (checked.ok) setCsv(text)
      setResult(checked)
    } catch {
      setResult({error:'Could not read the file. Choose a UTF-8 CSV file.'})
    } finally {
      setBusy(false)
    }
  }

  function send(text,commit) {
    return submit('/api/students/import', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({csv:text,commit})
    })
  }

  async function save() {
    if (!csv || busy) return
    setBusy(true)
    const saved = await send(csv,true)
    setBusy(false)
    if (!saved.ok) {
      setResult(saved)
      setCsv('')
      return
    }
    dialog.current.close()
    onImported(saved.count)
  }

  return (
    <>
      <button type="button" disabled={disabled} onClick={()=>dialog.current.showModal()}
        className="bg-forest-600 text-sm px-4 py-2">Import CSV</button>
      <dialog ref={dialog} aria-labelledby="import-title" className="m-auto w-full max-w-3xl p-6 rounded-lg backdrop:bg-black/40 text-sm text-ink-950"
        onCancel={e=>busy && e.preventDefault()} onClose={()=>{setResult(null);setCsv('')}}>
        <div className="flex justify-between items-center gap-4">
          <h2 id="import-title" className="text-xl">Import students</h2>
          <a className="text-forest-700 underline" href="/students-template.csv" download>Download CSV template</a>
        </div>
        <p className="mt-4">Include PIN, Name and Student ID. Parent phone and Grade are optional.
          Format PIN (13 digits) and Student ID (8 digits) as text to keep leading zeros.</p>
        <p className="mt-2 text-ink-600">Use a comma-separated UTF-8 file up to 1 MB or 5,000 students. Existing students are never overwritten.</p>
        <label className="block my-5">Choose CSV file
          <input type="file" accept=".csv,text/csv" disabled={busy}
            className="block mt-2 w-full p-2 border text-ink-950 font-normal"
            onChange={e=>{const file=e.target.files[0];e.target.value='';checkFile(file)}} />
        </label>
        <div role="status">
          {busy && <p>{csv ? 'Importing students…' : 'Checking file…'}</p>}
          {result?.error && <p className="text-rose-600">{result.error}</p>}
          {result?.errors && <ul className="max-h-48 overflow-auto list-disc pl-5 mt-2">
            {result.errors.map((error,i)=><li key={i}>{error}</li>)}
          </ul>}
          {result?.preview && <>
            <p className="font-medium">Preview · Showing {result.preview.length} of {result.count} students</p>
            <div className="mt-2 overflow-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead><tr>{['Row','Name','Grade','PIN','Student ID','Parent phone'].map(label=>
                  <th key={label} className="p-2">{label}</th>)}</tr></thead>
                <tbody>{result.preview.map(s=><tr key={s.line} className="border-b border-ink-100">
                  {[s.line,s.name,s.grade,s.id,s.studentNumber,s.parentPhone].map((v,i)=>
                    <td key={i} className="p-2">{v || '—'}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
          </>}
        </div>
        <div className="flex gap-3 justify-end mt-5">
          <button type="button" className="border rounded px-4 py-2" disabled={busy} onClick={()=>dialog.current.close()}>Cancel</button>
          <button type="button" className="bg-forest-600 px-4 py-2 disabled:opacity-50" disabled={!csv || busy} onClick={save}>
            {csv ? `Import ${result.count} ${result.count===1?'student':'students'}` : 'Import students'}
          </button>
        </div>
      </dialog>
    </>
  )
}
