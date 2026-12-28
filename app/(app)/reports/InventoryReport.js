'use client'
import { useState } from 'react'
import { useRead } from '@/components/Records'

const stock = {
  isbn:'ISBN',title:'Title',author:'Author',department:'Department',edition:'Edition',
  quantity:'Copies',available:'Available',issued:'Issued',returned:'Returned',
  kept:'No return required',out:'Still out',overdue:'Missing / overdue'
}
const values = {
  isbn:'ISBN',title:'Title',bookPrice:'Unit price',stockValue:'Stock value',outValue:'Still out value',
  overdueValue:'Missing value',unpriced:'Unpriced copies'
}
const charges = {
  isbn:'ISBN',title:'Title',rental:'Rental fees',late:'Late fees on returns',
  accrued:'Accrued late fees',damage:'Damage fees',charges:'Total charges'
}
const amounts = new Set(['bookPrice','stockValue','outValue','overdueValue','rental','late','accrued','damage','charges'])
const currency = value => 'R'+value.toFixed(2)
function cell(row,key,exporting=false) {
  if (row[key] == null) return exporting ? '' : '—'
  if (!amounts.has(key)) return row[key]
  return exporting ? row[key].toFixed(2) : currency(row[key])
}

const columns = {...stock,...values,...charges}
const counts = ['quantity','available','issued','returned','kept','out','overdue']

function InventoryTable({report}) {
  const {items,totals} = report
  return (
    <div className="overflow-x-auto print:overflow-visible" tabIndex={0} role="region" aria-label="Inventory by ISBN">
      <table className="w-full text-xs text-left tabular-nums">
        <caption className="text-left text-base font-semibold py-3">All books ({items.length} ISBNs)</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 bg-forest-50 print:static">ISBN</th>
            <th scope="col">Book details</th>
            {counts.map(key=><th scope="col" key={key} className="text-right">{columns[key]}</th>)}
            <th scope="col">Book values</th>
            <th scope="col">Fees</th>
            <th scope="col" className="text-right">Total charges</th>
          </tr>
        </thead>
        <tbody>
          {[...items,totals].map(row=>{
            const total = row === totals
            return (
              <tr key={total?'total':row.id} className={total?'border-t-2 border-forest-600 font-bold':'border-b border-ink-100'}>
                <th scope="row" className="sticky left-0 bg-white font-mono whitespace-nowrap print:static">{total?'Total':row.isbn}</th>
                <td className="min-w-40 print:min-w-0">
                  {!total && <>
                    <strong className="text-ink-950">{row.title}</strong>
                    <div>{row.author}</div>
                    <div>{[row.department,row.edition].filter(Boolean).join(' · ')}</div>
                  </>}
                </td>
                {counts.map(key=><td key={key} className="text-right">{row[key]}</td>)}
                <td>
                  {!total && <div>Unit {cell(row,'bookPrice')}</div>}
                  <div>Stock {cell(row,'stockValue')}</div>
                  <div>Still out {cell(row,'outValue')}</div>
                  <div>Missing {cell(row,'overdueValue')}</div>
                  {row.unpriced>0 && <div>{row.unpriced} unpriced</div>}
                </td>
                <td>
                  <div>Rental {cell(row,'rental')}</div>
                  <div>Late on returns {cell(row,'late')}</div>
                  <div>Accrued late {cell(row,'accrued')}</div>
                  <div>Damage {cell(row,'damage')}</div>
                </td>
                <td className="text-right font-bold">{cell(row,'charges')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function InventoryReport({downloadCSV}) {
  const [revision,refresh] = useState(0)
  const {data:report,busy} = useRead('/api/report?inventory=1&revision='+revision)
  const totals = report?.totals

  function exportRows() {
    const keys = Object.keys(columns)
    const labels = keys.map(k=>columns[k]+(amounts.has(k)?' (R)':''))
    const rows = [...report.items,{...totals,isbn:'Total'}].map(row=>keys.map(k=>cell(row,k,true)))
    downloadCSV(`inventory-${report.generated.slice(0,10)}.csv`,labels,rows)
  }

  return (
    <article className="inventory-report bg-white border border-ink-100 p-5">
      <header className="flex flex-wrap justify-between gap-4 items-center">
        <div>
          <p className="hidden print:block">Manzini Central High School</p>
          <h2 className="text-xl">Inventory report</h2>
          {report && <p className="text-xs text-ink-600 mt-1">As of {report.generated} · Eswatini time</p>}
        </div>
        <div className="flex gap-2 items-center text-sm print:hidden">
          <button disabled={busy} onClick={()=>refresh(n=>n+1)} className="px-3 py-2 text-forest-700">Refresh</button>
          <button disabled={!report} onClick={exportRows} className="px-4 py-2 bg-forest-600 disabled:opacity-50">CSV</button>
          <button disabled={!report} onClick={()=>window.print()} className="px-4 py-2 border border-ink-100 disabled:opacity-50">Print / PDF</button>
        </div>
      </header>
      {!report ? <p role="status" className="mt-4 text-sm">{busy ? 'Loading inventory…' : 'Inventory unavailable. Refresh to retry.'}</p> : <>
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 my-5 tabular-nums">
          {['quantity','available','out','overdue','issued','returned','kept','stockValue','overdueValue','rental','late','accrued','damage'].map(key=>
            <div key={key}>
              <dt className="text-xs text-ink-600">{stock[key] || values[key] || charges[key]}</dt>
              <dd className="text-lg font-semibold">{cell(totals,key)}</dd>
            </div>)}
        </dl>
        <p className="flex flex-wrap justify-between gap-2 bg-forest-50 p-3 font-semibold text-forest-700">
          Total charges before payments <span>{currency(totals.charges)}</span>
        </p>
        <div className="text-xs text-ink-600 space-y-1 my-3">
          <p>Issued and returned count all checkout and return transactions. Missing counts books still out past their due date. These are included in still out.</p>
          <p>Charges include rental fees and penalties. Payments are not tracked. Book values use current inventory prices and are excluded from charges.</p>
          {totals.unpriced>0 && <p className="font-bold text-amber-600">Copies excluded from book values because no price is set: {totals.unpriced}.</p>}
        </div>
        {report.items.length ? <InventoryTable report={report} /> : <p>No books in inventory.</p>}
      </>}
    </article>
  )
}
