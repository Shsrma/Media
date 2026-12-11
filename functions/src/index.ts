import { FieldValue } from 'firebase-admin/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { beforeUserCreated } from 'firebase-functions/v2/identity'
import { defineSecret } from 'firebase-functions/params'
import { adminAuth, adminDb } from './admin'
import { writeAuditLog } from './auditLog'
import { isValidRole, type Role } from './roles'

// asia-south1 (Mumbai) is the preferred region for this project — see
// docs/DEPLOYMENT_PLAN.md and docs/FIREBASE_SETUP.md. Identity-platform
// blocking functions (onUserCreated below) are a documented exception: as of
// this writing, Firebase Auth blocking triggers only run in us-central1
// regardless of the project's chosen region.
setGlobalOptions({ region: 'asia-south1' })

const BOOTSTRAP_ADMIN_SECRET = defineSecret('BOOTSTRAP_ADMIN_SECRET')

/**
 * Runs before a new Firebase Auth account is created and stamps a default
 * `customer` role claim onto the account atomically, so every user has a
 * trusted role claim from their very first ID token — there is no window
 * where an authenticated user has no role at all.
 */
export const onUserCreated = beforeUserCreated({ region: 'us-central1' }, async () => {
  return {
    customClaims: { role: 'customer' satisfies Role },
  }
})

/**
 * One-time, secret-gated bootstrap of the first super admin account.
 *
 * This is deliberately NOT a general-purpose "set my role" endpoint:
 * - The caller must already be a signed-in Firebase Auth user (they must
 *   have registered normally first).
 * - The caller must supply BOOTSTRAP_ADMIN_SECRET, a value only the project
 *   owner knows (set via `firebase functions:secrets:set BOOTSTRAP_ADMIN_SECRET`
 *   — never committed to the repository).
 * - It can only ever succeed once per project: a `settings/bootstrap`
 *   document is atomically checked-and-set inside a transaction, so a second
 *   call — even with the correct secret — is rejected once an admin exists.
 *
 * See docs/FIREBASE_SETUP.md for the exact one-time operational procedure.
 */
export const bootstrapInitialAdmin = onCall(
  { secrets: [BOOTSTRAP_ADMIN_SECRET] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign in before requesting bootstrap.')
    }

    const providedSecret = request.data?.secret
    if (
      typeof providedSecret !== 'string' ||
      providedSecret.length === 0 ||
      providedSecret !== BOOTSTRAP_ADMIN_SECRET.value()
    ) {
      throw new HttpsError('permission-denied', 'Invalid bootstrap secret.')
    }

    const bootstrapRef = adminDb.collection('settings').doc('bootstrap')

    const alreadyBootstrapped = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(bootstrapRef)
      if (snap.exists && snap.data()?.completed === true) {
        return true
      }
      tx.set(
        bootstrapRef,
        {
          completed: true,
          bootstrappedUid: request.auth!.uid,
          bootstrappedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      )
      return false
    })

    if (alreadyBootstrapped) {
      throw new HttpsError(
        'already-exists',
        'An initial super admin has already been bootstrapped for this project.',
      )
    }

    await adminAuth.setCustomUserClaims(request.auth.uid, { role: 'superAdmin' satisfies Role })
    await adminDb
      .collection('users')
      .doc(request.auth.uid)
      .set({ roleDisplay: 'superAdmin', updatedAt: FieldValue.serverTimestamp() }, { merge: true })

    await writeAuditLog({
      actorId: request.auth.uid,
      actorRole: 'system',
      action: 'bootstrap_super_admin',
      targetType: 'user',
      targetId: request.auth.uid,
      after: { role: 'superAdmin' },
    })

    return { ok: true }
  },
)

/**
 * The only way a user's role can change after bootstrap. Restricted to
 * callers who are already a super admin (re-verified against the live Auth
 * record, not just the caller's possibly-stale ID token) and logs every
 * change to auditLogs.
 */
export const updateUserRole = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in required.')
  }

  const targetUid = request.data?.targetUid
  const newRole = request.data?.newRole

  if (typeof targetUid !== 'string' || targetUid.length === 0) {
    throw new HttpsError('invalid-argument', 'targetUid is required.')
  }
  if (!isValidRole(newRole)) {
    throw new HttpsError('invalid-argument', 'newRole must be one of customer, seller, superAdmin.')
  }
  if (targetUid === request.auth.uid) {
    throw new HttpsError(
      'failed-precondition',
      'Use a different super admin account to change your own role.',
    )
  }

  // Re-check the live Auth record rather than trusting request.auth.token.role —
  // a custom claim embedded in an already-issued ID token can be stale for up
  // to an hour if the caller was demoted moments ago.
  const callerRecord = await adminAuth.getUser(request.auth.uid)
  if (callerRecord.customClaims?.role !== 'superAdmin') {
    throw new HttpsError('permission-denied', 'Only a super admin can change user roles.')
  }

  const targetRecord = await adminAuth.getUser(targetUid).catch(() => null)
  if (!targetRecord) {
    throw new HttpsError('not-found', 'Target user does not exist.')
  }

  const previousRole = (targetRecord.customClaims?.role as Role | undefined) ?? 'customer'

  await adminAuth.setCustomUserClaims(targetUid, { role: newRole })
  await adminDb
    .collection('users')
    .doc(targetUid)
    .set({ roleDisplay: newRole, updatedAt: FieldValue.serverTimestamp() }, { merge: true })

  await writeAuditLog({
    actorId: request.auth.uid,
    actorRole: 'superAdmin',
    action: 'role_changed',
    targetType: 'user',
    targetId: targetUid,
    before: { role: previousRole },
    after: { role: newRole },
  })

  return { ok: true, previousRole, newRole }
})

// ---- Phase 3: business-logic Cloud Functions ----
// Each file sets its own explicit region ('asia-south1') rather than
// relying on setGlobalOptions above, since module import/evaluation order
// across files is not worth depending on for something this easy to pin
// directly on each function definition.
export * from './quotations'
export * from './orders'
export * from './payments'
export * from './reviews'

// ---- Phase 4: seller catalogue/dashboard foundation ----
export * from './customRequests'

// ---- MongoDB migration Run 1: new MongoDB-authoritative role/permission
// model, God Admin bootstrap, staff management (docs/MONGODB_MIGRATION_PLAN.md).
// Additive only — everything above this line is unchanged and still reads
// its role from the legacy Firebase Auth custom claim / Firestore. ----
export * from './godAdminBootstrap'
export * from './staffManagement'
