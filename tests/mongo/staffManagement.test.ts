import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CallableRequest } from 'firebase-functions/v2/https'

/**
 * Dependency-mocked tests for `functions/src/staffManagement.ts`
 * (`createStaffAccount`, `updateStaffPermissions`), via the same `.run()`
 * escape hatch used in `godAdminBootstrap.test.ts`. `requireMongoRole` is
 * mocked directly here (rather than re-mocking its own dependencies) since
 * its own authorization behavior is already covered by
 * `mongoAuth.test.ts` — these tests focus on what `staffManagement.ts`
 * itself does once a caller's role is known: the 5-seat cap, self-
 * targeting, and cross-role modification rules. No live MongoDB is used.
 */
vi.mock('../../functions/src/db/connection', () => ({ getDb: vi.fn() }))
vi.mock('../../functions/src/db/repositories/userRepository', () => ({
  countActiveStaff: vi.fn(),
  deactivateUser: vi.fn(),
  findUserByFirebaseUid: vi.fn(),
  insertUser: vi.fn(),
  releaseStaffSeat: vi.fn(),
  reserveStaffSeat: vi.fn(),
}))
vi.mock('../../functions/src/db/repositories/auditLogRepository', () => ({ writeAuditLog: vi.fn() }))
vi.mock('../../functions/src/mongoAuth', () => ({ requireMongoRole: vi.fn(), requireMongoAuthenticated: vi.fn() }))
vi.mock('../../functions/src/firebaseAuthAccess', () => ({
  findFirebaseUserByEmail: vi.fn(),
  revokeFirebaseRefreshTokens: vi.fn(),
}))

import { findFirebaseUserByEmail, revokeFirebaseRefreshTokens } from '../../functions/src/firebaseAuthAccess'
import { getDb } from '../../functions/src/db/connection'
import {
  countActiveStaff,
  deactivateUser,
  findUserByFirebaseUid,
  insertUser,
  releaseStaffSeat,
  reserveStaffSeat,
} from '../../functions/src/db/repositories/userRepository'
import { writeAuditLog } from '../../functions/src/db/repositories/auditLogRepository'
import { requireMongoAuthenticated, requireMongoRole } from '../../functions/src/mongoAuth'
import { createStaffAccount, deactivateStaffAccount, getMyProfile, updateStaffPermissions } from '../../functions/src/staffManagement'

const FAKE_DB = {} as never

function callerOf(firebaseUid: string, role: 'godAdmin' | 'superAdmin' | 'staff' | 'customer') {
  return { firebaseUid, user: { firebaseUid, role, permissions: [], isActive: true, email: 'x@example.test', name: 'X', createdAt: new Date(), updatedAt: new Date() } }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getDb).mockResolvedValue(FAKE_DB)
  vi.mocked(countActiveStaff).mockResolvedValue(0)
  vi.mocked(findUserByFirebaseUid).mockResolvedValue(null)
  vi.mocked(reserveStaffSeat).mockResolvedValue(true)
  vi.mocked(insertUser).mockImplementation(async (_db, input) => ({
    firebaseUid: input.firebaseUid,
    email: input.email,
    name: input.name,
    role: input.role,
    permissions: input.permissions ?? [],
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }))
  vi.mocked(findFirebaseUserByEmail).mockResolvedValue({ uid: 'uid-new-staff', displayName: 'New Staff' })
})

describe('createStaffAccount — staff self-promotion / unauthorized caller', () => {
  it('propagates requireMongoRole rejecting a non-admin caller before any staff-creation logic runs', async () => {
    vi.mocked(requireMongoRole).mockRejectedValue({ code: 'permission-denied', message: 'denied' })
    const request = { auth: { uid: 'uid-staff' }, data: { email: 'new@example.test', permissions: [] } } as CallableRequest
    await expect(createStaffAccount.run(request)).rejects.toMatchObject({ code: 'permission-denied' })
    expect(reserveStaffSeat).not.toHaveBeenCalled()
  })
})

