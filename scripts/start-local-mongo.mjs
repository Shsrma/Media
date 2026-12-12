#!/usr/bin/env node
/**
 * Starts a real local MongoDB replica-set instance for development and the
 * live integration tests in tests/mongo/*.live.test.ts.
 *
 * Run 1 tried `mongodb-memory-server` only; its downloaded `mongod.exe`
 * could not be spawned in that sandbox (`spawn UNKNOWN` / `Permission
 * denied` — a host/AppLocker-style restriction on executing a freshly
 * downloaded, unsigned binary, not a project defect). Run 2 confirmed a
 * *system-installed* MongoDB Community Server (Windows service, already
 * present on this machine) can be spawned directly and does not hit that
 * restriction. This script now prefers that path:
 *
 *   1. If a system `mongod` binary can be found (PATH, or the default
 *      Windows install dir), spawn a dedicated, disposable instance on its
 *      own port and data directory, as a single-node replica set — so
 *      transactions work. This never touches the machine-wide MongoDB
 *      Windows service (if any) or its data.
 *   2. Otherwise, fall back to `mongodb-memory-server` (works out of the
 *      box on most Linux/macOS/CI hosts; may hit the same Windows
 *      sandboxing issue Run 1 documented).
 *
 * Deliberately port-fixed so `.env.test`/a local `.env`-equivalent can
 * point at it with a stable connection string across restarts.
 */
import { execSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { MongoClient } from 'mongodb'

const PORT = Number(process.env.LOCAL_MONGO_PORT ?? 27118)
const DB_NAME = process.env.LOCAL_MONGO_DB_NAME ?? 'shree_creation_dev'
const REPL_SET = 'rs0'
const DATA_DIR = process.env.LOCAL_MONGO_DATA_DIR ?? path.join(tmpdir(), 'shree-creation-local-mongo-rs')
// Sidecar metadata file, outside DATA_DIR (so it survives DATA_DIR being
// deleted), used to detect and self-heal an orphaned mongod from a
// *previous* run of this script that was stopped in a way that bypassed
// the SIGINT/SIGTERM handlers below — e.g. a forceful/non-interactive kill
// of this script's own process (confirmed in practice: `taskkill` and a
// `kill -INT` sent from outside an attached console both left the spawned
// `mongod.exe` running with its data directory intact, since Windows has
// no native signal delivery to an unrelated process and Node only reliably
// receives SIGINT from an actual Ctrl+C in its own console). Without this,
// every such abrupt stop would leak a `mongod` process and disk space
// forever; with it, the *next* run of this script cleans up the mess the
// previous one left behind.
const META_FILE = path.join(tmpdir(), 'shree-creation-local-mongo-rs.meta.json')

function isProcessAlive(pid) {
  try {
    if (process.platform === 'win32') {
      const out = execSync(`tasklist /FI "PID eq ${pid}" /NH`, { encoding: 'utf8' })
      return out.includes(String(pid))
    }
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function killProcess(pid) {
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' })
    } else {
      process.kill(pid, 'SIGKILL')
    }
  } catch {
    // Already gone — fine.
  }
}

/**
 * Self-heals a leftover instance from a previous run that never got to run
 * its own shutdown handler. Safe to call on every startup: if there is no
 * metadata file, or the recorded pid is no longer alive, this is a no-op.
 */
function cleanUpStaleInstance() {
  if (!existsSync(META_FILE)) return
  let meta
  try {
    meta = JSON.parse(readFileSync(META_FILE, 'utf8'))
  } catch {
    rmSync(META_FILE, { force: true })
    return
  }
  if (meta?.pid && isProcessAlive(meta.pid)) {
    console.log(`Found a leftover mongod (pid ${meta.pid}) from a previous run that was not shut down cleanly — stopping it.`)
    killProcess(meta.pid)
  }
  if (meta?.dataDir) {
    rmSync(meta.dataDir, { recursive: true, force: true })
  }
  rmSync(META_FILE, { force: true })
}

function findSystemMongod() {
  if (process.env.LOCAL_MONGO_BINARY && existsSync(process.env.LOCAL_MONGO_BINARY)) {
    return process.env.LOCAL_MONGO_BINARY
  }
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\MongoDB\\Server'
    if (existsSync(base)) {
      const versions = readdirSync(base).sort().reverse()
      for (const v of versions) {
        const candidate = path.join(base, v, 'bin', 'mongod.exe')
        if (existsSync(candidate)) return candidate
      }
    }
  }
  return null
}

