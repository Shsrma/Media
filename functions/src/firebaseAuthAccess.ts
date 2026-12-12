import { getAuth } from 'firebase-admin/auth'

export interface FirebaseAuthLookup {
  uid: string
  displayName?: string
}

/**
 * Thin wrapper around the Admin SDK's `getAuth().getUserByEmail(...)` —
 * exists specifically so `staffManagement.ts` depends on a small, local,
 * reliably-mockable module (`vi.mock('../../functions/src/
 * firebaseAuthAccess')`) rather than a third-party package subpath export
 * (`firebase-admin/auth`), which was not reliably interceptable by
 * Vitest's module mocking in this project's test setup. Mirrors the same
 * "extract a thin seam for testability" pattern already used by
 * `reviewPhotoPath.ts`.
 */
export async function findFirebaseUserByEmail(email: string): Promise<FirebaseAuthLookup | null> {
  try {
    const record = await getAuth().getUserByEmail(email)
    return { uid: record.uid, displayName: record.displayName }
  } catch {
    return null
  }
}

export interface FirebaseAuthStatus {
  exists: boolean
  disabled: boolean
}

/**
 * Re-verifies the *live* Firebase Auth record for a uid, rather than
 * trusting that a MongoDB `users` document with `isActive: true` implies
 * the underlying Firebase identity is still valid. A custom claim or ID
 * token can be stale for up to an hour; a deleted/disabled Firebase Auth
 * account must lose access immediately regardless of what MongoDB still
 * says, since Firebase Auth remains the identity provider of record.
 */
export async function getFirebaseUserStatus(uid: string): Promise<FirebaseAuthStatus> {
  try {
    const record = await getAuth().getUser(uid)
    return { exists: true, disabled: record.disabled }
  } catch {
    return { exists: false, disabled: false }
  }
}

/** Forces the account to re-authenticate on its next request — used after disabling a staff/role account. */
export async function revokeFirebaseRefreshTokens(uid: string): Promise<void> {
  await getAuth().revokeRefreshTokens(uid)
}
