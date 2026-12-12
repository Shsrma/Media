/**
 * Idempotent, development-only seed script (project brief §8 — mandatory).
 * Creates the six required test identities: a Firebase Auth **emulator**
 * account for each (identity only — Firebase Authentication owns identity,
 * never a role) plus a matching MongoDB `users` document carrying that
 * account's role and permissions (MongoDB owns application
 * profiles/roles/permissions — see the migration boundary in
 * docs/MONGODB_MIGRATION_PLAN.md §4a).
 *
 * This script deliberately does **not** seed any business records
 * (products/categories/materials/custom requests/quotations/orders/
 * payments/shipments/reviews/notifications) into Firestore. An earlier
 * version of this script did, but per the explicit migration boundary
 * ("Firestore is legacy-only during migration" — no *new* feature may
 * write new business data into it), that was wrong: those collections'
 * Mongo schemas do not exist yet (they are a Run 2 migration-batch item,
 * per docs/MONGODB_MIGRATION_PLAN.md §3-4), so there is nowhere correct to
 * put sample catalogue/order data right now — writing it into Firestore
 * would have been net-new legacy-database writes, exactly what the
 * boundary forbids. The pre-existing Firestore fixtures used by
 * `tests/integration/business-flow.test.ts` and
 * `tests/integration/custom-request-status.test.ts` are untouched by this
 * script — they seed their own fixtures directly inline via
 * `tests/integration/testAdmin.ts`, are strictly scoped to those legacy
 * test files, and are documented as temporary in
 * docs/MONGODB_MIGRATION_PLAN.md.
 *
 * Safety (project brief §8, enforced below, in this order, before any
 * write): refuses to run unless `FIREBASE_AUTH_EMULATOR_HOST` is set AND
 * the Firebase project id is exactly `demo-shree-creation` AND the
 * MongoDB database name looks like a test/dev database — identical
 * reasoning to `tests/integration/emulatorSafety.ts` and
 * `assertSafeMongoConfigForEmulator` in `src/db/connection.ts`. Never runs
 * automatically (must be invoked explicitly: `npm run seed:dev`, itself
 * only ever run by a developer locally, never from CI/production).
 *
 * Idempotent: every Mongo write is an upsert keyed on `firebaseUid`, and
 * every Auth account lookup checks for an existing account by email first,
 * so running this script twice never creates duplicates.
 */
import { randomBytes } from 'node:crypto'
import * as admin from 'firebase-admin'
import { MongoClient } from 'mongodb'
import { PERMISSIONS, type MongoRole, type Permission } from '../src/mongoRoles'
import { countActiveStaff } from '../src/db/repositories/userRepository'
import type { Role } from '../src/roles'
import { loadFunctionsLocalEnv } from './loadLocalEnv'

loadFunctionsLocalEnv()

const REQUIRED_EMULATOR_ENV_VARS = ['FIREBASE_AUTH_EMULATOR_HOST'] as const
const EXPECTED_PROJECT_ID = 'demo-shree-creation'

function assertSafeToSeed(): void {
  const missing = REQUIRED_EMULATOR_ENV_VARS.filter((name) => !process.env[name])
  if (missing.length > 0) {
    throw new Error(
      `seedDevData.ts: required emulator environment variable(s) ${missing.join(', ')} not set. Refusing to ` +
        'seed anything outside the emulator harness. Run via `npm run seed:dev` only, with emulators running.',
    )
  }

  const projectId = process.env.GCLOUD_PROJECT
  if (projectId && projectId !== EXPECTED_PROJECT_ID) {
    throw new Error(
      `seedDevData.ts: Firebase project is "${projectId}", expected "${EXPECTED_PROJECT_ID}". Refusing to ` +
        'seed anything outside the demo project.',
    )
  }

  const mongoDbName = process.env.MONGODB_DB_NAME
  if (!mongoDbName || !/(test|dev|emulator|local)/i.test(mongoDbName)) {
    throw new Error(
      `seedDevData.ts: MONGODB_DB_NAME "${mongoDbName ?? '(unset)'}" does not look like a test/dev database. ` +
        'Refusing to seed — this script must never write to a production-looking MongoDB database.',
    )
  }
  const mongoUri = process.env.MONGODB_URI
  if (!mongoUri) {
    throw new Error('seedDevData.ts: MONGODB_URI is not set.')
  }
  if (/mongodb\.net/i.test(mongoUri) && !/-dev\.|-test\./i.test(mongoUri)) {
    throw new Error(
      'seedDevData.ts: MONGODB_URI looks like a production Atlas cluster host. Refusing to seed — use a ' +
        'local MongoDB or an explicitly named development cluster.',
    )
  }
}

interface TestAccountSpec {
  label: string
  email: string
  role: MongoRole
  /**
   * Transitional Firebase Auth emulator custom claim synced ONLY for these
   * local emulator accounts so existing Phase 4 Firestore/Storage rules and
   * `/seller` route guards work during the Priority C migration window.
   */
  legacyEmulatorClaimRole: Role
  permissions: Permission[]
}

