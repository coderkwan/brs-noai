// The app has one staff account. Share its failure window across all servers.
export const limitSchema = 'CREATE TABLE IF NOT EXISTS login_limit (id INTEGER PRIMARY KEY, expires INTEGER NOT NULL, failures INTEGER NOT NULL)'
let local = {expires:0, failures:0}

export async function allowLogin(client, valid) {
  const now = Math.floor(Date.now()/1000)
  if (!client) {
    if (now >= local.expires) local = {expires:now+60,failures:0}
    if (local.failures >= 10) return false
    if (!valid) local.failures++
    return true
  }
  const {rows} = await client.execute({
    sql: `INSERT INTO login_limit VALUES (1, unixepoch()+60, ?)
      ON CONFLICT(id) DO UPDATE SET
        failures=CASE WHEN expires<=unixepoch() THEN excluded.failures ELSE failures+excluded.failures END,
        expires=CASE WHEN expires<=unixepoch() THEN excluded.expires ELSE expires END
      WHERE failures<10 OR expires<=unixepoch() RETURNING id`,
    args:[valid ? 0 : 1]
  })
  return rows.length===1
}
