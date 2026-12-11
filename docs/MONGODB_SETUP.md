# MongoDB Setup — Shree Creation

## Environment variables

Backend-only, read exclusively by Cloud Functions code (`functions/src/db/connection.ts`) — **never** prefixed `VITE_`, so they are never bundled into the client-side JS shipped to a browser.

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | Full connection string. Never committed, never logged — `connection.ts` redacts it to `protocol://host/path` in any error message. |
| `MONGODB_DB_NAME` | Database name to use on that connection. |

Set these for local development in `functions/.env.local` (git-ignored, matching the existing pattern for `functions/.secret.local`) or in your shell before running an emulator command.

## Local development — no Docker, no Atlas required

```
npm run db:local
```

Starts a real local `mongod` process via `mongodb-memory-server` (downloads the binary once, then caches it) on a fixed port, and prints the `MONGODB_URI`/`MONGODB_DB_NAME` to copy into `functions/.env.local`.

**Known limitation, confirmed in this project's own CI/dev sandbox**: `mongodb-memory-server`'s binary download succeeds, but spawning the extracted `mongod.exe` can be blocked by some sandboxed/locked-down Windows environments (confirmed here: `Permission denied` / `spawn UNKNOWN`, independent of this project's code — the same class of restriction that blocks `docker` in that environment). If `npm run db:local` fails to start on your machine, check endpoint-security/AppLocker policy around executing freshly-downloaded, unsigned binaries, or use a system-installed MongoDB / Docker Desktop instead.

## Testing

`npm run test:mongo` runs `tests/mongo/*.test.ts`. Most of these tests mock the MongoDB driver (via `functions/src/db/mongoClientFactory.ts`, not the third-party package directly — see that file's comment for why) and need no live database at all.

`tests/mongo/userRepository.live.test.ts` is different: it proves *real* atomicity (the staff-seat cap, the unique index) against an actual `mongod`, and is gated on `MONGODB_TEST_URI` being set:

```
MONGODB_TEST_URI="mongodb://127.0.0.1:27117/shree_creation_userrepository_test" npm run test:mongo
```

Without that variable set, this one file's tests are skipped (not failed) — see `docs/MIGRATION_REPORT.md` for why that variable is not set in this project's own sandboxed development session.

**`MONGODB_DB_NAME` must look like a test/dev database whenever the Firebase Functions Emulator is running** (`FUNCTIONS_EMULATOR=true`) — `connection.ts` throws before connecting if it doesn't contain `test`, `dev`, `emulator`, or `local`, and if `MONGODB_URI` looks like a production Atlas host with no `-dev.`/`-test.` marker. This is the same category of guard as the emulator-host checks in `tests/integration/emulatorSafety.ts` — it exists specifically to stop a developer's real `MONGODB_URI` from being used by accident while running local/emulator code.

## Atlas (optional, never created automatically)

Atlas is supported for a development connection, but no cluster, user, or network-access rule is ever created by any script in this repository — that is a real cloud resource decision the project owner makes explicitly in the Atlas console. Once created:

1. Create a free/shared-tier development cluster (never the production cluster) in Atlas.
2. Create a database user scoped to a dev database only.
3. Copy the connection string into `MONGODB_URI` locally — name the database something that satisfies the test/dev naming check above if you intend to also run it through the Functions Emulator.

## Index creation

```
npm --prefix functions run db:init
```

Runs `functions/scripts/createIndexes.ts` — idempotent (`createIndex` is a no-op if an identical index already exists). Creates:

- `users.firebaseUid` (unique)
- `users.email`
- `users.role, users.isActive`
- `auditLogs.actorFirebaseUid, auditLogs.createdAt`
- `auditLogs.targetType, auditLogs.targetId, auditLogs.createdAt`

## Backup/export (future)

Independent versioned exports and a documented restore procedure are required before any demonstration-to-production data promotion (per the project's database architecture requirements) — not yet implemented; `mongodump`/`mongorestore` against a named, dated export is the intended mechanism, to be documented in a future batch alongside the first real collection migration.
