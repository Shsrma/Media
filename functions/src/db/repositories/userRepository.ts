import type { Db } from 'mongodb'
import { MAX_ACTIVE_STAFF_ACCOUNTS, type MongoRole, type Permission } from '../../mongoRoles'
import type { MongoUserDoc } from '../schemas/user'

export const USERS_COLLECTION = 'users'
export const SETTINGS_COLLECTION = 'settings'

/** Singleton settings-collection doc ids — never customer/staff-facing data. */
const STAFF_QUOTA_SETTINGS_ID = 'staffQuota'
export const GOD_ADMIN_BOOTSTRAP_SETTINGS_ID = 'godAdminBootstrap'

export async function ensureUserIndexes(db: Db): Promise<void> {
  const users = db.collection<MongoUserDoc>(USERS_COLLECTION)
  // Unique on firebaseUid: this is the join key between Firebase Auth
  // identity and the Mongo-authoritative role/permission record — a
  // duplicate here would mean two Mongo user docs could claim the same
  // Firebase identity, which `findUserByFirebaseUid` below assumes can
  // never happen.
  await users.createIndex({ firebaseUid: 1 }, { unique: true, name: 'firebaseUid_unique' })
  await users.createIndex({ email: 1 }, { name: 'email_lookup' })
  await users.createIndex({ role: 1, isActive: 1 }, { name: 'role_active' })
}

export async function findUserByFirebaseUid(db: Db, firebaseUid: string): Promise<MongoUserDoc | null> {
  return db.collection<MongoUserDoc>(USERS_COLLECTION).findOne({ firebaseUid })
}

export async function findUserById(db: Db, id: string): Promise<MongoUserDoc | null> {
  const { ObjectId } = await import('mongodb')
  if (!ObjectId.isValid(id)) return null
  return db.collection<MongoUserDoc>(USERS_COLLECTION).findOne({ _id: new ObjectId(id) } as never)
}

/**
 * "Implement a hard five-staff-account limit using atomic database
 * operations" (project brief §6) — implemented as a single atomic
 * `findOneAndUpdate` on one settings document (`$lt` guard + `$inc` in the
 * same operation), which MongoDB guarantees is atomic for a single
 * document even under concurrent callers, without needing a multi-document
 * transaction (and therefore without requiring a replica set, which a bare
 * local `mongod` does not provide). Returns `false` if the seat was not
 * available; the caller must not create the staff account in that case.
 * Call `releaseStaffSeat` if account creation fails *after* this succeeds,
 * so a failed insert never permanently burns a seat.
 */
export async function reserveStaffSeat(db: Db): Promise<boolean> {
  const settings = db.collection(SETTINGS_COLLECTION)
  const result = await settings.findOneAndUpdate(
    { _id: STAFF_QUOTA_SETTINGS_ID as never, count: { $lt: MAX_ACTIVE_STAFF_ACCOUNTS } },
    { $inc: { count: 1 } },
    { upsert: false },
  )
  if (result) return true

  // No doc matched — either it doesn't exist yet (first staff account ever)
  // or it's already at the cap. Try to create it atomically at count=0,
  // then retry the reservation exactly once; if creation races with
  // another caller, the unique _id collision is expected and safe to
  // swallow (the other caller created it first — retry below either way).
  try {
    await settings.insertOne({ _id: STAFF_QUOTA_SETTINGS_ID as never, count: 0 })
  } catch {
    // Duplicate key — someone else created it between our findOneAndUpdate
    // and this insertOne. Fall through to the retry.
  }

  const retryResult = await settings.findOneAndUpdate(
    { _id: STAFF_QUOTA_SETTINGS_ID as never, count: { $lt: MAX_ACTIVE_STAFF_ACCOUNTS } },
    { $inc: { count: 1 } },
    { upsert: false },
  )
  return retryResult !== null
}

export async function releaseStaffSeat(db: Db): Promise<void> {
  await db
    .collection(SETTINGS_COLLECTION)
    .updateOne({ _id: STAFF_QUOTA_SETTINGS_ID as never, count: { $gt: 0 } }, { $inc: { count: -1 } })
}

export async function countActiveStaff(db: Db): Promise<number> {
  return db.collection<MongoUserDoc>(USERS_COLLECTION).countDocuments({ role: 'staff', isActive: true })
}

/**
 * One-time God Admin bootstrap guard — same atomic single-document pattern
 * as `reserveStaffSeat`. Returns `false` if bootstrap has already run (or
 * is concurrently running). On any failure *after* this succeeds, the
 * caller must call `releaseGodAdminBootstrapReservation` so the operation
 * is retryable rather than permanently wedged — "do not wedge the bootstrap
 * process if an operation fails" (project brief §7).
 */
export async function reserveGodAdminBootstrap(db: Db): Promise<boolean> {
  const settings = db.collection(SETTINGS_COLLECTION)
  try {
    await settings.insertOne({ _id: GOD_ADMIN_BOOTSTRAP_SETTINGS_ID as never, done: true, reservedAt: new Date() })
    return true
  } catch {
    // Duplicate key: either already bootstrapped, or another concurrent
    // call reserved it first. Either way, this caller does not get to
    // bootstrap.
    return false
  }
}

export async function releaseGodAdminBootstrapReservation(db: Db): Promise<void> {
  await db.collection(SETTINGS_COLLECTION).deleteOne({ _id: GOD_ADMIN_BOOTSTRAP_SETTINGS_ID as never, done: true })
}

export async function deactivateUser(db: Db, firebaseUid: string): Promise<void> {
  await db
    .collection<MongoUserDoc>(USERS_COLLECTION)
    .updateOne({ firebaseUid }, { $set: { isActive: false, updatedAt: new Date() } })
}

export async function insertUser(
  db: Db,
  input: { firebaseUid: string; email: string; name: string; role: MongoRole; permissions?: Permission[] },
): Promise<MongoUserDoc> {
  const now = new Date()
  const doc: MongoUserDoc = {
    firebaseUid: input.firebaseUid,
    email: input.email,
    name: input.name,
    role: input.role,
    permissions: input.permissions ?? [],
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }
  await db.collection<MongoUserDoc>(USERS_COLLECTION).insertOne(doc as never)
  return doc
}
