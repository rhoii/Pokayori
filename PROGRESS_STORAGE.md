# Persistent progress

Pokayori keeps its existing browser bookmarks and shelf data as an offline cache. When PostgreSQL is configured, it synchronizes watch positions, episode and chapter bookmarks, reader pages, My Shelf and favorites to a durable database. Existing local data is uploaded on the first successful sync. Synchronization runs periodically, after progress events and when leaving where the browser permits it.

## Vercel setup

1. Provision a durable PostgreSQL database, such as Neon.
2. Set `POKAYORI_DATABASE_URL` in the Vercel project’s server-side environment variables. Use the provider’s pooled TLS connection URL, including `sslmode=require` when required by the provider.
3. Deploy again. The database role needs permission to create and update the `pokayori_progress` table. Back up the database using the provider’s backup facilities.

Without this variable, the app continues using local browser storage. No server filesystem or SQLite file is used for user progress.

## Identity and recovery

The app has no account authentication. A random, HTTP-only browser cookie identifies the stored record. Keep the cookie to reconnect to that record. Clearing site data removes the cookie and local cache; this installation has no account recovery or cross-device sign-in. Copying a cookie grants access to its record, so keep it private. Cross-device account sync requires an authentication system.

Writes use a database version check. Concurrent changes to separate keys are merged. Conflicting local values are backed up in browser storage under `pokayori_progress_backup_…` before the server value is applied. Existing bookmarks are never cleared as part of migration. Large exit saves remain locally queued for the next successful sync.
