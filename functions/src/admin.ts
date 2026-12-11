import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'

/**
 * Narrow, emulator-only safety guard. `FUNCTIONS_EMULATOR=true` is set by
 * the Firebase CLI exclusively on the Cloud Functions Emulator's own
 * runtime process (confirmed empirically — never present in a real deployed
 * function), so this check can never fire in production and can never
 * block a legitimate production cold start. It exists to catch the one
 * dangerous case this file cannot otherwise detect: the Functions Emulator
 * is running (e.g. `firebase emulators:start --only functions`, started
 * without also emulating Firestore/Auth/Storage) while this module's Admin
 * SDK calls would otherwise silently fall back to Application Default
 * Credentials and hit the real `shree-creation-2e768` project. A
 * server-side-only env var (`FUNCTIONS_EMULATOR`) decides this — not
 * anything a browser/client bundle can set or influence — so it cannot be
 * bypassed by a client-side flag. See docs/GEMINI_REVIEW_PHASE_4.md,
 * "Emulator Isolation Hardening — Pre-Batch 2".
 */
function assertAdminSdkEmulatorSafety(): void {
  if (process.env.FUNCTIONS_EMULATOR !== 'true') {
    // Not running inside the Functions Emulator — either a real deployment
    // or a context this guard does not apply to. Never block this path.
    return
  }

  const requiredEmulatorHosts = ['FIRESTORE_EMULATOR_HOST', 'FIREBASE_AUTH_EMULATOR_HOST', 'FIREBASE_STORAGE_EMULATOR_HOST'] as const
  const missing = requiredEmulatorHosts.filter((name) => !process.env[name])
  if (missing.length > 0) {
    throw new Error(
      'functions/src/admin.ts: the Cloud Functions Emulator is running (FUNCTIONS_EMULATOR=true) but ' +
        `the following emulator host variable(s) are not set: ${missing.join(', ')}. Refusing to ` +
        'initialize the Admin SDK — without these, Firestore/Auth/Storage calls from this emulated ' +
        'function would silently fall back to Application Default Credentials and reach the real ' +
        'production project. Start the emulator with `firebase emulators:start --only ' +
        'auth,firestore,storage,functions` (or the equivalent `emulators:exec`), never `--only functions` alone.',
    )
  }

  const expectedProjectId = 'demo-shree-creation'
  const actualProjectId = process.env.GCLOUD_PROJECT
  if (actualProjectId && actualProjectId !== expectedProjectId) {
    throw new Error(
      `functions/src/admin.ts: the Cloud Functions Emulator is running against project ` +
        `"${actualProjectId}", but test/emulator execution must use "${expectedProjectId}". Refusing to ` +
        'initialize the Admin SDK. Run the emulator with `--project demo-shree-creation`.',
    )
  }
}

assertAdminSdkEmulatorSafety()

const adminApp = getApps().length > 0 ? getApps()[0] : initializeApp()

export const adminAuth = getAuth(adminApp)
export const adminDb = getFirestore(adminApp)
export const adminStorage = getStorage(adminApp)
