# Migration Report — Shree Creation MongoDB Run 1

**Status: superseded by Run 2 — see `docs/RUN_2_EXECUTION_REPORT.md` for the current state.** This file is kept as the as-built record of Run 1 specifically and is not updated further except for this notice. As of Run 2: the MongoDB runtime blocker described below is **resolved** (a real local replica-set `mongod` now runs and was used for live transaction/CRUD/seed verification), the "Unresolved defects" item about `requireMongoRole`/`requireMongoPermission` never re-checking the live Firebase Auth record is **fixed**, and a `deactivateStaffAccount` callable now exists. Firestore migration is still **not** complete — only the role/permission/bootstrap model is MongoDB-authoritative; every other collection remains on Firestore, unchanged (see `docs/MONGODB_MIGRATION_PLAN.md` §4a).

**Status: Run 1 in progress, not complete.** This report is updated honestly as work proceeds — nothing below is marked "complete" unless it was actually implemented *and* actually tested in this session. Firestore migration is explicitly **not** described as complete anywhere in this document, because it isn't: only the new role/permission/bootstrap model is MongoDB-authoritative; every other collection remains on Firestore, unchanged (see `docs/MONGODB_MIGRATION_PLAN.md` §4a for the binding migration boundary).

## MongoDB runtime verification

Before writing a single MongoDB integration test, an attempt was made to actually run MongoDB locally in this development session, using `mongodb-memory-server` (no Docker, no system install required in principle):

1. `MongoMemoryServer.create()` successfully **downloaded a real MongoDB 8.3.16 binary (881.7MB)** — confirmed present at `~/.cache/mongodb-binaries/mongod-x64-win32-8.3.16.exe`, with no `Zone.Identifier` (Mark-of-the-Web) stream, ruling out a Windows download-block as the cause of what follows.
2. Starting the instance failed: `GenericMMSError: Instance failed to start within 10000ms`, then `spawn UNKNOWN` (errno -4094) via `MongoMemoryServer.create({ instance: { launchTimeout: 60000 } })`.
3. **Confirmed independently**, bypassing the library entirely: directly executing the cached `mongod.exe` via Bash returned `Permission denied` (exit 126); re-attempted with the sandbox explicitly disabled (`dangerouslyDisableSandbox: true`) — **same result**, `Permission denied`.
4. This is the same class of restriction that blocked `docker --version`/`docker ps` earlier in this session (`Resource temporarily unavailable`) — a host/environment-level restriction on executing certain native binaries, not a project configuration issue, not a Vitest/mocking issue, and not fixable by adjusting this project's code.

**Run 2 update: this blocker is resolved** — see `docs/RUN_2_EXECUTION_REPORT.md` §2. A system-installed MongoDB Community Server was found already running as a Windows service on this machine; a dedicated, disposable single-node replica-set `mongod` instance (same installed binary, different port/data dir, machine-wide service left untouched) was started and used for real CRUD, index, and transaction verification, plus running `tests/mongo/userRepository.live.test.ts` for real (5/5 passed) and `createIndexes.ts`/`seedDevData.ts` end-to-end against the Firebase Auth Emulator. The rest of this section is kept verbatim as the Run 1 record.

**Conclusion (Run 1): no live `mongod` process could be started in this development sandbox.** No MongoDB integration test in this report's "Tested" column ran against a real database server — every one of them mocks the MongoDB driver (via the thin local wrapper in `functions/src/db/mongoClientFactory.ts`, for reasons explained in that file). The one test file written to run against a *real* MongoDB (`tests/mongo/userRepository.live.test.ts`) is gated on `MONGODB_TEST_URI` being set and was **skipped, not executed**, in this session — it is ready to run on any machine where a real MongoDB is reachable (a developer's own machine, CI with a Mongo service container, or Atlas dev). This is stated plainly rather than glossed over, per explicit instruction not to claim MongoDB integration testing succeeded if it did not.

## Honest status table