const TEST_ACCOUNTS: TestAccountSpec[] = [
  { label: 'God Admin', email: 'godadmin@shree.local', role: 'godAdmin', legacyEmulatorClaimRole: 'superAdmin', permissions: [...PERMISSIONS] },
  { label: 'Super Admin', email: 'superadmin@shree.local', role: 'superAdmin', legacyEmulatorClaimRole: 'superAdmin', permissions: [...PERMISSIONS] },
  { label: 'Staff', email: 'staff@shree.local', role: 'staff', legacyEmulatorClaimRole: 'customer', permissions: ['customers.view', 'reports.view'] },
  {
    label: 'Seller operations',
    email: 'seller@shree.local',
    role: 'staff',
    legacyEmulatorClaimRole: 'seller',
    permissions: [
      'catalog.manage',
      'categories.manage',
      'materials.manage',
      'requests.manage',
      'quotations.manage',
      'orders.manage',
      'production.manage',
      'payments.manage',
      'shipping.manage',
      'reviews.manage',
    ],
  },
  { label: 'Customer', email: 'customer@shree.local', role: 'customer', legacyEmulatorClaimRole: 'customer', permissions: [] },
  { label: 'Second Customer', email: 'customer2@shree.local', role: 'customer', legacyEmulatorClaimRole: 'customer', permissions: [] },
]

function readOrGeneratePassword(email: string): { password: string; generated: boolean } {
  // Dedicated, ignored local file — never committed. See
  // functions/.secret.local for the equivalent pattern already used by
  // BOOTSTRAP_ADMIN_SECRET. Format: one `email=password` line per account.
  const fromFile = process.env[`SEED_PASSWORD_${email.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`]
  if (fromFile) return { password: fromFile, generated: false }
  return { password: `Seed-${randomBytes(6).toString('hex')}!`, generated: true }
}

async function ensureAuthUser(email: string, password: string): Promise<string> {
  try {
    const existing = await admin.auth().getUserByEmail(email)
    return existing.uid
  } catch {
    const created = await admin.auth().createUser({ email, password, emailVerified: true })
    return created.uid
  }
}

async function seedTestAccounts(mongoDb: import('mongodb').Db): Promise<Map<string, string>> {
  const emailToUid = new Map<string, string>()
  console.log('\n--- Seeding test accounts (local emulator only) ---')
  for (const spec of TEST_ACCOUNTS) {
    const { password, generated } = readOrGeneratePassword(spec.email)
    const uid = await ensureAuthUser(spec.email, password)
    // Sync transitional Auth emulator claim for legacy Firestore/Storage rules
    // (Auth emulator only — assertSafeToSeed verified FIREBASE_AUTH_EMULATOR_HOST).
    await admin.auth().setCustomUserClaims(uid, { role: spec.legacyEmulatorClaimRole })
    emailToUid.set(spec.email, uid)

    await mongoDb.collection('users').updateOne(
      { firebaseUid: uid },
      {
        $set: {
          firebaseUid: uid,
          email: spec.email,
          name: spec.label,
          role: spec.role,
          permissions: spec.permissions,
          isActive: true,
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    )

    console.log(`  ${spec.label.padEnd(20)} ${spec.email.padEnd(28)} role=${spec.role}${generated ? `  password=${password}` : '  (password from SEED_PASSWORD_* env)'}`)
  }
  // Keep `settings/staffQuota` synchronized with actual active staff docs so
  // the atomic 5-seat cap enforced by `createStaffAccount` stays accurate.
  const activeStaffCount = await countActiveStaff(mongoDb)
  await mongoDb
    .collection('settings')
    .updateOne({ _id: 'staffQuota' as never }, { $set: { count: activeStaffCount } }, { upsert: true })

  console.log(`  Staff quota synced: ${activeStaffCount}/5 active staff seat(s) used.`)
  console.log('These passwords are local-emulator-only and are never sent anywhere. See docs/TEST_ACCOUNTS.md.\n')
  return emailToUid
}

async function main(): Promise<void> {
  assertSafeToSeed()

  admin.initializeApp({ projectId: EXPECTED_PROJECT_ID })

  const mongoClient = new MongoClient(process.env.MONGODB_URI!)
  await mongoClient.connect()
  const mongoDb = mongoClient.db(process.env.MONGODB_DB_NAME!)

  try {
    await seedTestAccounts(mongoDb)
    console.log(
      'Seed complete (test accounts only — no business records were written to Firestore or MongoDB; ' +
        'see docs/MONGODB_MIGRATION_PLAN.md §4a). Re-running this script is safe — it will not create duplicates.',
    )
  } finally {
    await mongoClient.close()
  }
}

main().catch((error) => {
  console.error('Seed failed:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
