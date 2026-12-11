/**
 * Shared fail-closed guard for every integration test file in this
 * directory. Call this BEFORE initializing any Firebase client or Admin SDK
 * app and BEFORE any network request — never after.
 *
 * Why this exists: `firebase emulators:exec --project demo-shree-creation`
 * injects `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`,
 * `FIREBASE_STORAGE_EMULATOR_HOST`, and `GCLOUD_PROJECT=demo-shree-creation`
 * into the wrapped process automatically (confirmed empirically — see
 * docs/GEMINI_REVIEW_PHASE_4.md, "Emulator Isolation Hardening —
 * Pre-Batch 2"). Running any integration test file directly through
 * `vitest run` (skipping that wrapper) leaves those variables unset, which
 * would otherwise let the Admin SDK fall back to Application Default
 * Credentials, or let a client SDK's hardcoded `127.0.0.1` emulator calls
 * fail with an ordinary (and easily misread) connection-refused error
 * instead of an explicit safety error.
 */
const EXPECTED_TEST_PROJECT_ID = 'demo-shree-creation'

export { EXPECTED_TEST_PROJECT_ID }

/**
 * @param callerLabel A short identifier for the calling file, used only in
 *   the thrown error message so a failure is traceable to its source.
 * @param requiredHostVars The emulator host env vars this specific file
 *   actually depends on (e.g. only `FIREBASE_AUTH_EMULATOR_HOST` for a
 *   file that only touches Auth + Functions — there is no official
 *   per-service host var for the Functions emulator itself, so callers
 *   that use Functions should still list at least one other emulated
 *   service they also depend on, and this function's `GCLOUD_PROJECT`
 *   check below catches the rest).
 */
export function assertEmulatorSafety(callerLabel: string, requiredHostVars: readonly string[]): void {
  const missing = requiredHostVars.filter((name) => !process.env[name])
  if (missing.length > 0) {
    throw new Error(
      `${callerLabel}: required emulator environment variable(s) ${missing.join(', ')} not set. ` +
        'Integration tests must be run via `npm run test:integration` (which wraps them in ' +
        '`firebase emulators:exec --project demo-shree-creation`, setting these automatically) — ' +
        'never by invoking vitest directly against this file. Refusing to initialize any Firebase ' +
        'SDK or make any network request, to avoid silently falling back to Application Default ' +
        'Credentials or a real project.',
    )
  }

  // GCLOUD_PROJECT is injected by `firebase emulators:exec`/`emulators:start`
  // for every wrapped/child process regardless of which specific emulator
  // host vars a given file depends on — so this check also catches the one
  // case the host-var check alone cannot: the emulator harness is running,
  // but against the wrong project (e.g. `--project shree-creation-2e768`).
  const actualProjectId = process.env.GCLOUD_PROJECT
  if (actualProjectId && actualProjectId !== EXPECTED_TEST_PROJECT_ID) {
    throw new Error(
      `${callerLabel}: emulator environment is running against project "${actualProjectId}", but ` +
        `integration tests must run against "${EXPECTED_TEST_PROJECT_ID}". Refusing to initialize — ` +
        'this test must never run against the real Firebase project. Run via `npm run test:integration` ' +
        'unmodified, or with `--project demo-shree-creation` explicitly.',
    )
  }
}
