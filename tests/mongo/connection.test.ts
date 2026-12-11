import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * `functions/src/db/mongoClientFactory.ts`'s `createMongoClient` is mocked
 * here — NOT the third-party `mongodb` package directly. Mocking the bare
 * `mongodb` specifier from this (root-level) test file does not reliably
 * intercept the *same* package as resolved from inside
 * `functions/src/db/connection.ts`: `functions/` has its own nested
 * `node_modules/mongodb` (a real runtime dependency, needed for
 * deployment) that Node resolves to ahead of the root's copy, so Vitest's
 * mock registry (keyed by resolved file path) does not treat the two as
 * the same module. Confirmed empirically before this fix — tests mocking
 * `mongodb` directly took ~8 seconds each (exactly
 * `serverSelectionTimeoutMS`), proving the *real* driver was running,
 * unmocked, against an empty `127.0.0.1:27017`. These tests are about
 * `connection.ts`'s own logic (env var reading, emulator safeguards,
 * connection caching/reuse, error redaction) — no live MongoDB is used.
 */
// `vi.hoisted` guarantees these are initialized before the hoisted
// `vi.mock(...)` factory below runs — a plain `const` here would hit a
// "Cannot access before initialization" TDZ error, since Vitest hoists
// `vi.mock` calls to the very top of the file regardless of where they're
// written.
const { mockConnect, mockCommand, mockCreateMongoClient } = vi.hoisted(() => {
  const mockConnect = vi.fn()
  const mockClose = vi.fn()
  const mockCommand = vi.fn().mockResolvedValue({ ok: 1 })
  const mockCreateMongoClient = vi.fn().mockImplementation((uri: string) => ({
    connect: mockConnect,
    close: mockClose,
    db: vi.fn().mockReturnValue({ command: mockCommand }),
    __uri: uri,
  }))
  return { mockConnect, mockClose, mockCommand, mockCreateMongoClient }
})

vi.mock('../../functions/src/db/mongoClientFactory', () => ({ createMongoClient: mockCreateMongoClient }))

// Static import, deliberately — `connection.ts` reads every env var inside
// its function bodies at call time, never at module-load time, so mutating
// `process.env` between tests is sufficient; no `vi.resetModules()` /
// dynamic re-import is needed.
import {
  getMongoClient,
  getDb,
  resetMongoConnectionForTests,
  checkMongoHealth,
  MongoConfigurationError,
  MongoConnectionError,
} from '../../functions/src/db/connection'

const ORIGINAL_ENV = { ...process.env }

beforeEach(async () => {
  mockConnect.mockReset().mockResolvedValue(undefined)
  mockCommand.mockReset().mockResolvedValue({ ok: 1 })
  mockCreateMongoClient.mockClear()
  process.env = { ...ORIGINAL_ENV }
  delete process.env.FUNCTIONS_EMULATOR
  delete process.env.MONGODB_URI
  delete process.env.MONGODB_DB_NAME
  await resetMongoConnectionForTests()
})

afterEach(async () => {
  await resetMongoConnectionForTests()
  process.env = ORIGINAL_ENV
})

describe('missing configuration', () => {
  it('throws MongoConfigurationError without ever constructing a MongoClient when MONGODB_URI is missing', async () => {
    process.env.MONGODB_DB_NAME = 'shree_creation_dev'
    await expect(getMongoClient()).rejects.toBeInstanceOf(MongoConfigurationError)
    expect(mockCreateMongoClient).not.toHaveBeenCalled()
  })

  it('throws MongoConfigurationError without ever constructing a MongoClient when MONGODB_DB_NAME is missing', async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017'
    await expect(getMongoClient()).rejects.toBeInstanceOf(MongoConfigurationError)
    expect(mockCreateMongoClient).not.toHaveBeenCalled()
  })
})

describe('connection reuse', () => {
  it('constructs MongoClient exactly once across multiple getMongoClient()/getDb() calls', async () => {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017'
    process.env.MONGODB_DB_NAME = 'shree_creation_dev'
    await getMongoClient()
    await getMongoClient()
    await getDb()
    expect(mockCreateMongoClient).toHaveBeenCalledTimes(1)
    expect(mockConnect).toHaveBeenCalledTimes(1)
  })
})

describe('failure handling and credential redaction', () => {
  it('never leaks the connection string (or an embedded password) in the thrown error', async () => {
    process.env.MONGODB_URI = 'mongodb://admin:super-secret-password@prod-cluster.example.com:27017'
    process.env.MONGODB_DB_NAME = 'shree_creation_dev'
    mockConnect.mockRejectedValue(new Error('ECONNREFUSED at mongodb://admin:super-secret-password@prod-cluster.example.com:27017'))

    await expect(getMongoClient()).rejects.toBeInstanceOf(MongoConnectionError)
    try {
      await resetMongoConnectionForTests()
      await getMongoClient()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      expect(message).not.toContain('super-secret-password')
      expect(message).not.toContain('admin:')
    }
  })
})

describe('emulator database-name safeguard (FUNCTIONS_EMULATOR gated)', () => {
  it('rejects a production-looking database name when running inside the Functions Emulator', async () => {
    process.env.FUNCTIONS_EMULATOR = 'true'
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017'
    process.env.MONGODB_DB_NAME = 'shree_creation_production'
    await expect(getMongoClient()).rejects.toBeInstanceOf(MongoConfigurationError)
    expect(mockCreateMongoClient).not.toHaveBeenCalled()
  })

  it('rejects an Atlas-looking production host when running inside the Functions Emulator', async () => {
    process.env.FUNCTIONS_EMULATOR = 'true'
    process.env.MONGODB_URI = 'mongodb+srv://user:pass@shree-cluster.mongodb.net/shree_creation_test'
    process.env.MONGODB_DB_NAME = 'shree_creation_test'
    await expect(getMongoClient()).rejects.toBeInstanceOf(MongoConfigurationError)
    expect(mockCreateMongoClient).not.toHaveBeenCalled()
  })

  it('allows a test/dev database name and a non-Atlas host when running inside the Functions Emulator', async () => {
    process.env.FUNCTIONS_EMULATOR = 'true'
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017'
    process.env.MONGODB_DB_NAME = 'shree_creation_test'
    await expect(getMongoClient()).resolves.toBeDefined()
  })

  it('never applies the emulator safeguard outside the Functions Emulator (production path unaffected)', async () => {
    process.env.MONGODB_URI = 'mongodb+srv://user:pass@shree-cluster.mongodb.net/shree_creation_production'
    process.env.MONGODB_DB_NAME = 'shree_creation_production'
    await expect(getMongoClient()).resolves.toBeDefined()
  })
})

describe('checkMongoHealth', () => {
  it('never throws, even on a connection failure, and never exposes the connection string', async () => {
    process.env.MONGODB_URI = 'mongodb://admin:pw@prod.example.com:27017'
    process.env.MONGODB_DB_NAME = 'shree_creation_dev'
    mockConnect.mockRejectedValue(new Error('refused'))
    const result = await checkMongoHealth()
    expect(result.ok).toBe(false)
    expect(result.detail ?? '').not.toContain('pw')
  })
})