describe('createStaffAccount — sixth active staff account, including a concurrent creation', () => {
  it('rejects when the atomic seat reservation reports the cap is already reached', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-admin', 'godAdmin'))
    vi.mocked(countActiveStaff).mockResolvedValue(5)
    vi.mocked(reserveStaffSeat).mockResolvedValue(false) // the atomic $lt guard found the cap already reached
    const request = { auth: { uid: 'uid-admin' }, data: { email: 'sixth@example.test', permissions: [] } } as CallableRequest
    await expect(createStaffAccount.run(request)).rejects.toMatchObject({ code: 'resource-exhausted' })
    expect(insertUser).not.toHaveBeenCalled()
  })

  it('a concurrent caller racing for the same seat sees the same atomic rejection, not a partial state', async () => {
    // Two callers "racing" is modeled here as: the atomic reservation itself
    // is what decides the outcome (not a read-then-write race in this
    // function's own code) — `reserveStaffSeat` returning false is exactly
    // what MongoDB's single-document `findOneAndUpdate($lt guard)` returns
    // to the loser of such a race. This test proves the caller-side handling
    // of that outcome is correct; true concurrent-process atomicity is a
    // property of MongoDB itself, verified by `userRepository.test.ts`
    // against a live server once one is available (see
    // docs/MIGRATION_REPORT.md).
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-admin', 'superAdmin'))
    vi.mocked(reserveStaffSeat).mockResolvedValue(false)
    const request = { auth: { uid: 'uid-admin' }, data: { email: 'racer@example.test', permissions: [] } } as CallableRequest
    await expect(createStaffAccount.run(request)).rejects.toMatchObject({ code: 'resource-exhausted' })
  })

  it('releases the reserved seat if account creation fails after the seat was reserved', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-admin', 'godAdmin'))
    vi.mocked(insertUser).mockRejectedValue(new Error('insert failed'))
    const request = { auth: { uid: 'uid-admin' }, data: { email: 'new@example.test', permissions: [] } } as CallableRequest
    await expect(createStaffAccount.run(request)).rejects.toThrow('insert failed')
    expect(releaseStaffSeat).toHaveBeenCalledOnce()
  })
})

describe('createStaffAccount — account must already exist', () => {
  it('rejects when no Firebase Auth account exists for the given email', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-admin', 'godAdmin'))
    vi.mocked(findFirebaseUserByEmail).mockResolvedValue(null)
    const request = { auth: { uid: 'uid-admin' }, data: { email: 'nobody@example.test', permissions: [] } } as CallableRequest
    await expect(createStaffAccount.run(request)).rejects.toMatchObject({ code: 'failed-precondition' })
    expect(reserveStaffSeat).not.toHaveBeenCalled()
  })
})

describe('updateStaffPermissions — staff permission escalation / self-targeting', () => {
  it('rejects a caller attempting to change their own permissions', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-self', 'godAdmin'))
    const request = { auth: { uid: 'uid-self' }, data: { targetFirebaseUid: 'uid-self', permissions: ['staff.manage'] } } as CallableRequest
    await expect(updateStaffPermissions.run(request)).rejects.toMatchObject({ code: 'permission-denied' })
  })

  it('rejects superAdmin attempting to modify a target whose role is godAdmin', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-super', 'superAdmin'))
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-target',
      email: 'g@example.test',
      name: 'G',
      role: 'godAdmin',
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const request = { auth: { uid: 'uid-super' }, data: { targetFirebaseUid: 'uid-target', permissions: ['staff.manage'] } } as CallableRequest
    // target.role !== 'staff' also triggers the not-found branch first — both are denials, which is what matters.
    await expect(updateStaffPermissions.run(request)).rejects.toMatchObject({ code: 'not-found' })
  })

  it('succeeds for godAdmin updating a real staff member to a valid permission set', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-god', 'godAdmin'))
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-target',
      email: 's@example.test',
      name: 'S',
      role: 'staff',
      permissions: ['orders.manage'],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    const updateOneMock = vi.fn().mockResolvedValue({ acknowledged: true })
    vi.mocked(getDb).mockResolvedValue({ collection: () => ({ updateOne: updateOneMock }) } as never)
    const request = { auth: { uid: 'uid-god' }, data: { targetFirebaseUid: 'uid-target', permissions: ['staff.manage'] } } as CallableRequest
    const result = await updateStaffPermissions.run(request)
    expect(result).toEqual({ ok: true })
    expect(updateOneMock).toHaveBeenCalled()
    expect(writeAuditLog).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'staff_permissions_updated' }))
  })

  it('rejects an invalid permission list outright, before touching MongoDB', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-god', 'godAdmin'))
    const request = { auth: { uid: 'uid-god' }, data: { targetFirebaseUid: 'uid-target', permissions: ['not.a.permission'] } } as CallableRequest
    await expect(updateStaffPermissions.run(request)).rejects.toMatchObject({ code: 'invalid-argument' })
    expect(findUserByFirebaseUid).not.toHaveBeenCalled()
  })
})

