import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { findFirebaseUserByEmail, revokeFirebaseRefreshTokens } from './firebaseAuthAccess'
import { getDb } from './db/connection'
import { requireMongoAuthenticated, requireMongoRole } from './mongoAuth'
import {
  countActiveStaff,
  deactivateUser,
  findUserByFirebaseUid,
  insertUser,
  releaseStaffSeat,
  reserveStaffSeat,
} from './db/repositories/userRepository'
import { writeAuditLog } from './db/repositories/auditLogRepository'
import { isValidPermissionList, canAssignPermissions, canChangeOwnRole, canModifyTarget, MAX_ACTIVE_STAFF_ACCOUNTS, type Permission } from './mongoRoles'

/**
 * godAdmin/superAdmin only. Creates a MongoDB `users` record with role
 * `staff` for an *already-registered* Firebase Auth account (looked up by
 * email — this function never creates the Firebase Auth account itself,
 * since account creation/password-setting is the shared registration flow,
 * not an admin action — "one shared login and registration system",
 * project brief §5). Enforces the hard 5-seat cap atomically
 * (`reserveStaffSeat`) and "no privilege escalation" / "no
 * self-assignment of permissions" (project brief §6) by requiring the
 * caller to already pass `canAssignPermissions`.
 */
export const createStaffAccount = onCall(async (request) => {
  const caller = await requireMongoRole(request, ['godAdmin', 'superAdmin'])

  const email = request.data?.email
  const permissions = request.data?.permissions
  if (typeof email !== 'string' || email.length === 0) {
    throw new HttpsError('invalid-argument', 'email is required.')
  }
  if (!isValidPermissionList(permissions ?? [])) {
    throw new HttpsError('invalid-argument', 'permissions must be an array of valid permission strings.')
  }
  if (!canAssignPermissions(caller.user.role)) {
    throw new HttpsError('permission-denied', 'Only godAdmin or superAdmin may create staff accounts.')
  }

  const authRecord = await findFirebaseUserByEmail(email)
  if (!authRecord) {
    throw new HttpsError(
      'failed-precondition',
      'No Firebase Auth account exists for this email yet. The person must register through the shared ' +
        'login/registration form first; staff role is assigned to an existing account, not used to create one.',
    )
  }

  const existingMongoUser = await findUserByFirebaseUid(await getDb(), authRecord.uid)
  if (existingMongoUser) {
    throw new HttpsError('already-exists', 'This account already has a role assigned.')
  }

  const db = await getDb()
  const activeCountBefore = await countActiveStaff(db)
  const seatReserved = await reserveStaffSeat(db)
  if (!seatReserved) {
    throw new HttpsError(
      'resource-exhausted',
      `The maximum of ${MAX_ACTIVE_STAFF_ACCOUNTS} active staff accounts is already in use (currently ${activeCountBefore}).`,
    )
  }

  // The seat is only ever released if the user document itself failed to
  // insert — once that succeeds, a real staff account exists and the
  // reserved seat must stay reserved, even if the audit-log write below
  // happens to fail. Releasing on a post-insert failure would under-count
  // the quota against a staff document that still exists, silently letting
  // one extra account past the cap later.
  let user: Awaited<ReturnType<typeof insertUser>>
  try {
    user = await insertUser(db, {
      firebaseUid: authRecord.uid,
      email,
      name: authRecord.displayName ?? email,
      role: 'staff',
      permissions: (permissions ?? []) as Permission[],
    })
  } catch (error) {
    await releaseStaffSeat(db)
    throw error
  }

  await writeAuditLog(db, {
    actorFirebaseUid: caller.firebaseUid,
    actorRole: caller.user.role,
    action: 'staff_account_created',
    targetType: 'user',
    targetId: authRecord.uid,
    before: null,
    after: { role: user.role, permissions: user.permissions },
  })

  return { ok: true as const, firebaseUid: authRecord.uid }
})

/**
 * godAdmin/superAdmin only, subject to `canModifyTarget` (superAdmin cannot
 * touch godAdmin; no one may change their own role — project brief §6).
 * Permission assignment on an existing staff account only — does not
 * change `role` itself.
 */
