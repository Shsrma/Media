/**
 * Database initialization script — creates every MongoDB index this run
 * introduced. Idempotent: `createIndex` is a no-op if an identical index
 * already exists, so running this repeatedly is always safe.
 *
 * Deliberately standalone (connects directly with the `mongodb` driver, not
 * through `src/db/connection.ts`'s Cloud-Functions-runtime connection
 * caching, which assumes a long-lived warm process this short-lived script
 * is not). Reads `MONGODB_URI`/`MONGODB_DB_NAME` from the environment —
 * never hardcodes a connection string. See docs/MONGODB_SETUP.md.
 *
 * Run with: `npm run db:init` (see functions/package.json).
 */
import { MongoClient } from 'mongodb'
import { loadFunctionsLocalEnv } from './loadLocalEnv'

loadFunctionsLocalEnv()

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI
  const dbName = process.env.MONGODB_DB_NAME
  if (!uri || !dbName) {
    console.error('MONGODB_URI and MONGODB_DB_NAME must both be set. See docs/MONGODB_SETUP.md.')
    process.exitCode = 1
    return
  }

  const client = new MongoClient(uri)
  try {
    await client.connect()
    const db = client.db(dbName)

    const users = db.collection('users')
    await users.createIndex({ firebaseUid: 1 }, { unique: true, name: 'firebaseUid_unique' })
    await users.createIndex({ email: 1 }, { name: 'email_lookup' })
    await users.createIndex({ role: 1, isActive: 1 }, { name: 'role_active' })

    const auditLogs = db.collection('auditLogs')
    await auditLogs.createIndex({ actorFirebaseUid: 1, createdAt: -1 }, { name: 'actor_time' })
    await auditLogs.createIndex({ targetType: 1, targetId: 1, createdAt: -1 }, { name: 'target_time' })

    console.log(`Indexes ensured on database "${dbName}".`)
  } finally {
    await client.close()
  }
}

main().catch((error) => {
  // Never echo `uri` here — it may contain a credential.
  console.error('Index creation failed:', error instanceof Error ? error.message : 'unknown error')
  process.exitCode = 1
})
