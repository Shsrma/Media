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
