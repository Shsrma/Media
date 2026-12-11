import type { CallableRequest } from 'firebase-functions/v2/https'
import { HttpsError } from 'firebase-functions/v2/https'
import { getDb } from './db/connection'
import { findUserByFirebaseUid } from './db/repositories/userRepository'
import { hasPermission, type MongoRole, type Permission } from './mongoRoles'
import type { MongoUserDoc } from './db/schemas/user'

/**
 * The trust boundary for every new, MongoDB-backed callable in this
 * project: the caller's `uid` comes from the already-verified Firebase ID
 * token (the `onCall` callable framework verifies the token signature
 * before this ever runs — see
 * https://firebase.google.com/docs/functions/callable), but their **role
 * and permissions are never read from that token or from anything the
 * client sent** — they are looked up fresh from MongoDB on every call.
 * "Never trust a role supplied by React" (project brief §5) applies
 * equally to a role embedded in a JWT the client could, in principle,
 * present stale or tampered with before a claim refresh — MongoDB is the
 * single live source of truth checked on every sensitive call, not a
 * cached token claim.
 */
export interface MongoAuthenticatedCaller {
  firebaseUid: string
  user: MongoUserDoc
}

async function loadActiveCaller(request: CallableRequest): Promise<MongoAuthenticatedCaller> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in required.')
  }
  const db = await getDb()
  const user = await findUserByFirebaseUid(db, request.auth.uid)
  if (!user) {
    throw new HttpsError('permission-denied', 'No account record found for this user.')
  }
  if (!user.isActive) {
    throw new HttpsError('permission-denied', 'This account has been disabled.')
  }
  return { firebaseUid: request.auth.uid, user }
}

export async function requireMongoRole(request: CallableRequest, allowed: readonly MongoRole[]): Promise<MongoAuthenticatedCaller> {
  const caller = await loadActiveCaller(request)
  if (!allowed.includes(caller.user.role)) {
    throw new HttpsError('permission-denied', `Requires one of: ${allowed.join(', ')}.`)
  }
  return caller
}

export async function requireMongoPermission(request: CallableRequest, permission: Permission): Promise<MongoAuthenticatedCaller> {
  const caller = await loadActiveCaller(request)
  if (!hasPermission(caller.user.role, caller.user.permissions, permission)) {
    throw new HttpsError('permission-denied', `Requires permission: ${permission}.`)
  }
  return caller
}

/** Any signed-in, active account — no role/permission restriction. */
export async function requireMongoAuthenticated(request: CallableRequest): Promise<MongoAuthenticatedCaller> {
  return loadActiveCaller(request)
}