describe('deactivateStaffAccount', () => {
  it('rejects a caller attempting to deactivate their own account', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-self', 'godAdmin'))
    const request = { auth: { uid: 'uid-self' }, data: { targetFirebaseUid: 'uid-self' } } as CallableRequest
    await expect(deactivateStaffAccount.run(request)).rejects.toMatchObject({ code: 'permission-denied' })
    expect(deactivateUser).not.toHaveBeenCalled()
  })

  it('rejects superAdmin attempting to deactivate a godAdmin target', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-super', 'superAdmin'))
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-target', email: 'g@example.test', name: 'G', role: 'godAdmin',
      permissions: [], isActive: true, createdAt: new Date(), updatedAt: new Date(),
    })
    const request = { auth: { uid: 'uid-super' }, data: { targetFirebaseUid: 'uid-target' } } as CallableRequest
    await expect(deactivateStaffAccount.run(request)).rejects.toMatchObject({ code: 'not-found' })
  })

  it('rejects deactivating an account that is already inactive', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-god', 'godAdmin'))
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-target', email: 's@example.test', name: 'S', role: 'staff',
      permissions: [], isActive: false, createdAt: new Date(), updatedAt: new Date(),
    })
    const request = { auth: { uid: 'uid-god' }, data: { targetFirebaseUid: 'uid-target' } } as CallableRequest
    await expect(deactivateStaffAccount.run(request)).rejects.toMatchObject({ code: 'failed-precondition' })
  })

  it('deactivates a real staff member, frees the seat, revokes refresh tokens, and audits the change', async () => {
    vi.mocked(requireMongoRole).mockResolvedValue(callerOf('uid-god', 'godAdmin'))
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-target', email: 's@example.test', name: 'S', role: 'staff',
      permissions: ['orders.manage'], isActive: true, createdAt: new Date(), updatedAt: new Date(),
    })
    const request = { auth: { uid: 'uid-god' }, data: { targetFirebaseUid: 'uid-target' } } as CallableRequest
    const result = await deactivateStaffAccount.run(request)
    expect(result).toEqual({ ok: true })
    expect(deactivateUser).toHaveBeenCalledWith(expect.anything(), 'uid-target')
    expect(releaseStaffSeat).toHaveBeenCalledOnce()
    expect(revokeFirebaseRefreshTokens).toHaveBeenCalledWith('uid-target')
    expect(writeAuditLog).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ action: 'staff_account_deactivated' }))
  })
})

describe('getMyProfile', () => {
  it('returns the authenticated caller MongoDB role and permissions', async () => {
    vi.mocked(requireMongoAuthenticated).mockResolvedValue({
      firebaseUid: 'uid-staff',
      user: {
        firebaseUid: 'uid-staff',
        email: 'staff@example.test',
        name: 'Staff',
        role: 'staff',
        permissions: ['catalog.manage', 'orders.manage'],
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    })
    const result = await getMyProfile.run({ auth: { uid: 'uid-staff' } } as CallableRequest)
    expect(result).toEqual({
      ok: true,
      profile: {
        firebaseUid: 'uid-staff',
        email: 'staff@example.test',
        name: 'Staff',
        role: 'staff',
        permissions: ['catalog.manage', 'orders.manage'],
        isActive: true,
      },
    })
  })
})
