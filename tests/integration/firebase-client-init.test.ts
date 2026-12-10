import { randomUUID } from 'node:crypto'
import { createUserWithEmailAndPassword } from 'firebase/auth'
import { describe, expect, it } from 'vitest'

/**
 * Imports the REAL src/lib/firebase.ts singleton (not a hand-rolled test
 * app) so this test actually exercises what ships in the app, reading
 * whatever is in .env.local/.env — including the confirmed
 * shree-creation-2e768 web app config and VITE_USE_FIREBASE_EMULATORS.
 */
import { app, auth, db, functions, storage, USE_EMULATORS } from '../../src/lib/firebase'

describe('src/lib/firebase.ts — real client module, real env config', () => {
  it('initializes exactly once with the configured project id, with every service wired up', () => {
    expect(app.options.projectId).toBe(import.meta.env.VITE_FIREBASE_PROJECT_ID)
    expect(auth.app).toBe(app)
    expect(db.app).toBe(app)
    expect(storage.app).toBe(app)
    expect(functions).toBeDefined()
  })

  it('is configured to use the emulators (VITE_USE_FIREBASE_EMULATORS=true)', () => {
    expect(USE_EMULATORS).toBe(true)
  })

  it('actually reaches the local Auth emulator through this exact auth instance', async () => {
    if (!USE_EMULATORS) {
      throw new Error('This test requires VITE_USE_FIREBASE_EMULATORS=true in .env.local')
    }
    const email = `client-init-${randomUUID()}@example.test`
    const credential = await createUserWithEmailAndPassword(auth, email, 'Password123!')
    expect(credential.user.email).toBe(email)
  })
})
