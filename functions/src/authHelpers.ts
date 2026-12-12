import type { CallableRequest } from 'firebase-functions/v2/https'
import { HttpsError } from 'firebase-functions/v2/https'
import { adminAuth } from './admin'
import type { Role } from './roles'

/**
 * Requires the caller to be signed in and re-checks their role against the
 * *live* Auth record (not the possibly-stale ID token claim) — same
 * pattern already used by updateUserRole. Shared here so every
 * seller/admin-gated callable added in this phase checks consistently.
 */
export async function requireRoleWithRole(
  request: CallableRequest,
  allowed: readonly Role[],
): Promise<{ uid: string; role: Role }> {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in required.')
  }
  const record = await adminAuth.getUser(request.auth.uid)
  const role = record.customClaims?.role as Role | undefined
  if (!role || !allowed.includes(role)) {
    throw new HttpsError('permission-denied', `Requires one of: ${allowed.join(', ')}.`)
  }
  return { uid: request.auth.uid, role }
}

export async function requireRole(request: CallableRequest, allowed: readonly Role[]): Promise<string> {
  const { uid } = await requireRoleWithRole(request, allowed)
  return uid
}

export function requireUid(request: CallableRequest): string {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in required.')
  }
  return request.auth.uid
}
