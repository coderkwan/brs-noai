import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { createClient } from '@libsql/client'
import { connect, setup } from '../lib/turso.mjs'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const tables = ['students','books','copies','rentals','settings']

export async function snapshot(client) {
  const hasSettings = (await client.execute("SELECT name FROM sqlite_master WHERE name='settings'")).rows.length
  const results = await client.batch((hasSettings ? tables : tables.slice(0,-1)).map(table => 'SELECT * FROM '+table+' ORDER BY 1'), 'read')
  return results.map(({columns,rows}) => ({columns, values:rows.map(row => columns.map(key => row[key]))}))
}

export function encrypt(data,key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm',key,iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(data)),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),body])
}

export function decrypt(file,key) {
  const cipher = createDecipheriv('aes-256-gcm',key,file.subarray(0,12))
  cipher.setAuthTag(file.subarray(12,28))
  return JSON.parse(Buffer.concat([cipher.update(file.subarray(28)),cipher.final()]).toString())
}

export async function restore(client,data) {
  if ((await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")).rows.length)
    throw Error('Recovery requires a new empty database')
  await setup(client)
  const schema = await snapshot(client)
  if (data.length === 4) data = [...data, schema[4]]
  // Older snapshots may lack optional fields added by setup.
  data = data.map((record, i) => {
    const optional = { students: ['studentNumber', 'parentPhone', 'grade'], books: ['bookPrice', 'department', 'returnable'], rentals: ['issuedBy', 'terms', 'requiresReturn'] }
    const missing = (optional[tables[i]] || []).filter(key => !record.columns.includes(key))
    if (!missing.length) return record
    return { columns: [...record.columns, ...missing], values: record.values.map(row => [...row, ...missing.map(key => ['returnable','requiresReturn'].includes(key) ? 1 : null)]) }
  })
  const statements = []
  for (const [i,table] of tables.entries()) {
    const {columns,values} = data[i]
    if (JSON.stringify(columns)!==JSON.stringify(schema[i].columns)) throw Error('Schema mismatch')
    const sql = 'INSERT INTO '+table+' VALUES ('+columns.map(()=>'?').join(',')+')'
    for (const args of values) statements.push({sql,args})
  }
  if (statements.length) await client.batch(statements,'write')
  if (JSON.stringify(await snapshot(client))!==JSON.stringify(data) ||
      (await client.execute('PRAGMA foreign_key_check')).rows.length) throw Error('Recovery verification failed')
}

async function main() {
  const [, ,command,filename] = process.argv
  const keyPath = process.env.BRS_KEY_FILE || '.backup-key.local'
  mkdirSync('backups',{recursive:true,mode:0o700})
  if (command==='backup' && !existsSync(keyPath))
    writeFileSync(keyPath,randomBytes(32),{flag:'wx',mode:0o600})
  const key = readFileSync(keyPath)
  let file = filename
  if (command==='backup') {
    const client = connect()
    try {
      file = 'backups/'+new Date().toISOString().replaceAll(':','-')+'.brs'
      writeFileSync(file,encrypt(await snapshot(client),key),{flag:'wx',mode:0o600})
    } finally { client.close() }
  } else if (!['verify','restore'].includes(command) || !file) throw Error('Specify backup, verify FILE or restore FILE')
  const data = decrypt(readFileSync(file),key)
  const remote = command==='restore'
  if (remote && (!process.env.RECOVERY_URL || !process.env.RECOVERY_TOKEN ||
      process.env.RECOVERY_URL.replace(/\/$/,'')===process.env.TURSO_DATABASE_URL?.replace(/\/$/,'')))
    throw Error('Supply separate RECOVERY_URL and RECOVERY_TOKEN')
  const target = remote ? connect(process.env.RECOVERY_URL,process.env.RECOVERY_TOKEN) : createClient({url:'file::memory:'})
  try {
    await restore(target,data)
    console.log(remote?'Restored and verified':'Verified in memory',file,Object.fromEntries(tables.map((t,i)=>[t,data[i]?.values.length ?? 0])))
  } finally { target.close() }
}
if (import.meta.url===pathToFileURL(process.argv[1]).href) main().catch(e=>{
  console.error('Snapshot operation failed. Check the key, connection, schema and empty recovery target.',e.code || '')
  process.exitCode=1
})
