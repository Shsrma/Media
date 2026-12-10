import { randomUUID } from 'node:crypto'
import { type App, deleteApp, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

/**
 * Test-only direct access to the Auth/Firestore emulators via the Admin
 * SDK (relies on FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST,
 * which `firebase emulators:exec` sets automatically for this process).
 *
 * This exists purely to set up test fixtures (e.g. granting a test account
 * the `seller` role) WITHOUT depending on the one-time
 * `bootstrapInitialAdmin` flow, which can only succeed once per emulator
 * session and would otherwise make test files order-dependent on each
 * other. This is never how a real seller/admin account is granted in the
 * actual app — that's exclusively through `bootstrapInitialAdmin` /
 * `updateUserRole`, as tested in `auth-roles.test.ts`.
 */
const testAdminApp: App = getApps().find((a) => a.name === 'test-admin') ?? initializeApp({ projectId: 'demo-shree-creation' }, 'test-admin')

export const testAdminAuth = getAuth(testAdminApp)
export const testAdminDb = getFirestore(testAdminApp)

export async function createUserWithRole(role: 'customer' | 'seller' | 'superAdmin'): Promise<{ uid: string; email: string }> {
  const email = `${role}-${randomUUID()}@example.test`
  const user = await testAdminAuth.createUser({ email, password: 'Password123!' })
  await testAdminAuth.setCustomUserClaims(user.uid, { role })
  return { uid: user.uid, email }
}

export async function cleanupTestAdminApp(): Promise<void> {
  await deleteApp(testAdminApp)
}
