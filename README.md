# BRS — School Book System
**LITW-298** · Next.js + Claude Agent


## Returnable books

Returnable defaults to Yes. Set it to No on a title for copies students keep. The choice is recorded at issue. These copies remain unavailable, appear in issue history, and have no return deadline or charges. In storage, an active issue with requiresReturn=0 reserves its copy and ISBN. Turso uses an empty due date for these rows because its dueDate column is non-nullable.

## Issue settings

Both staff accounts can set grade deadlines, default loan days and weekly late fees under Settings. A deadline for 11 also covers 11A unless 11A has its own date. An expired deadline blocks new issues for that grade until changed or removed. Save with the outstanding books option to reschedule active loans using current student grades. Returned loans and existing fee rates stay unchanged. Earlier loans use the original fee defaults.

## Turso production setup

1. Use Node 24. Create a dedicated empty database in https://app.turso.tech/ and generate a database token with write access.
2. Set TURSO_DATABASE_URL (libsql://…turso.io) and TURSO_AUTH_TOKEN in .env.local and on the hosting server. Keep them server-side. The two usernames have equal access. Set AUTH_PASSWORD for admin and AUTH_PRINCIPAL_PASSWORD for principal. Use distinct passwords of at least 16 characters and a random AUTH_SECRET of at least 32 characters. An unset password disables that account. AUTH_USERNAME is no longer used. Keep all credentials private.
3. Run `npm run db:setup` from the project root. Check the reported counts. Running setup again preserves records. No demo records or local files are imported.
4. Restart Next.js. Test checkout and return with fictitious records on a separate test database before launch. Verify the production connection and configure cloud backups before entering student records.

Production requires Turso. Development uses data.json only if both Turso settings are absent.
Online student records with issue history cannot be deleted. Each inventory batch supports up to 5,000 copies.
Run setup before deploying to existing databases too. It stores settings and per-loan terms. It adds studentNumber, parentPhone and grade to students, issuedBy to rentals and bookPrice and department to books. Books are issued free. Once a returnable book is overdue, the current inventory price is owed automatically in addition to late fees. A subsequent check-in clears that charge and applies only late fees. Older issue and damage fees are ignored. Conditions are tracked for inventory only. Earlier loans retain an unknown issuer. Staff login requires the login_limit table.
Ten failures in a one-minute window block all new logins for the remainder of the window. Existing sessions continue.
Dates use Africa/Mbabane. After a connection error, reload and check the student history and copy status before repeating a transaction.

## Release checks

Run `npm test`, `npm run build` and `npm run test:smoke` with Node 24.
The smoke test builds a temporary copy and runs a loopback HTTP server with isolated credentials and a disposable file-backed libSQL database.
It substitutes the database connection only. Separately test the hosted preview over HTTPS using a dedicated test Turso database.
Check sign-in, student creation, inventory, QR labels, checkout, return, totals and logout. Check that the production deployment points to the intended database.

## Turso backup and recovery

1. Run `npm run db:backup` on a trusted workstation before opening, at breaks and after closing. This reads the business tables and settings together, encrypts a .brs snapshot under backups/ and tests a restore in memory. Confirm the verification message and counts.
2. Store .backup-key.local in the school password manager separately from the encrypted files. Keep an off-device copy of each snapshot. Losing the key makes recovery impossible. Set BRS_KEY_FILE to use a key outside this directory.
3. Run `npm run db:verify -- backups/FILE.brs` to repeat the in-memory restore. Use the actual filename. Backups are manual and cover business records only. This tool reads the entire dataset in one batch. If it exceeds service limits, use provider recovery and investigate immediately.
4. For recovery, pause writes, keep the original database intact and create a new empty Turso database. Supply RECOVERY_URL and RECOVERY_TOKEN in the shell, then run `npm run db:restore -- backups/FILE.brs`. The command refuses an occupied database and compares the restored rows to the snapshot. Clear the recovery variables after use.
5. Test the restored database in isolation. Reconcile later loans and returns before switching the hosting database settings and restarting the app. Keep credentials separate from backups.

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

## Search, scans and performance

Run `npm run db:setup` when upgrading an existing database to install the indexes.
Student, inventory and issue list endpoints return `{items,total}`. Use `page` (starts at 1), `size` (default 25, maximum 200) and `q` (search). Student history adds student details and the outstanding late fee total across all pages. Book details show 24 copies per page.

Use a keyboard-style barcode or QR scanner in the copy field. Copy codes are case-sensitive and must identify an individual copy. ISBN identifies a title. Checkout and returns recheck availability on submission. The preview is informational.

The dashboard shows the oldest ten overdue loans with totals across all records. Reports fetch batches of 200 and assemble the complete file in the browser. For reconciliation, pause edits during export because separate pages can reflect different moments.

The Turso transport allows 10 seconds per network request. The browser allows 30 seconds per API request. A timeout can occur after a write has succeeded. Refresh and check the student history and stock before submitting again.
