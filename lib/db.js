import { connect } from './turso.mjs'
import { online } from './online.mjs'

let client
export function getClient() {
  if (process.env.NODE_ENV !== 'production' && !process.env.TURSO_DATABASE_URL && !process.env.TURSO_AUTH_TOKEN) return null
  return client ??= connect()
}

export async function getDatabase() {
  const connection = getClient()
  return connection ? online(connection) : import('./local.js')
}
