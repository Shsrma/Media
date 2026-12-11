import { MongoClient, type MongoClientOptions } from 'mongodb'

/**
 * Thin wrapper around `new MongoClient(...)` — exists specifically so
 * `connection.ts` depends on a small, local, reliably-mockable module
 * rather than the third-party `mongodb` package directly. Mocking the bare
 * `mongodb` specifier from a test file at the repo root does not reliably
 * intercept the *same* package as resolved from inside
 * `functions/src/db/connection.ts`, because `functions/` has its own
 * nested `node_modules/mongodb` (a real runtime dependency, needed for
 * deployment) that Node resolves to ahead of the root's copy — two
 * different physical module instances from the module loader's
 * perspective, so Vitest's mock registry (keyed by resolved file path)
 * does not treat them as the same module. Confirmed empirically: tests
 * that mocked `mongodb` directly took ~8 seconds each — exactly
 * `serverSelectionTimeoutMS`, proving the *real* driver was running
 * unmocked. See docs/MIGRATION_REPORT.md. Mirrors the same fix already
 * applied for `firebase-admin/auth` in `firebaseAuthAccess.ts`.
 */
export function createMongoClient(uri: string, options: MongoClientOptions): MongoClient {
  return new MongoClient(uri, options)
}
