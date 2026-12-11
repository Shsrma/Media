import { randomUUID } from 'node:crypto'
import type { FirebaseApp } from 'firebase/app'
import { createUserWithEmailAndPassword, type Auth } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'
import type { Functions } from 'firebase/functions'
import type { FirebaseStorage } from 'firebase/storage'
import { beforeAll, describe, expect, it } from 'vitest'

/**
 * Fail-closed guard — runs BEFORE the real `src/lib/firebase.ts` module is
 * ever imported (see the dynamic `import()` inside `beforeAll` below; a
 * static top-level `import` would be hoisted ahead of this check by the
 * module loader, which is exactly what this guard exists to prevent). If
 * these emulator-host variables aren't set, this file is being run outside
 * `firebase emulators:exec` and must not import a module that initializes
 * real Firebase client SDKs (see docs/GEMINI_REVIEW_PHASE_4.md, EMU-01).
 */
function assertRunningInsideEmulatorHarness(): void {
  const required = ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST', 'FIREBASE_STORAGE_EMULATOR_HOST'] as const
  const missing = required.filter((name) => !process.env[name])
  if (missing.length > 0) {
    throw new Error(
      `tests/integration/firebase-client-init.test.ts: missing required emulator environment variable(s) ` +
        `${missing.join(', ')}. Run via \`npm run test:integration\` only — refusing to import ` +
        'src/lib/firebase.ts outside the emulator harness.',
    )
  }
}

/**
 * The project id this test expects, regardless of whatever real project id
 * happens to be sitting in the developer's .env.local. This repo's
 * .env.test (loaded automatically by Vite/Vitest for the "test" mode, with
 * higher priority than .env.local — see docs/GEMINI_REVIEW_PHASE_4.md
 * remediation notes) pins VITE_FIREBASE_PROJECT_ID to this same value, so
 * the two are expected to agree; this constant is the source of truth for
 * the assertion, not a read-back of whatever env happened to resolve.
 */
const EXPECTED_TEST_PROJECT_ID = 'demo-shree-creation'

describe('src/lib/firebase.ts — real client module, isolated to the demo emulator project', () => {
  let app: FirebaseApp
  let auth: Auth
  let db: Firestore
  let storage: FirebaseStorage
  let functions: Functions
  let USE_EMULATORS: boolean

  beforeAll(async () => {
    assertRunningInsideEmulatorHarness()

    // Dynamic import, performed only AFTER the guard above has passed —
    // this is the real src/lib/firebase.ts singleton (not a hand-rolled
    // test app), so this test still exercises what actually ships in the
    // app, just without letting module-hoisting race ahead of the safety
    // check.
    const mod = await import('../../src/lib/firebase')
    app = mod.app
    auth = mod.auth
    db = mod.db
    storage = mod.storage
    functions = mod.functions
    USE_EMULATORS = mod.USE_EMULATORS

    // Fail closed before any test body runs a real operation: if this
    // module somehow initialized without emulator mode on, stop here
    // rather than letting an individual `it()` make that call.
    if (!USE_EMULATORS) {
      throw new Error(
        'src/lib/firebase.ts initialized with VITE_USE_FIREBASE_EMULATORS not "true". ' +
          'Refusing to proceed — see .env.test / .env.local.',
      )
    }
    if (app.options.projectId !== EXPECTED_TEST_PROJECT_ID) {
      throw new Error(
        `src/lib/firebase.ts initialized with projectId "${app.options.projectId}", expected ` +
          `"${EXPECTED_TEST_PROJECT_ID}". Check that .env.test is present and not overridden — ` +
          'this test must never run against a real project id.',
      )
    }
  })

  it('initializes exactly once against the demo emulator project, with every service wired up', () => {
    expect(app.options.projectId).toBe(EXPECTED_TEST_PROJECT_ID)
    expect(auth.app).toBe(app)
    expect(db.app).toBe(app)
    expect(storage.app).toBe(app)
    expect(functions).toBeDefined()
  })

  it('is configured to use the emulators (VITE_USE_FIREBASE_EMULATORS=true)', () => {
    expect(USE_EMULATORS).toBe(true)
  })

  it('actually reaches the local Auth emulator through this exact auth instance', async () => {
    const email = `client-init-${randomUUID()}@example.test`
    const credential = await createUserWithEmailAndPassword(auth, email, 'Password123!')
    expect(credential.user.email).toBe(email)
  })
})