export const updateStaffPermissions = onCall(async (request) => {
  const caller = await requireMongoRole(request, ['godAdmin', 'superAdmin'])

  const targetFirebaseUid = request.data?.targetFirebaseUid
  const permissions = request.data?.permissions
  if (typeof targetFirebaseUid !== 'string' || targetFirebaseUid.length === 0) {
    throw new HttpsError('invalid-argument', 'targetFirebaseUid is required.')
  }
  if (!isValidPermissionList(permissions)) {
    throw new HttpsError('invalid-argument', 'permissions must be an array of valid permission strings.')
  }
  if (!canChangeOwnRole(caller.firebaseUid, targetFirebaseUid)) {
    throw new HttpsError('permission-denied', 'You cannot change your own permissions.')
  }

  const db = await getDb()
  const target = await findUserByFirebaseUid(db, targetFirebaseUid)
  if (!target || target.role !== 'staff') {
    throw new HttpsError('not-found', 'No staff account found for this uid.')
  }
  if (!canModifyTarget(caller.user.role, target.role)) {
    throw new HttpsError('permission-denied', 'You are not permitted to modify this account.')
  }

  const before = { permissions: target.permissions }
  await db
    .collection('users')
    .updateOne({ firebaseUid: targetFirebaseUid }, { $set: { permissions, updatedAt: new Date() } })

  await writeAuditLog(db, {
    actorFirebaseUid: caller.firebaseUid,
    actorRole: caller.user.role,
    action: 'staff_permissions_updated',
    targetType: 'user',
    targetId: targetFirebaseUid,
    before,
    after: { permissions },
  })

  return { ok: true as const }
})

/**
 * Returns the caller's live MongoDB role and permission profile (read fresh from
 * MongoDB, after verifying live Firebase Auth status via `requireMongoAuthenticated`).
 */
export const getMyProfile = onCall(async (request) => {
  const caller = await requireMongoAuthenticated(request)
  return {
    ok: true as const,
    profile: {
      firebaseUid: caller.user.firebaseUid,
      email: caller.user.email,
      name: caller.user.name,
      role: caller.user.role,
      permissions: caller.user.permissions,
      isActive: caller.user.isActive,
    },
  }
})

/**
 * godAdmin/superAdmin only. Frees the deactivated account's staff seat,
 * immediately revokes its Firebase refresh tokens (so an already-issued ID
 * token cannot keep working for up to an hour after deactivation — project
 * brief §6/§7 "revoke access immediately on role/seat changes"), and
 * records the change in `auditLogs`. This is the only way a staff seat is
 * ever freed outside the failure-rollback path in `createStaffAccount`.
 */
export const deactivateStaffAccount = onCall(async (request) => {
  const caller = await requireMongoRole(request, ['godAdmin', 'superAdmin'])

  const targetFirebaseUid = request.data?.targetFirebaseUid
  if (typeof targetFirebaseUid !== 'string' || targetFirebaseUid.length === 0) {
    throw new HttpsError('invalid-argument', 'targetFirebaseUid is required.')
  }
  if (!canChangeOwnRole(caller.firebaseUid, targetFirebaseUid)) {
    throw new HttpsError('permission-denied', 'You cannot deactivate your own account.')
  }

  const db = await getDb()
  const target = await findUserByFirebaseUid(db, targetFirebaseUid)
  if (!target || target.role !== 'staff') {
    throw new HttpsError('not-found', 'No staff account found for this uid.')
  }
  if (!canModifyTarget(caller.user.role, target.role)) {
    throw new HttpsError('permission-denied', 'You are not permitted to modify this account.')
  }
  if (!target.isActive) {
    throw new HttpsError('failed-precondition', 'This account is already deactivated.')
  }

  await deactivateUser(db, targetFirebaseUid)
  await releaseStaffSeat(db)
  await revokeFirebaseRefreshTokens(targetFirebaseUid)

  await writeAuditLog(db, {
    actorFirebaseUid: caller.firebaseUid,
    actorRole: caller.user.role,
    action: 'staff_account_deactivated',
    targetType: 'user',
    targetId: targetFirebaseUid,
    before: { isActive: true },
    after: { isActive: false },
  })

  return { ok: true as const }
})

/**
 * Returns the caller's live MongoDB role and permission profile (read fresh from
 * MongoDB, after verifying live Firebase Auth status via `requireMongoAuthenticated`).
 */
export const getMyProfile = onCall(async (request) => {
  const caller = await requireMongoAuthenticated(request)
  return {
    ok: true as const,
    profile: {
      firebaseUid: caller.user.firebaseUid,
      email: caller.user.email,
      name: caller.user.name,
      role: caller.user.role,
      permissions: caller.user.permissions,
      isActive: caller.user.isActive,
    },
  }
})
