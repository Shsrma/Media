import type { MongoClient, Db } from 'mongodb'
import { createMongoClient } from './mongoClientFactory'

/**
 * Connection reuse for the Cloud Functions runtime: a Functions instance can
 * be reused across invocations (warm start), so the MongoDB connection is
 * cached at module scope rather than opened/closed per call — opening a new
 * connection on every invocation would exhaust connection limits under load
 * and add needless latency. `global` (not a plain module-level `let`) is
 * used deliberately: Cloud Functions can occasionally reload a module
 * without a full cold start in some environments, and a `global`-scoped
 * cache survives that in the same cases Node's own module cache does,
 * matching the documented pattern for serverless MongoDB connection reuse.
 */
declare global {
  var __mongoClient: MongoClient | undefined
  var __mongoClientPromise: Promise<MongoClient> | undefined
}

export class MongoConfigurationError extends Error {}
export class MongoConnectionError extends Error {}

function readRequiredEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new MongoConfigurationError(
      `Missing required environment variable "${name}". See docs/MONGODB_SETUP.md — this is never ` +
        'defaulted to a placeholder connection string.',
    )
  }
  return value
}

/**
 * Reads the Mongo connection URI and database name from environment
 * variables that are deliberately NOT prefixed `VITE_` (a `VITE_` variable
 * is bundled into the client-side JS and shipped to every browser — see
 * docs/MONGODB_SETUP.md). These are backend-only, read by Cloud Functions
 * runtime config / `functions/.secret.local`, never by `src/lib/*`.
 */
function readMongoConfig(): { uri: string; dbName: string } {
  const uri = readRequiredEnv('MONGODB_URI')
  const dbName = readRequiredEnv('MONGODB_DB_NAME')
  return { uri, dbName }
}

/**
 * Never logs the connection URI itself — it may contain a password. Only a
 * redacted, credential-free summary is ever logged or thrown in an error
 * message.
 */
function redactMongoUri(uri: string): string {
  try {
    const parsed = new URL(uri)
    const host = parsed.host || '(unknown host)'
    return `${parsed.protocol}//${host}${parsed.pathname || ''}`
  } catch {
    return '(unparseable connection string — redacted)'
  }
}

/**
 * Mirrors the `FUNCTIONS_EMULATOR`-gated guard in `admin.ts` for the
 * MongoDB connection: when running inside the Cloud Functions Emulator, the
 * database name must look like a test/dev database, never a name that
 * could plausibly be a production database — this is a deliberately crude
 * heuristic (no API call can "ask" MongoDB whether a given name is
 * production), but it catches the realistic mistake of a developer pasting
 * a production `MONGODB_URI`/`MONGODB_DB_NAME` into their local
 * `.env.local`-equivalent and running emulator tests against it. Only
 * fires when `FUNCTIONS_EMULATOR === 'true'`, so it can never block a real
 * deployment — identical reasoning to `assertAdminSdkEmulatorSafety` in
 * `admin.ts`.
 */
function assertSafeMongoConfigForEmulator(dbName: string, uri: string): void {
  if (process.env.FUNCTIONS_EMULATOR !== 'true') return

  const looksLikeTestOrDev = /(test|dev|emulator|local)/i.test(dbName)
  if (!looksLikeTestOrDev) {
    throw new MongoConfigurationError(
      `functions/src/db/connection.ts: the Cloud Functions Emulator is running, but MONGODB_DB_NAME ` +
        `"${dbName}" does not look like a test/dev database name (expected it to contain "test", "dev", ` +
        '"emulator", or "local"). Refusing to connect — this guard exists to stop a production database ' +
        'name from ever being used from inside the emulator. See docs/MONGODB_SETUP.md.',
    )
  }

  const looksLikeAtlasProduction = /mongodb\.net/i.test(uri) && !/-dev\.|-test\./i.test(uri)
  if (looksLikeAtlasProduction) {
    throw new MongoConfigurationError(
      'functions/src/db/connection.ts: the Cloud Functions Emulator is running, but MONGODB_URI looks ' +
        'like a MongoDB Atlas cluster host with no "-dev."/"-test." marker in it. Refusing to connect — ' +
        'use a local MongoDB (or mongodb-memory-server) for emulator tests, or an explicitly named Atlas ' +
        'development cluster. See docs/MONGODB_SETUP.md.',
    )
  }
}

async function connect(): Promise<MongoClient> {
  const { uri, dbName } = readMongoConfig()
  assertSafeMongoConfigForEmulator(dbName, uri)
  const client = createMongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  })
  try {
    await client.connect()
    return client
  } catch {
    // Re-thrown with the URI redacted — never let a raw driver error that
    // might echo the connection string (including any embedded password)
    // propagate to a Cloud Function's logs or an HttpsError message.
    throw new MongoConnectionError(`Failed to connect to MongoDB at ${redactMongoUri(uri)}. See docs/MONGODB_SETUP.md.`)
  }
}

export async function getMongoClient(): Promise<MongoClient> {
  if (!global.__mongoClientPromise) {
    global.__mongoClientPromise = connect()
      .then((client) => {
        global.__mongoClient = client
        return client
      })
      .catch((error: unknown) => {
        // A failed connection attempt must NOT be cached as a permanent
        // failure — without this, a single transient outage (Mongo
        // restarting, a network blip) would poison every future call in
        // this warm Functions instance forever, since the `if
        // (!global.__mongoClientPromise)` guard above treats "a promise
        // exists" as sufficient, rejected or not. Clearing it here lets the
        // next call retry a fresh connection.
        global.__mongoClientPromise = undefined
        throw error
      })
  }
  return global.__mongoClientPromise
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient()
  const { dbName } = readMongoConfig()
  return client.db(dbName)
}

/**
 * For tests only — forces a fresh connection on the next `getMongoClient()`
 * call. Never called from any production code path.
 */
export async function resetMongoConnectionForTests(): Promise<void> {
  if (global.__mongoClient) {
    await global.__mongoClient.close()
  }
  global.__mongoClient = undefined
  global.__mongoClientPromise = undefined
}

/**
 * A health check that proves connectivity without ever surfacing the
 * connection string, credentials, or raw driver error detail — safe to
 * expose behind an authenticated, role-gated callable if needed.
 */
export async function checkMongoHealth(): Promise<{ ok: boolean; detail?: string }> {
  try {
    const db = await getDb()
    await db.command({ ping: 1 })
    return { ok: true }
  } catch {
    return { ok: false, detail: 'MongoDB is not reachable. See docs/MONGODB_SETUP.md.' }
  }
}
