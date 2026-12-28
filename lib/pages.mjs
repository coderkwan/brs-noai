export function pageOptions(params) {
  const positive = (key, fallback, max) => {
    const n = Number(params.get(key))
    return Number.isSafeInteger(n) && n > 0 ? Math.min(n,max) : fallback
  }
  return {
    page: positive('page',1,10000000), size: positive('size',25,200),
    q: params.get('q')?.trim() || '', all: params.get('all') === '1',
    overdue: params.get('overdue') === '1', summary: params.get('summary') === '1'
  }
}

export function slicePage(items,{page,size}) {
  const start = (page-1)*size
  return {items:items.slice(start,start+size),total:items.length}
}