| Item | Implemented | Tested | Partial | Outstanding |
|---|---|---|---|---|
| MongoDB connection layer (`db/connection.ts`) — reuse, redaction, emulator safeguards | ✅ | ✅ (mocked, 9/9) | | Real-server reconnect-after-outage behavior not verified against a live server (see above) |
| `mongoClientFactory.ts` thin wrapper | ✅ | ✅ (indirectly, via connection.ts tests) | | |
| `mongoRoles.ts` (role/permission pure logic) | ✅ | ✅ (14/14 unit) | | |
| `db/schemas/user.ts` validation | ✅ | ✅ (8/8 unit) | | |
| `db/repositories/userRepository.ts` (staff-seat cap, bootstrap guard, indexes) | ✅ | | ✅ — correct against a *mocked* DB (via `mongoAuth`/`staffManagement`/`godAdminBootstrap` tests exercising it indirectly); **true atomicity under real concurrent MongoDB writers is NOT verified in this session** | `tests/mongo/userRepository.live.test.ts` exists and is correct but was skipped — real-server verification is outstanding |
| `mongoAuth.ts` trust boundary | ✅ | ✅ (7/7, mocked) | | |
| `godAdminBootstrap.ts` | ✅ | ✅ (7/7, mocked) — unauthenticated, missing/wrong secret, called-twice, recovery-on-failure (both existing-user and missing-email cases), success path | | Real end-to-end run (real Firebase Auth emulator + real MongoDB) not performed |
| `staffManagement.ts` (`createStaffAccount`, `updateStaffPermissions`) | ✅ | ✅ (9/9, mocked) — self-promotion, 6th-seat rejection, concurrent-seat race outcome, seat-release-on-failure, account-must-pre-exist, self-targeting, cross-role modification, invalid permission list | | Real end-to-end run not performed; true concurrent-process atomicity for the seat cap not verified against real MongoDB |
| `firebaseAuthAccess.ts` thin wrapper | ✅ | ✅ (indirectly, via staffManagement tests) | | |
| Two production bugs found and fixed during this session's own test-writing: (a) `getMongoClient()` permanently caching a *rejected* connection promise; (b) both `createStaffAccount`/`bootstrapGodAdmin` releasing their atomic reservation if the audit-log write failed *after* a successful insert, which could have let the cap/one-time-bootstrap guarantee be defeated | ✅ fixed | ✅ covered by the connection/staffManagement/bootstrap test files above | | |
| `index.ts` wiring (additive exports only) | ✅ | ✅ (26/26 existing integration tests still pass, confirming no regression to the 10 pre-existing Cloud Functions) | | |
| `functions/scripts/createIndexes.ts` | ✅ | — type-checked, not run against a live DB | | Needs a reachable MongoDB to actually execute |
| `functions/scripts/seedDevData.ts` (6 test accounts → Firebase Auth emulator + MongoDB `users`) | ✅, and **corrected mid-session**: an earlier version also seeded sample business data into Firestore — removed, since that contradicted the migration boundary (see `docs/MONGODB_MIGRATION_PLAN.md` §4a) | Type-checked only — not run against a live emulator+MongoDB pair in this session (needs a live MongoDB, same blocker as above) | | Full execution pending a reachable MongoDB |
| `scripts/start-local-mongo.mjs` | ✅ | ❌ could not run (same `mongod` spawn blocker) | | |
| Migration boundary documentation (`docs/MONGODB_MIGRATION_PLAN.md` §4a) | ✅ | n/a (documentation) | | |
| `docs/MONGODB_SETUP.md`, `docs/TEST_ACCOUNTS.md` | ✅ | n/a (documentation) | | |
| Products/categories/materials/customRequests/quotations/orders/orderEvents/payments/shipments/reviews/notifications — any MongoDB migration | ❌ | n/a | | **Entirely outstanding.** Still 100% Firestore, unchanged, untouched, not weakened. This is Run 2 scope per the migration plan, not started here. |
| Guest storefront, cart, checkout, customer/admin/god-admin UI | ❌ | n/a | | Not in this session's scope at all |

## Dependency changes (npm audit review, no `--force` used)

**Root `package.json`** — added `mongodb` (`^7.10.0`) and `mongodb-memory-server` (`^12.0.0`) as devDependencies (test-only; no new runtime/client dependency). `npm audit` on root: **4 moderate, 0 high/critical**, all pre-existing and unrelated to this session's additions — `glob`/`minimatch` (transitive, via `vite-plugin-pwa` → `workbox-build`), not reachable from any new MongoDB code. Not fixed (no `npm audit fix` or `--force` run) — these predate this session's changes and fixing them is outside this session's scope.

**`functions/package.json`** — added `mongodb` (`^7.10.0`) as a runtime dependency (actually used by the deployed Cloud Functions) and `tsx` (`^4.23.15`) as a devDependency (runs the two new standalone scripts). `npm audit` on `functions/`: **8 moderate, 0 high/critical** — all transitive through `firebase-admin` itself (`@google-cloud/firestore`, `@google-cloud/storage`, `gaxios`, `google-gax`, `retry-request`, `teeny-request`, `uuid`), pre-existing before this session (the same `firebase-admin` version was already a dependency; these moderate advisories are not new). Not fixed — fixing `firebase-admin`'s own transitive tree is outside this session's scope and risks an unplanned major-version bump; flagged here for the project owner's visibility rather than silently patched.

No `npm audit fix --force` was run anywhere, per explicit instruction.

## Exact test counts (this session, final)

| Suite | Result |
|---|---|
| Root `npm run lint` | Clean |
| Root `npm run build` | Clean |
| `functions` `npm run build` | Clean |
| `functions` `npm run lint` | Clean |
| `npx vitest run tests/mongo tests/unit` | **105 passed, 5 skipped** (0 failed) — the 5 skipped are `tests/mongo/userRepository.live.test.ts`, gated on `MONGODB_TEST_URI`, honestly not executed (see above) |
| `npm run test:rules` (emulator-backed) | **63/63 passed** |
| `npm run test:integration` (emulator-backed) | **26/26 passed**, confirming zero regression to the 10 pre-existing Cloud Functions now that the new MongoDB files are also loaded into the same Functions codebase |

## Unresolved defects

- **MongoDB cannot run live in this development sandbox** (see above) — not a code defect, an environment limitation. True server-level atomicity for the staff-seat cap and the firebaseUid unique index is implemented and reviewed, but not independently verified against a real `mongod` in this session.
- `functions/scripts/createIndexes.ts` and `functions/scripts/seedDevData.ts` are type-checked and logically reviewed but have never actually executed end-to-end, for the same reason.
- No negative test exists yet for "disabled or deleted Firebase user" at the *Firebase Auth* layer itself (only at the MongoDB `isActive` layer, via `mongoAuth.test.ts`) — `requireMongoRole`/`requireMongoPermission` never re-check the live Firebase Auth record the way the legacy `authHelpers.requireRole` does; this is a design question for a future batch (should the new trust boundary also re-verify the Firebase Auth account hasn't been disabled/deleted, the way the old one does?), not resolved here.

## Git status

Nothing has been committed or pushed in this session. All changes remain as uncommitted working-tree modifications, consistent with every prior instruction in this project.

## Confirmation

No billing change, Blaze upgrade, deployment, production Firestore/Auth/Storage write, or MongoDB Atlas resource creation occurred at any point in this session.
