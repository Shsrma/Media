import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CallableRequest } from 'firebase-functions/v2/https'

/**
 * Dependency-mocked unit tests for `functions/src/mongoAuth.ts` — the trust
 * boundary every new MongoDB-backed callable goes through. No live MongoDB
 * is used here: `getDb`/`findUserByFirebaseUid` are mocked so these tests
 * can run in any environment (including this sandbox, where a real
 * `mongod` process could not be started — see
 * docs/MIGRATION_REPORT.md "MongoDB runtime verification"). What IS real:
 * the actual exported `requireMongoRole`/`requireMongoPermission`/
 * `requireMongoAuthenticated` functions and their branching logic — only
 * their two MongoDB calls are stubbed.
 */
vi.mock('../../functions/src/db/connection', () => ({ getDb: vi.fn() }))
vi.mock('../../functions/src/db/repositories/userRepository', () => ({ findUserByFirebaseUid: vi.fn() }))
vi.mock('../../functions/src/firebaseAuthAccess', () => ({ getFirebaseUserStatus: vi.fn() }))

import { getDb } from '../../functions/src/db/connection'
import { findUserByFirebaseUid } from '../../functions/src/db/repositories/userRepository'
import { getFirebaseUserStatus } from '../../functions/src/firebaseAuthAccess'
import { requireMongoAuthenticated, requireMongoPermission, requireMongoRole } from '../../functions/src/mongoAuth'

function fakeRequest(uid: string | undefined): CallableRequest {
  return { auth: uid ? { uid, token: {} as never } : undefined } as CallableRequest
}

const FAKE_DB = {} as never

beforeEach(() => {
  vi.mocked(getDb).mockResolvedValue(FAKE_DB)
  // Default: the live Firebase Auth record exists and is not disabled.
  // Tests covering the "disabled/deleted Firebase user" paths override this.
  vi.mocked(getFirebaseUserStatus).mockResolvedValue({ exists: true, disabled: false })
})

describe('requireMongoRole — unauthenticated access', () => {
  it('rejects a request with no auth at all', async () => {
    await expect(requireMongoRole(fakeRequest(undefined), ['godAdmin'])).rejects.toMatchObject({ code: 'unauthenticated' })
  })
})

describe('requireMongoRole — disabled or deleted account', () => {
  it('rejects a uid with no MongoDB user record (deleted/never provisioned)', async () => {
    vi.mocked(findUserByFirebaseUid).mockResolvedValue(null)
    await expect(requireMongoRole(fakeRequest('uid-ghost'), ['godAdmin'])).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('rejects an explicitly disabled account even with the right role', async () => {
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-disabled',
      email: 'x@example.test',
      name: 'X',
      role: 'godAdmin',
      permissions: [],
      isActive: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    await expect(requireMongoRole(fakeRequest('uid-disabled'), ['godAdmin'])).rejects.toMatchObject({ code: 'permission-denied' })
  })
})

describe('requireMongoRole — stale token after role revocation', () => {
  it('always re-reads the role from MongoDB, never trusting anything on the token itself', async () => {
    // The caller's ID token carries no role claim at all in this model — it
    // only proves `uid`. Even if a client forged a custom field on
    // `request.auth.token`, this function never reads it.
    const forgedRequest = {
      auth: { uid: 'uid-demoted', token: { role: 'godAdmin', permissions: ['staff.manage'] } as never },
    } as CallableRequest
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-demoted',
      email: 'x@example.test',
      name: 'X',
      role: 'customer', // the live, post-revocation MongoDB state
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    await expect(requireMongoRole(forgedRequest, ['godAdmin'])).rejects.toMatchObject({ code: 'permission-denied' })
  })
})

describe('requireMongoRole — correct role', () => {
  it('returns the caller when the live MongoDB role is in the allowed list', async () => {
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-admin',
      email: 'admin@example.test',
      name: 'Admin',
      role: 'superAdmin',
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const caller = await requireMongoRole(fakeRequest('uid-admin'), ['godAdmin', 'superAdmin'])
    expect(caller.user.role).toBe('superAdmin')
  })
})

describe('requireMongoRole — live Firebase Auth re-verification', () => {
  const activeMongoRecord = {
    firebaseUid: 'uid-live-check',
    email: 'live@example.test',
    name: 'Live',
    role: 'godAdmin' as const,
    permissions: [],
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  it('rejects when the MongoDB record is active but the Firebase Auth account has been disabled', async () => {
    vi.mocked(findUserByFirebaseUid).mockResolvedValue(activeMongoRecord)
    vi.mocked(getFirebaseUserStatus).mockResolvedValue({ exists: true, disabled: true })
    await expect(requireMongoRole(fakeRequest('uid-live-check'), ['godAdmin'])).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('rejects when the MongoDB record is active but the Firebase Auth account has been deleted', async () => {
    vi.mocked(findUserByFirebaseUid).mockResolvedValue(activeMongoRecord)
    vi.mocked(getFirebaseUserStatus).mockResolvedValue({ exists: false, disabled: false })
    await expect(requireMongoRole(fakeRequest('uid-live-check'), ['godAdmin'])).rejects.toMatchObject({ code: 'permission-denied' })
  })
})

describe('requireMongoPermission — staff permission escalation', () => {
  it('rejects a staff member who does not hold the specific required permission', async () => {
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-staff',
      email: 'staff@example.test',
      name: 'Staff',
      role: 'staff',
      permissions: ['orders.manage'],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    await expect(requireMongoPermission(fakeRequest('uid-staff'), 'staff.manage')).rejects.toMatchObject({ code: 'permission-denied' })
  })
})

describe('requireMongoAuthenticated', () => {
  it('rejects unauthenticated and accepts any active account regardless of role', async () => {
    await expect(requireMongoAuthenticated(fakeRequest(undefined))).rejects.toMatchObject({ code: 'unauthenticated' })

    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-cust',
      email: 'c@example.test',
      name: 'C',
      role: 'customer',
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const caller = await requireMongoAuthenticated(fakeRequest('uid-cust'))
    expect(caller.firebaseUid).toBe('uid-cust')
  })
})
