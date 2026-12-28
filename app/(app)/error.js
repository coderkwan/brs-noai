'use client'

export default function RecordsError({reset}) {
  return <div role="alert">
    Could not display these records. Check your connection.{' '}
    <button onClick={reset} className="underline">Try again</button>
  </div>
}
