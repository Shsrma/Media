import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Loads key=value pairs from `functions/.env.local` into `process.env` without
 * overriding variables already provided in the shell. Used by standalone CLI
 * scripts (`createIndexes.ts`, `seedDevData.ts`) because `firebase emulators:start`
 * loads `functions/.env.local` only into the Functions Emulator runtime, not into
 * standalone `tsx` invocations.
 */
export function loadFunctionsLocalEnv(): void {
  const envPath = path.resolve(__dirname, '../.env.local')
  if (!existsSync(envPath)) return

  const raw = readFileSync(envPath, 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex <= 0) continue
    const key = trimmed.slice(0, eqIndex).trim()
    let value = trimmed.slice(eqIndex + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value
    }
  }
}
