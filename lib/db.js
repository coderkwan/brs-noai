import { connect } from './turso.mjs'
import { online } from './online.mjs'

let database
export async function getDatabase() {
  if (process.env.NODE_ENV !== 'production' && !process.env.TURSO_DATABASE_URL && !process.env.TURSO_AUTH_TOKEN) {
    return import('./local.js')
  }
  return database ??= online(connect())
}
