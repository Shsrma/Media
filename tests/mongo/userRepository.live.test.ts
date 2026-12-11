import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MongoClient, type Db } from 'mongodb'
import {
  countActiveStaff,
  ensureUserIndexes,
  insertUser,
  releaseStaffSeat,
  reserveStaffSeat,
} from '../../functions/src/db/repositories/userRepository'
import { MAX_ACTIVE_STAFF_ACCOUNTS } from '../../functions/src/mongoRoles'

/**
 * True (non-mocked) MongoDB integration tests — proves real atomicity,
 * which a mocked unit test (see `staffManagement.test.ts`) cannot: the
 * guarantee that `reserveStaffSeat`'s `findOneAndUpdate($lt guard + $inc)`
 * is actually atomic under real concurrent callers comes from MongoDB
 * itself, not from this project's code, so it can only be demonstrated
 * against a real `mongod`.
 *
 * Gated on `MONGODB_TEST_URI` being set to a reachable MongoDB (local,
 * `mongodb-memory-server`, or an explicitly test/dev-named instance) —
 * **not set in this sandboxed session**, because the `mongodb-memory-
 * server` binary could not be executed here (confirmed: downloaded
 * successfully, 881.7MB, but blocked from spawning by the host
 * environment — "spawn UNKNOWN"/"Permission denied" from two independent
 * invocation paths; the same restriction that blocks `docker` in this
 * sandbox). This file did NOT run in this Run 1 session. It is written to
 * run correctly wherever a real MongoDB is reachable — a developer's own
 * machine, CI with Mongo service containers, or Atlas dev — see
 * docs/MIGRATION_REPORT.md "MongoDB runtime verification" for the exact
 * evidence and docs/MONGODB_SETUP.md for how to supply `MONGODB_TEST_URI`.
 */
const LIVE_MONGO_URI = process.env.MONGODB_TEST_URI
const TEST_DB_NAME = 'shree_creation_userrepository_test'

describe.skipIf(!LIVE_MONGO_URI)('userRepository — live MongoDB atomicity', () => {
  let client: MongoClient
  let db: Db

  beforeAll(async () => {
    client = new MongoClient(LIVE_MONGO_URI!)
    await client.connect()
    db = client.db(TEST_DB_NAME)
    await ensureUserIndexes(db)
  })

  afterAll(async () => {
    await db.dropDatabase()
    await client.close()
  })

  it('creates the firebaseUid unique index and rejects a true duplicate at the database level', async () => {
    await insertUser(db, { firebaseUid: 'uid-dup', email: 'a@example.test', name: 'A', role: 'customer' })
    await expect(insertUser(db, { firebaseUid: 'uid-dup', email: 'b@example.test', name: 'B', role: 'customer' })).rejects.toThrow()
  })

  it('allows exactly MAX_ACTIVE_STAFF_ACCOUNTS reservations and rejects the next one', async () => {
    const results: boolean[] = []
    for (let i = 0; i < MAX_ACTIVE_STAFF_ACCOUNTS + 1; i += 1) {
      results.push(await reserveStaffSeat(db))
    }
    expect(results.slice(0, MAX_ACTIVE_STAFF_ACCOUNTS)).toEqual(Array(MAX_ACTIVE_STAFF_ACCOUNTS).fill(true))
    expect(results[MAX_ACTIVE_STAFF_ACCOUNTS]).toBe(false)
  })

  it('concurrent reservations never over-allocate the cap — fires 10 reservations at once for a 5-seat cap', async () => {
    await releaseAllSeats(db)
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => reserveStaffSeat(db)))
    const granted = outcomes.filter(Boolean).length
    expect(granted).toBe(MAX_ACTIVE_STAFF_ACCOUNTS)
  })

  it('releasing a seat makes room for exactly one more reservation', async () => {
    await releaseAllSeats(db)
    for (let i = 0; i < MAX_ACTIVE_STAFF_ACCOUNTS; i += 1) await reserveStaffSeat(db)
    expect(await reserveStaffSeat(db)).toBe(false)
    await releaseStaffSeat(db)
    expect(await reserveStaffSeat(db)).toBe(true)
  })

  it('countActiveStaff only counts role=staff, isActive=true documents', async () => {
    await insertUser(db, { firebaseUid: 'uid-staff-1', email: 's1@example.test', name: 'S1', role: 'staff' })
    await insertUser(db, { firebaseUid: 'uid-cust-1', email: 'c1@example.test', name: 'C1', role: 'customer' })
    expect(await countActiveStaff(db)).toBe(1)
  })
})

async function releaseAllSeats(db: Db): Promise<void> {
  await db.collection('settings').updateOne({ _id: 'staffQuota' as never }, { $set: { count: 0 } }, { upsert: true })
}
