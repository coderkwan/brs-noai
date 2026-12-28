'use client'

import { useEffect, useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { checkoutTimestamp } from '@/lib/rules.mjs'

export function PrintTimestamp({ generated }) {
  const stamp = useRef(null)
  useEffect(() => {
    // The browser can enter print preview before a React state update commits.
    function beforePrint() {
      stamp.current.textContent = checkoutTimestamp()
    }
    window.addEventListener('beforeprint', beforePrint)
    return () => window.removeEventListener('beforeprint', beforePrint)
  }, [])
  return (
    <p className="ml-auto text-right text-xs text-ink-600">
      Statement generated · Eswatini time<br />{generated}
      <span className="hidden print:block">Printed / saved · Eswatini time<br />
        <time ref={stamp}>{generated}</time>
      </span>
    </p>
  )
}

export default function PrintButton() {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const requested = useRef(false)

  useEffect(() => {
    function refresh() {
      startTransition(() => router.refresh())
    }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [router])

  useEffect(() => {
    if (!pending && requested.current) {
      requested.current = false
      window.print()
    }
  }, [pending])

  function print() {
    requested.current = true
    startTransition(() => router.refresh())
  }

  return <button className="bg-forest-600 px-4 py-2" disabled={pending} onClick={print}>
    {pending ? 'Refreshing…' : 'Print / Save PDF'}
  </button>
}