async function waitForListening(uri, attempts = 30) {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const client = new MongoClient(uri, { directConnection: true, serverSelectionTimeoutMS: 1000 })
      await client.connect()
      await client.close()
      return true
    } catch {
      await new Promise((r) => setTimeout(r, 500))
    }
  }
  return false
}

async function initiateReplicaSet() {
  const client = new MongoClient(`mongodb://127.0.0.1:${PORT}/admin`, {
    directConnection: true,
    serverSelectionTimeoutMS: 5000,
  })
  await client.connect()
  try {
    await client.db('admin').command({
      replSetInitiate: { _id: REPL_SET, members: [{ _id: 0, host: `127.0.0.1:${PORT}` }] },
    })
  } catch (error) {
    if (!/already initialized/i.test(error instanceof Error ? error.message : String(error))) throw error
  } finally {
    await client.close()
  }
}

async function runWithSystemMongod(binary) {
  cleanUpStaleInstance()
  mkdirSync(DATA_DIR, { recursive: true })
  const child = spawn(
    binary,
    [
      '--port',
      String(PORT),
      '--dbpath',
      DATA_DIR,
      '--replSet',
      REPL_SET,
      '--bind_ip',
      '127.0.0.1',
    ],
    { stdio: 'ignore' },
  )
  writeFileSync(META_FILE, JSON.stringify({ pid: child.pid, dataDir: DATA_DIR, port: PORT }))

  const ok = await waitForListening(`mongodb://127.0.0.1:${PORT}`)
  if (!ok) {
    killProcess(child.pid)
    rmSync(META_FILE, { force: true })
    throw new Error(`mongod did not start listening on port ${PORT} within 15s`)
  }
  await initiateReplicaSet()
  // Replica set needs a moment to elect itself primary after initiate.
  await new Promise((r) => setTimeout(r, 1500))

  const uri = `mongodb://127.0.0.1:${PORT}/${DB_NAME}?replicaSet=${REPL_SET}`
  console.log('\nLocal MongoDB (system-installed mongod, single-node replica set) is running.')
  console.log(`  MONGODB_URI=${uri}`)
  console.log(`  MONGODB_DB_NAME=${DB_NAME}`)
  console.log(`  MONGODB_TEST_URI=${uri}`)
  console.log(`  Data dir: ${DATA_DIR} (disposable — safe to delete when stopped)`)
  console.log('\nCopy the relevant line into functions/.env.local (never into .env.test). Press Ctrl+C to stop.')
  console.log(
    'If this process is ever killed non-interactively (not a Ctrl+C in this console) instead of stopped ' +
      'cleanly, the next run of `npm run db:local` will detect and clean up the leftover automatically.\n',
  )

  const shutdown = () => {
    killProcess(child.pid)
    try {
      rmSync(DATA_DIR, { recursive: true, force: true })
    } catch {
      // best-effort cleanup
    }
    rmSync(META_FILE, { force: true })
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  // Last-resort synchronous cleanup for in-process exits that don't go
  // through the handlers above (e.g. an uncaught exception reaching the
  // default handler then calling process.exit itself). Cannot help against
  // an external hard kill of this process — nothing JS-level can.
  process.on('exit', () => killProcess(child.pid))
}

async function runWithMemoryServer() {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server')
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ port: PORT }],
  })
  const uri = replSet.getUri(DB_NAME)

  console.log('\nLocal MongoDB (mongodb-memory-server, single-node replica set) is running.')
  console.log(`  MONGODB_URI=${uri}`)
  console.log(`  MONGODB_DB_NAME=${DB_NAME}`)
  console.log(`  MONGODB_TEST_URI=${uri}`)
  console.log('\nCopy these into functions/.env.local (never into .env.test). Press Ctrl+C to stop.\n')

  const shutdown = async () => {
    await replSet.stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

async function main() {
  const binary = findSystemMongod()
  if (binary) {
    console.log(`Found system mongod: ${binary}`)
    await runWithSystemMongod(binary)
    return
  }
  console.log('No system-installed mongod found; falling back to mongodb-memory-server.')
  console.log('If this fails to spawn on Windows, install MongoDB Community Server and re-run this script.')
  await runWithMemoryServer()
}

main().catch((error) => {
  console.error('Failed to start local MongoDB:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
