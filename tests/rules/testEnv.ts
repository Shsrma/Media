import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'

// Must match the --project flag used by the "test:rules" npm script — the
// Storage rules' cross-service firestore.get() calls resolve against the
// emulator's configured project, so seeding Firestore under a different
// project id here would make those lookups silently miss.
export const PROJECT_ID = 'demo-shree-creation'

export async function buildTestEnv() {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: readFileSync(resolve(__dirname, '../../storage.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 9199,
    },
  })
}
