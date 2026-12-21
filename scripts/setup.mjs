import { connect, setup } from '../lib/turso.mjs'
const client = connect()
try {
  await setup(client)
  const { rows } = await client.execute('SELECT (SELECT count(*) FROM students) AS students, (SELECT count(*) FROM copies) AS copies, (SELECT count(*) FROM rentals) AS rentals')
  console.log('Turso ready', rows[0])
} finally {
  client.close()
}
