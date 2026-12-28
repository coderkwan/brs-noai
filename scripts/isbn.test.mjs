import test from 'node:test'
import assert from 'node:assert/strict'
import { lookupIsbn } from '../lib/isbn.mjs'

const empty = {bookByIsbn:()=>null}
test('inventory lookup accepts separators and preserves catalogue ISBN',async()=>{
  const book = {isbn:'978-0-13-468599-1',title:'Effective Java',bookPrice:125}
  const db = {bookByIsbn:key=>key==='9780134685991'?book:null}
  const result = await lookupIsbn(db,'978 0134685991',()=>assert.fail())
  assert.equal(result.book,book)
  assert.ok((await lookupIsbn(empty,'123')).error)
})
test('public ISBN lookup uses edition and fills missing author from search',async()=>{
  const result=await lookupIsbn(empty,'9780134685991',async url=>Response.json(url.includes('/api/books')?
    {'ISBN:9780134685991':{details:{title:'Effective Java',edition_name:'3rd Edition'}}}:
    {docs:[{author_name:['Joshua Bloch']}]}))
  assert.deepEqual(result.book,{isbn:'9780134685991',title:'Effective Java',edition:'3rd Edition',author:'Joshua Bloch'})
})
test('manual entry remains available for missing and failed lookups',async()=>{
  assert.equal((await lookupIsbn(empty,'0134685997',async()=>Response.json({}))).book,null)
  assert.equal((await lookupIsbn(empty,'0134685997',async()=>{throw Error()})).unavailable,true)
})
