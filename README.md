# BRS — Bookshop Rental System
**LITW-298** · Next.js + Claude Agent


## Turso production setup

1. Use Node 24. Create a dedicated empty database in https://app.turso.tech/ and generate a database token with write access.
2. Set TURSO_DATABASE_URL (libsql://…turso.io) and TURSO_AUTH_TOKEN in .env.local and on the hosting server. Keep them server-side. Use a new AUTH_PASSWORD and random AUTH_SECRET for production.
3. Run `npm run db:setup` from the project root. Check the reported counts. Running setup again preserves records. No demo records or local files are imported.
4. Restart Next.js. Test checkout and return with fictitious records on a separate test database before launch. Verify the production connection and configure cloud backups before entering student records.

Production requires Turso. Development uses data.json only if both Turso settings are absent.
Online student records with rental history cannot be deleted. Each inventory batch supports up to 5,000 copies.
The backup and restore commands below cover local JSON only. They cannot recover Turso data.

## Local records and recovery

Use Node 24 and run commands from the project directory. Keep one server running at most.
The app keeps records in memory and saves them to data.json. A missing file starts a demo dataset.
If school records disappear, stop the app immediately and check the working directory before entering anything.

1. Pause transactions and run `npm run backup` before opening, during breaks and after closing.
   Check the counts against the register. The command saves a byte-verified snapshot before
   checking table keys and loan consistency. If validation fails, preserve the file and investigate.
2. Copy the snapshot from backups/ to encrypted storage controlled by the school.
   Snapshots contain student identifiers in plain text. Keep them private.
3. Preview recovery with `npm run restore -- backups/FILE.json` using the actual filename.
   Confirm the date and counts. Preview does not change live records.
4. Stop all app servers. Run `npm run restore -- backups/FILE.json --apply`.
   This preserves the current data.json under backups/before-restore-* before replacement.
5. Restart the app, check student and stock totals and verify a known open loan.
   Reconcile transactions since the snapshot with the paper register before resuming service.

Backups are manual and cover records only. Store credentials separately.
Run `npm test` for a recovery rehearsal in an isolated temporary directory.
