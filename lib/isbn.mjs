import { normalizeIsbn } from './rules.mjs'

export function scannable(value) {
  return /^(?:[0-9]{9}[0-9X]|[0-9]{13})$/.test(normalizeIsbn(value))
}

export async function lookupIsbn(db, value, request = fetch) {
  const isbn = normalizeIsbn(value)
  if (!scannable(isbn)) return {error:'Enter an ISBN-10 or ISBN-13.'}
  const local = await db.bookByIsbn(isbn)
  if (local) return {book:local,source:'inventory'}
  const options = {signal:AbortSignal.timeout(6500),next:{revalidate:86400}}
  async function read(path) {
    const response = await request('https://openlibrary.org/'+path,options)
    if (!response.ok) throw Error('Book service unavailable')
    return response.json()
  }
  const clean = value => typeof value === 'string' ? value.trim() : ''
  const key = 'ISBN:'+isbn
  let details, unavailable = false
  try {
    const data = await read('api/books?bibkeys='+key+'&format=json&jscmd=details')
    details = data[key]?.details
  } catch { unavailable = true }
  let title = clean(details?.title)
  let author = Array.isArray(details?.authors) ? details.authors.map(a=>clean(a?.name)).filter(Boolean).join(', ') : ''
  if (!title || !author) {
    try {
      const data = await read('search.json?isbn='+isbn+'&fields=title,author_name&limit=1')
      const work = data.docs?.[0]
      title ||= clean(work?.title)
      if (!author && Array.isArray(work?.author_name)) author = work.author_name.map(clean).filter(Boolean).join(', ')
    } catch { unavailable = true }
  }
  if (!title) return {book:null,unavailable}
  return {source:'Open Library',book:{isbn,title,author,edition:clean(details?.edition_name)}}
}
