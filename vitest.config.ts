import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 60000,
    // All rules tests share one external emulator instance (same project,
    // same Firestore/Storage data) — running test files in parallel causes
    // one file's clearFirestore()/clearStorage() to wipe data mid-test for
    // another file.
    fileParallelism: false,
  },
})
