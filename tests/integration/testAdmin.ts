import { randomUUID } from 'node:crypto'
import { type App, deleteApp, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { assertEmulatorSafety } from './emulatorSafety'

/**
 * Fail-closed guard — runs at module-evaluation time, BEFORE any Admin SDK
 * app is initialized below. The Admin SDK auto-detects Application Default
 * Credentials (ADC) on the host and will happily talk to the real GCP
 * project if these emulator-host variables aren't set (confirmed present in
 * this environment: `firebase-debug.log` logs "Application Default
 * Credentials detected ... Be careful!"). `firebase emulators:exec` sets
 * both of these automatically for the wrapped process — see
 * `npm run test:integration` in package.json — so their absence means this
 * file is being imported outside that safe harness, and must refuse to
 * initialize anything rather than risk live GCP/Firebase Admin calls.
 */
assertEmulatorSafety('tests/integration/testAdmin.ts', ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST'])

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
