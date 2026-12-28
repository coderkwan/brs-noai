'use client'

import { useState } from 'react'
import { submit } from '@/lib/client'
import { conditions, settingsError } from '@/lib/settings.mjs'

const input = 'block w-full mt-1 border px-3 py-2 text-sm text-ink-950 font-normal'
const section = 'bg-white border border-ink-100 p-5 space-y-4'

export default function SettingsForm({ initial, date }) {
  const [deadlines, setDeadlines] = useState(initial.deadlines)
  const [apply, setApply] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  function change(index, fields) {
    setDeadlines(deadlines.map((row,i) => i === index ? {...row,...fields} : row))
  }

  async function save(event) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const number = key => Number(data.get(key))
    const damage = {}
    for (const from of conditions) {
      damage[from] = {}
      for (const to of conditions) damage[from][to] = number(from+to)
    }
    const config = { days:number('days'), rental:number('rental'), weekly:number('weekly'), deadlines, damage }
    const update = apply && deadlines.length > 0
    const error = settingsError(config, update)
    if (error) return setMessage(error)
    if (update && !confirm('Replace due dates for all outstanding books in the listed grades? This can change accrued late fees.')) return
    setBusy(true)
    const result = await submit('/api/settings', {
      method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({config,apply:update})
    })
    setBusy(false)
    if (!result.ok) return setMessage(result.error)
    setApply(false)
    setMessage(update ? `Settings saved. Updated ${result.updated} outstanding loans.` : 'Settings saved for new checkouts.')
  }

  return (
    <form className="max-w-4xl text-sm" onSubmit={save} onChange={() => setMessage('')}>
      <fieldset disabled={busy} className="space-y-5 min-w-0">
        <header>
          <h1 className="text-2xl">Settings</h1>
          <p className="mt-1 text-ink-600">Set return deadlines and charges for new checkouts. Existing loans keep their original fees.</p>
        </header>
        <section className={section}>
          <h2 className="text-xl">Due dates by grade</h2>
          <p>Use a grade such as 11 for all its classes. A specific class such as 11A takes priority. Other students use the default loan period.</p>
          {deadlines.map(({grade,date:due},i) => (
            <div key={i} className="flex items-end gap-3 flex-wrap">
              <label className="flex-1">Grade or class
                <input className={input} value={grade} required placeholder="11" onChange={e=>change(i,{grade:e.target.value})} />
              </label>
              <label className="flex-1">Due date
                <input className={input} type="date" required value={due} onChange={e=>change(i,{date:e.target.value})} />
              </label>
              <button type="button" className="text-rose-600 p-2" onClick={()=>{
                setMessage('')
                setDeadlines(deadlines.filter((_,index)=>index!==i))
                if (deadlines.length === 1) setApply(false)
              }}>Remove</button>
              {due && due < date && <p className="w-full text-rose-600">Deadline passed. Update or remove it to resume checkout for this grade.</p>}
            </div>
          ))}
          <button type="button" className="border border-forest-600 rounded px-3 py-2 font-medium text-forest-700"
            onClick={()=>{setMessage('');setDeadlines([...deadlines,{grade:'',date:''}])}}>+ Add grade deadline</button>
          {!!deadlines.length && <label className="flex gap-2 items-start">
            <input type="checkbox" className="mt-1" checked={apply} onChange={e=>setApply(e.target.checked)} />
            Also update outstanding books for the listed grades. This may change accrued late fees.
          </label>}
        </section>
        <section className={section}>
          <h2 className="text-xl">Loan period and fees</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {[['days','Default loan period (days)'],['rental','Rental per book (R)'],['weekly','Late fee per week (R)']].map(([key,label])=>(
              <label key={key}>{label}
                <input name={key} className={input} type="number" required defaultValue={initial[key]}
                  min={key==='days'?1:0} max={key==='days'?3650:undefined} step={key==='days'?1:0.01} />
              </label>
            ))}
          </div>
          <p className="text-ink-600">Each started week overdue counts as a full week.</p>
        </section>
        <section className={section}>
          <h2 className="text-xl">Damage fees (R)</h2>
          <p>Choose the condition at issue on the left and the condition at return across the top.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead><tr><th className="p-2">Issued</th>{conditions.map(c=><th key={c} className="p-2">{c}</th>)}</tr></thead>
              <tbody>{conditions.map(from=><tr key={from}>
                <th scope="row" className="p-2">{from}</th>
                {conditions.map(to=><td key={to} className="px-1">
                  <input type="number" min="0" step="0.01" required className={input+' min-w-20'}
                    aria-label={`Issued ${from}, returned ${to}`} name={from+to} defaultValue={initial.damage[from][to]} />
                </td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </section>
        <div className="flex gap-4 items-center">
          <button className="bg-forest-600 px-5 py-3" type="submit">{busy?'Saving…':'Save settings'}</button>
          <p role="status">{message}</p>
        </div>
      </fieldset>
    </form>
  )
}
