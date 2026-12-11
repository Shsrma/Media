import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CallableRequest } from 'firebase-functions/v2/https'

/**
 * Dependency-mocked tests for `functions/src/godAdminBootstrap.ts`, calling
 * the real exported handler via its documented `.run(request)` escape
 * hatch (firebase-functions v2 attaches the raw business-logic handler
 * there specifically so it can be unit-tested without the HTTP/CORS/
 * emulator machinery — see `node_modules/firebase-functions/lib/v2/
 * providers/https.js`, `func.run = withInit(handler)`). MongoDB/audit-log
 * calls are mocked; no live MongoDB is used (see
 * docs/MIGRATION_REPORT.md "MongoDB runtime verification").
 */
vi.mock('../../functions/src/db/connection', () => ({ getDb: vi.fn() }))
vi.mock('../../functions/src/db/repositories/userRepository', () => ({
  findUserByFirebaseUid: vi.fn(),
  insertUser: vi.fn(),
  reserveGodAdminBootstrap: vi.fn(),
  releaseGodAdminBootstrapReservation: vi.fn(),
}))
vi.mock('../../functions/src/db/repositories/auditLogRepository', () => ({ writeAuditLog: vi.fn() }))

process.env.GOD_ADMIN_BOOTSTRAP_SECRET = 'test-god-admin-secret'

import { getDb } from '../../functions/src/db/connection'
import {
  findUserByFirebaseUid,
  insertUser,
  releaseGodAdminBootstrapReservation,
  reserveGodAdminBootstrap,
} from '../../functions/src/db/repositories/userRepository'
import { writeAuditLog } from '../../functions/src/db/repositories/auditLogRepository'
import { bootstrapGodAdmin } from '../../functions/src/godAdminBootstrap'

const FAKE_DB = {} as never

function fakeRequest(overrides: Partial<{ uid: string; email: string; secret: string }>): CallableRequest {
  const { uid = 'uid-new', email = 'owner@example.test', secret = 'test-god-admin-secret' } = overrides
  return {
    auth: uid ? { uid, token: { email } as never } : undefined,
    data: { secret },
  } as CallableRequest
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getDb).mockResolvedValue(FAKE_DB)
  vi.mocked(findUserByFirebaseUid).mockResolvedValue(null)
  vi.mocked(reserveGodAdminBootstrap).mockResolvedValue(true)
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
})

describe('bootstrapGodAdmin — unauthenticated access', () => {
  it('rejects a request with no signed-in user', async () => {
    await expect(bootstrapGodAdmin.run({ auth: undefined, data: { secret: 'test-god-admin-secret' } } as CallableRequest)).rejects.toMatchObject({
      code: 'unauthenticated',
    })
  })
})

describe('bootstrapGodAdmin — missing/wrong configuration', () => {
  it('rejects a missing secret', async () => {
    await expect(bootstrapGodAdmin.run(fakeRequest({ secret: '' }))).rejects.toMatchObject({ code: 'permission-denied' })
    expect(reserveGodAdminBootstrap).not.toHaveBeenCalled()
  })

  it('rejects a wrong secret, and never reserves the one-time slot', async () => {
    await expect(bootstrapGodAdmin.run(fakeRequest({ secret: 'wrong-secret' }))).rejects.toMatchObject({ code: 'permission-denied' })
    expect(reserveGodAdminBootstrap).not.toHaveBeenCalled()
  })
})

describe('bootstrapGodAdmin — called twice', () => {
  it('rejects the second call once the one-time reservation is already taken', async () => {
    vi.mocked(reserveGodAdminBootstrap).mockResolvedValue(false)
    await expect(bootstrapGodAdmin.run(fakeRequest({}))).rejects.toMatchObject({ code: 'already-exists' })
    expect(insertUser).not.toHaveBeenCalled()
  })
})

describe('bootstrapGodAdmin — recovery on failure', () => {
  it('releases the reservation if the bootstrapping account already has a MongoDB user record', async () => {
    vi.mocked(findUserByFirebaseUid).mockResolvedValue({
      firebaseUid: 'uid-new',
      email: 'owner@example.test',
      name: 'Owner',
      role: 'customer',
      permissions: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    await expect(bootstrapGodAdmin.run(fakeRequest({}))).rejects.toMatchObject({ code: 'failed-precondition' })
    expect(releaseGodAdminBootstrapReservation).toHaveBeenCalledOnce()
    expect(insertUser).not.toHaveBeenCalled()
  })

  it('releases the reservation if the account has no email on its Firebase Auth record', async () => {
    const request = { auth: { uid: 'uid-new', token: {} as never }, data: { secret: 'test-god-admin-secret' } } as CallableRequest
    await expect(bootstrapGodAdmin.run(request)).rejects.toMatchObject({ code: 'failed-precondition' })
    expect(releaseGodAdminBootstrapReservation).toHaveBeenCalledOnce()
  })
})

describe('bootstrapGodAdmin — success path', () => {
  it('creates a godAdmin user with every permission and writes an audit log', async () => {
    const result = await bootstrapGodAdmin.run(fakeRequest({}))
    expect(result).toEqual({ ok: true })
    expect(insertUser).toHaveBeenCalledWith(FAKE_DB, expect.objectContaining({ firebaseUid: 'uid-new', role: 'godAdmin' }))
    expect(writeAuditLog).toHaveBeenCalledWith(FAKE_DB, expect.objectContaining({ action: 'god_admin_bootstrapped' }))
    expect(releaseGodAdminBootstrapReservation).not.toHaveBeenCalled()
  })
})
