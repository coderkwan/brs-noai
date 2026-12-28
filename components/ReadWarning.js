'use client'
import { useState, useEffect } from 'react'

export default function ReadWarning() {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const warn = () => setFailed(true)
    window.addEventListener('records-unavailable', warn)
    return () => window.removeEventListener('records-unavailable', warn)
  }, [])
  if (!failed) return null
  return (
    <div role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-rose-800">
      Some records could not load. Check your connection before making changes.{' '}
      <button className="underline" onClick={() => window.location.reload()}>Reload records</button>
    </div>
  )
}
