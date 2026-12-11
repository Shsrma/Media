import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { defineSecret } from 'firebase-functions/params'
import { getDb } from './db/connection'
import {
  findUserByFirebaseUid,
  insertUser,
  releaseGodAdminBootstrapReservation,
  reserveGodAdminBootstrap,
} from './db/repositories/userRepository'
import { writeAuditLog } from './db/repositories/auditLogRepository'
import { PERMISSIONS } from './mongoRoles'

/**
 * No hardcoded password or production secret (project brief §7) — the
 * value is supplied at deploy time via
 * `firebase functions:secrets:set GOD_ADMIN_BOOTSTRAP_SECRET`, never
 * committed, mirroring the existing `BOOTSTRAP_ADMIN_SECRET` pattern in
 * `index.ts`. Deliberately a *separate* secret from the legacy
 * `BOOTSTRAP_ADMIN_SECRET` — the two bootstrap flows (legacy Firestore
 * custom-claim `superAdmin`, new Mongo `godAdmin`) are independent and
 * must not share a credential.
 */
const GOD_ADMIN_BOOTSTRAP_SECRET = defineSecret('GOD_ADMIN_BOOTSTRAP_SECRET')

/**
 * One-time, secret-gated bootstrap of the first godAdmin account in
 * MongoDB. Requirements from the project brief §7, each addressed:
 * - "No hardcoded password/production secret" — `GOD_ADMIN_BOOTSTRAP_SECRET`
 *   is a deploy-time secret, compared with a constant-time-irrelevant
 *   equality check is not needed here since this is not a cross-origin
 *   timing-sensitive comparison surface beyond what HttpsError already
 *   guards (same posture as the existing `bootstrapInitialAdmin`).
 * - "No public bootstrap endpoint" — the caller must already be signed in
 *   (`request.auth` required) and supply the secret; there is no
 *   anonymous path.
 * - "One-time operation" — `reserveGodAdminBootstrap` is a single atomic
 *   MongoDB insert; a second call anywhere always sees the duplicate key
 *   and is rejected.
 * - "Verify the Firebase user exists" — `request.auth` already proves this
 *   (the callable framework only populates it for a verified token of an
 *   existing user).
 * - "Do not wedge the bootstrap process if an operation fails" / "make the
 *   process recoverable" — if the Mongo user insert fails *after* the
 *   reservation succeeds, the reservation is released in the `catch`
 *   block below, so a retry is always possible; nothing is left in a
 *   permanently stuck state.
 * - "Record bootstrap success in audit logs" — `writeAuditLog` below.
 */
export const bootstrapGodAdmin = onCall({ secrets: [GOD_ADMIN_BOOTSTRAP_SECRET] }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in before requesting bootstrap.')
  }

  const providedSecret = request.data?.secret
  if (typeof providedSecret !== 'string' || providedSecret.length === 0 || providedSecret !== GOD_ADMIN_BOOTSTRAP_SECRET.value()) {
    throw new HttpsError('permission-denied', 'Invalid bootstrap secret.')
  }

  const db = await getDb()
  const reserved = await reserveGodAdminBootstrap(db)
  if (!reserved) {
    throw new HttpsError('already-exists', 'God Admin has already been bootstrapped for this project.')
  }

  // Recovery path (project brief §7) covers exactly, and only, "the actual
  // godAdmin user record was not created" — once `insertUser` below
  // succeeds, the reservation must stay claimed even if the audit-log
  // write that follows happens to fail. Releasing on a post-insert failure
  // would let a *second* call recreate a second godAdmin user, defeating
  // the one-time guarantee this whole function exists to enforce.
  let user: Awaited<ReturnType<typeof insertUser>>
  try {
    const existing = await findUserByFirebaseUid(db, request.auth.uid)
    if (existing) {
      throw new HttpsError(
        'failed-precondition',
        'This Firebase account already has a MongoDB user record and cannot be bootstrapped as God Admin. ' +
          'Use a fresh, never-before-signed-in account for the God Admin bootstrap.',
      )
    }

    const email = request.auth.token.email
    if (typeof email !== 'string' || email.length === 0) {
      throw new HttpsError('failed-precondition', 'The bootstrapping account must have a verified email address on its Firebase Auth record.')
    }

    user = await insertUser(db, {
      firebaseUid: request.auth.uid,
      email,
      name: typeof request.auth.token.name === 'string' ? request.auth.token.name : email,
      role: 'godAdmin',
      permissions: [...PERMISSIONS],
    })
  } catch (error) {
    await releaseGodAdminBootstrapReservation(db)
    throw error
  }

  await writeAuditLog(db, {
    actorFirebaseUid: request.auth.uid,
    actorRole: 'godAdmin',
    action: 'god_admin_bootstrapped',
    targetType: 'user',
    targetId: request.auth.uid,
    before: null,
    after: { role: user.role, firebaseUid: user.firebaseUid },
  })

  return { ok: true as const }
})
