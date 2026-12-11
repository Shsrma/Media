import { randomUUID } from 'node:crypto'
import { deleteApp, FirebaseError, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, describe, expect, it } from 'vitest'
import { assertEmulatorSafety } from './emulatorSafety'

/**
 * Fail-closed guard — runs BEFORE `initializeApp`/`connectAuthEmulator`
 * below. This file previously had no guard of its own: it hardcodes
 * `connectAuthEmulator`/`connectFunctionsEmulator` at `127.0.0.1`, so
 * without this check it would only "fail safe" by accident, whenever
 * nothing happened to be listening on those ports — and would silently run
 * against whatever *was* listening there otherwise (a stray emulator, an
 * unrelated local service), exactly the false-negative already seen once
 * in this project. See docs/GEMINI_REVIEW_PHASE_4.md, "Emulator Isolation
 * Hardening — Pre-Batch 2".
 */
assertEmulatorSafety('tests/integration/auth-roles.test.ts', ['FIREBASE_AUTH_EMULATOR_HOST'])

// Matches functions/.secret.local — local-only, git-ignored, never the real
// production secret (see docs/FIREBASE_SETUP.md).
const BOOTSTRAP_SECRET = 'test-local-bootstrap-secret'

const app = initializeApp(
  { projectId: 'demo-shree-creation', apiKey: 'test-api-key', authDomain: 'localhost' },
  `integration-test-${randomUUID()}`,
)
const auth = getAuth(app)
const functions = getFunctions(app, 'asia-south1')

connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFunctionsEmulator(functions, '127.0.0.1', 5001)

const bootstrapInitialAdmin = httpsCallable<{ secret: string }, { ok: true }>(functions, 'bootstrapInitialAdmin')
const updateUserRole = httpsCallable<
  { targetUid: string; newRole: string },
  { ok: true; previousRole: string; newRole: string }
>(functions, 'updateUserRole')

function uniqueEmail(label: string) {
  return `${label}-${randomUUID()}@example.test`
}

function isCallableError(err: unknown, code: string): boolean {
  return err instanceof FirebaseError && err.code === `functions/${code}`
}

const PASSWORD = 'Password123!'

afterAll(async () => {
  await deleteApp(app)
})

describe('onUserCreated — default role claim', () => {
  it('a freshly registered account gets the customer role claim', async () => {
    const credential = await createUserWithEmailAndPassword(auth, uniqueEmail('customer'), PASSWORD)
    const tokenResult = await credential.user.getIdTokenResult(true)
    expect(tokenResult.claims.role).toBe('customer')
    await signOut(auth)
  })
})

describe('role bootstrap and admin-only role management (sequential, shared state)', () => {
  const adminEmail = uniqueEmail('bootstrap-admin')
  let adminUid = ''

  it('rejects bootstrap with the wrong secret', async () => {
    const credential = await createUserWithEmailAndPassword(auth, uniqueEmail('bootstrap-wrong'), PASSWORD)
    await expect(bootstrapInitialAdmin({ secret: 'not-the-real-secret' })).rejects.toSatisfy((err) =>
      isCallableError(err, 'permission-denied'),
    )
    await credential.user.delete()
  })

  it('grants superAdmin to the calling account with the correct secret', async () => {
    const credential = await createUserWithEmailAndPassword(auth, adminEmail, PASSWORD)
    adminUid = credential.user.uid

    const result = await bootstrapInitialAdmin({ secret: BOOTSTRAP_SECRET })
    expect(result.data.ok).toBe(true)

    const tokenResult = await credential.user.getIdTokenResult(true)
    expect(tokenResult.claims.role).toBe('superAdmin')
    await signOut(auth)
  })

  it('refuses a second bootstrap attempt even with the correct secret', async () => {
    const credential = await createUserWithEmailAndPassword(auth, uniqueEmail('bootstrap-second'), PASSWORD)
    await expect(bootstrapInitialAdmin({ secret: BOOTSTRAP_SECRET })).rejects.toSatisfy((err) =>
      isCallableError(err, 'already-exists'),
    )
    await credential.user.delete()
  })

  it('a non-admin caller cannot change another user\'s role', async () => {
    const nonAdmin = await createUserWithEmailAndPassword(auth, uniqueEmail('non-admin'), PASSWORD)
    const target = await createUserWithEmailAndPassword(auth, uniqueEmail('target'), PASSWORD)

    await signInWithEmailAndPassword(auth, nonAdmin.user.email!, PASSWORD)
    await expect(updateUserRole({ targetUid: target.user.uid, newRole: 'seller' })).rejects.toSatisfy((err) =>
      isCallableError(err, 'permission-denied'),
    )

    await target.user.delete()
    await signOut(auth)
  })

  it('the bootstrapped admin can promote another user to seller', async () => {
    const target = await createUserWithEmailAndPassword(auth, uniqueEmail('promote-target'), PASSWORD)
    await signInWithEmailAndPassword(auth, adminEmail, PASSWORD)

    const result = await updateUserRole({ targetUid: target.user.uid, newRole: 'seller' })
    expect(result.data.newRole).toBe('seller')
    expect(result.data.previousRole).toBe('customer')

    await target.user.delete()
    await signOut(auth)
  })

  it('the admin cannot change their own role through updateUserRole', async () => {
    await signInWithEmailAndPassword(auth, adminEmail, PASSWORD)
    await expect(updateUserRole({ targetUid: adminUid, newRole: 'customer' })).rejects.toSatisfy((err) =>
      isCallableError(err, 'failed-precondition'),
    )
    await signOut(auth)
  })
})
