'use client'
import { useState, useEffect } from 'react'
import { readRecords } from '@/lib/client'

export function useRead(url, delay = 0) {
  const [state,setState] = useState({})
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const data = await readRecords(url,controller.signal)
      if (!controller.signal.aborted) setState({url,data})
    },delay)
    return () => { clearTimeout(timer); controller.abort() }
  },[url,delay])
  const busy = Boolean(url && url !== state.url)
  return {busy, data:url && !busy ? state.data : null}
}

export function useRecords(path, size=25, delay=0) {
  const [page,go] = useState(1)
  const [query,setQuery] = useState('')
  const [revision,reload] = useState(0)
  const params = new URLSearchParams({page,size,q:query.trim(),revision})
  const {busy,data} = useRead(path && path+(path.includes('?')?'&':'?')+params,delay || (query ? 220 : 0))
  const total = data?.total ?? 0
  useEffect(()=>{
    if (data && page>1 && !data.items.length) go(Math.max(1,Math.ceil(total/size)))
  },[page,data,total,size])
  return {page,go,query,search:value=>{go(1);setQuery(value)},refresh:()=>reload(n=>n+1),
    size,busy,data,items:data?.items ?? [],total}
}

export function Controls({list,placeholder,disabled=false}) {
  const {page,go,query,search,size,busy,total,data} = list
  return (
    <div className="flex flex-wrap gap-3 items-center px-4 py-3 border-b border-ink-100 text-sm">
      {placeholder && <input type="search" aria-label={placeholder} placeholder={placeholder}
        className="min-w-0 flex-1 bg-ink-50 rounded-lg border border-ink-100 px-3 py-2"
        value={query} disabled={disabled} onChange={e=>search(e.target.value)} />}
      <span role="status" className="text-xs text-ink-600">
        {busy ? 'Loading…' : !data ? 'Records unavailable' : total ? `${(page-1)*size+1}–${Math.min(page*size,total)} of ${total}` : '0 results'}
      </span>
      {(page>1 || total>size) && <nav aria-label="Pages" className="flex gap-3 text-forest-700">
        <button type="button" className="disabled:opacity-40" disabled={disabled||busy||page<=1} onClick={()=>go(page-1)}>Previous</button>
        <button type="button" className="disabled:opacity-40" disabled={disabled||busy||page*size>=total} onClick={()=>go(page+1)}>Next</button>
      </nav>}
    </div>
  )
}

export function ScanPreview({code}) {
  const {data,busy} = useRead(code.trim() && '/api/inventory?code='+encodeURIComponent(code.trim()),220)
  if (!code.trim()) return null
  const copy = data?.copy
  return <p role="status" className="text-sm mt-2 text-ink-600">
    {busy ? 'Looking up copy…' : !data ? 'Lookup unavailable' : !copy ? 'Unknown copy code' :
      `${copy.title} · ${copy.condition} · ${copy.status==='available' ? 'Available' : 'Issued to '+copy.name}${copy.returnable===0 ? ' · No return required' : ''}`}
  </p>
}
