import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { assertEmulatorSafety } from './emulatorSafety'

/**
 * End-to-end integration tests for the 5 MongoDB-backed Cloud Functions
 * (`bootstrapGodAdmin`, `createStaffAccount`, `updateStaffPermissions`,
 * `deactivateStaffAccount`, `getMyProfile`) running inside the real Firebase
 * Auth + Functions Emulators against a live MongoDB replica set.
 *
 * Gated on `MONGODB_URI` + `GOD_ADMIN_BOOTSTRAP_SECRET` being present (so
 * running `npm run test:integration` without a live MongoDB server skips cleanly
 * rather than failing, while running with `db:local` exercises all 5 callables
 * end to end).
 */
assertEmulatorSafety('tests/integration/mongo-roles.test.ts', ['FIREBASE_AUTH_EMULATOR_HOST'])

const RUN_LIVE_MONGO_FUNCTIONS = Boolean(process.env.MONGODB_URI && process.env.GOD_ADMIN_BOOTSTRAP_SECRET)
const BOOTSTRAP_SECRET = process.env.GOD_ADMIN_BOOTSTRAP_SECRET ?? ''
const PASSWORD = 'Password123!'

const app = initializeApp(
  { projectId: 'demo-shree-creation', apiKey: 'test-api-key', authDomain: 'localhost' },
  `mongo-roles-int-${randomUUID()}`,
)
const auth = getAuth(app)
const functions = getFunctions(app, 'asia-south1')

connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFunctionsEmulator(functions, '127.0.0.1', 5001)

const bootstrapGodAdmin = httpsCallable<{ secret: string }, { ok: true }>(functions, 'bootstrapGodAdmin')
const createStaffAccount = httpsCallable<{ email: string; permissions: string[] }, { ok: true; firebaseUid: string }>(
  functions,
  'createStaffAccount',
)
const updateStaffPermissions = httpsCallable<{ targetFirebaseUid: string; permissions: string[] }, { ok: true }>(
  functions,
  'updateStaffPermissions',
)
const deactivateStaffAccount = httpsCallable<{ targetFirebaseUid: string }, { ok: true }>(
  functions,
  'deactivateStaffAccount',
)
const getMyProfile = httpsCallable<
  void,
  { ok: true; profile: { firebaseUid: string; email: string; role: string; permissions: string[]; isActive: boolean } }
>(functions, 'getMyProfile')

function uniqueEmail(label: string): string {
  return `${label}-${randomUUID()}@example.test`
}

afterAll(async () => {
  await deleteApp(app)
})

describe.skipIf(!RUN_LIVE_MONGO_FUNCTIONS)('MongoDB role & staff management — live Functions Emulator + MongoDB', () => {
  const godEmail = uniqueEmail('mongo-god')
  const staffEmails = Array.from({ length: 6 }, (_, i) => uniqueEmail(`mongo-staff-${i}`))
  const staffUids: string[] = []

  beforeAll(async () => {
    // Pre-register the 6 staff identities via Auth Emulator so createStaffAccount can promote them.
    for (const email of staffEmails) {
      await createUserWithEmailAndPassword(auth, email, PASSWORD)
      await signOut(auth)
    }
  })

  it('rejects unauthenticated bootstrapGodAdmin and wrong secret, then bootstraps once', async () => {
    await expect(bootstrapGodAdmin({ secret: BOOTSTRAP_SECRET })).rejects.toThrow()

    await createUserWithEmailAndPassword(auth, godEmail, PASSWORD)
    await expect(bootstrapGodAdmin({ secret: 'wrong-secret' })).rejects.toThrow()

    const ok = await bootstrapGodAdmin({ secret: BOOTSTRAP_SECRET })
    expect(ok.data.ok).toBe(true)

    const profileRes = await getMyProfile()
    expect(profileRes.data.profile.role).toBe('godAdmin')

    await expect(bootstrapGodAdmin({ secret: BOOTSTRAP_SECRET })).rejects.toThrow()
    await signOut(auth)
  })

  it('creates up to 5 active staff seats, rejects the 6th, updates permissions, and deactivates to free a seat', async () => {
    await signInWithEmailAndPassword(auth, godEmail, PASSWORD)

    for (let i = 0; i < 5; i += 1) {
      const res = await createStaffAccount({ email: staffEmails[i], permissions: ['catalog.manage'] })
      expect(res.data.ok).toBe(true)
      staffUids.push(res.data.firebaseUid)
    }

    await expect(createStaffAccount({ email: staffEmails[5], permissions: ['catalog.manage'] })).rejects.toThrow()

    const updateRes = await updateStaffPermissions({
      targetFirebaseUid: staffUids[0],
      permissions: ['catalog.manage', 'orders.manage'],
    })
    expect(updateRes.data.ok).toBe(true)

    const deactivateRes = await deactivateStaffAccount({ targetFirebaseUid: staffUids[0] })
    expect(deactivateRes.data.ok).toBe(true)

    // Seat was freed, so the 6th staff account can now be created.
    const sixthRes = await createStaffAccount({ email: staffEmails[5], permissions: ['customers.view'] })
    expect(sixthRes.data.ok).toBe(true)
    await signOut(auth)

    // Deactivated staff member is rejected by getMyProfile.
    await signInWithEmailAndPassword(auth, staffEmails[0], PASSWORD)
    await expect(getMyProfile()).rejects.toThrow()
    await signOut(auth)
  })
})
