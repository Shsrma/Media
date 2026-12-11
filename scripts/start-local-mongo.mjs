#!/usr/bin/env node
/**
 * Starts a real local `mongod` process (downloaded once, then cached, by
 * `mongodb-memory-server` — no Docker, no system MongoDB install required;
 * see docs/MONGODB_SETUP.md "Local development" path). Prints a connection
 * string and keeps running until Ctrl+C. This is the "local MongoDB for
 * reliable automated tests" instance (project brief, database architecture
 * section) and is also suitable for day-to-day local development alongside
 * `npm run emulators`.
 *
 * Deliberately named/port-fixed so `.env.test`/a local `.env`-equivalent can
 * point at it with a stable connection string across restarts.
 */
import { MongoMemoryServer } from 'mongodb-memory-server'

const PORT = Number(process.env.LOCAL_MONGO_PORT ?? 27117)
const DB_NAME = process.env.LOCAL_MONGO_DB_NAME ?? 'shree_creation_dev'

async function main() {
  const mongod = await MongoMemoryServer.create({
    instance: { port: PORT, dbName: DB_NAME },
  })
  const uri = mongod.getUri(DB_NAME)

  console.log('\nLocal MongoDB is running.')
  console.log(`  MONGODB_URI=${uri}`)
  console.log(`  MONGODB_DB_NAME=${DB_NAME}`)
  console.log('\nCopy these into functions/.env.local (or your shell) — never into .env.test, since that file')
  console.log('is committed and must never carry a real connection string. Press Ctrl+C to stop.\n')

  const shutdown = async () => {
    await mongod.stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch((error) => {
  console.error('Failed to start local MongoDB:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
