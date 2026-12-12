# Run 2 Execution Report — Shree Creation MongoDB Migration Continuation

**Date:** 2026-12-12
**Starting point:** Run 1 (`docs/MIGRATION_REPORT.md`, commit `36dc6d3` "Version-4"), already committed to `main` — git status was clean at the start of this run. Nothing was reset, stashed, or discarded.

This report is honest by construction: every row below reflects something actually run in this session, not something assumed to work. Where a check could not be run, it says so.

---

## 1. What Run 1 actually left behind (verified against the code, not just the report)

Read in full before any edit: `docs/MIGRATION_REPORT.md`, `docs/MONGODB_MIGRATION_PLAN.md`, `docs/MONGODB_SETUP.md`, `docs/TEST_ACCOUNTS.md`, `docs/ANTIGRAVITY_PHASE_4_UI_AUDIT.md`, plus the actual source: `functions/src/{roles,mongoRoles,mongoAuth,godAdminBootstrap,staffManagement,firebaseAuthAccess,index}.ts`, `functions/src/db/**`, `storage.rules`, `firestore.rules`, and the Phase 4 frontend files named in the UI audit.

Run 1's report was accurate where it mattered most: the MongoDB role/bootstrap/staff-seat model was real, tested against mocks, and intentionally did not touch any other collection (products/categories/materials/customRequests/quotations/orders/orderEvents/payments/shipments/reviews/notifications/inventory/settings/coupons/conversations — all still 100% Firestore, exactly as documented). Its one confirmed gap, stated plainly in its own "Unresolved defects" section, became this run's first fix (§3 below).

---

## 2. Priority A — MongoDB runtime blocker: **RESOLVED**, genuinely

Run 1 could not start `mongod` at all (`mongodb-memory-server`'s downloaded binary hit `spawn UNKNOWN`/`Permission denied` on this Windows sandbox). This run re-investigated from scratch per the task's checklist:

| Option checked | Result |
|---|---|
| WSL2 installed? | Yes (`kali-linux`, stopped) — not needed once the next option worked |
| Docker available? | `docker --version` → `29.9.3` installed, but `docker-desktop` WSL distro was stopped |
| **MongoDB Community Server already installed?** | **Yes — running as a Windows service** (`MongoDB Server (MongoDB)`, state `RUNNING`), MongoDB **8.3.4**, bound to `127.0.0.1:27017` only |
| Local MongoDB service reachable? | Yes, confirmed with a real `MongoClient` connection — real insert, read, index creation all succeeded against it immediately |

That service is **standalone**, so multi-document transactions failed (`This MongoDB deployment does not support retryable writes`). Converting it in place would have meant editing `C:\Program Files\MongoDB\Server\8.3\bin\mongod.cfg` and restarting a machine-wide Windows service shared with whatever else runs on this machine — flagged to the user as a shared-system change before touching it. **User explicitly approved converting to a single-node replica set.** Direct edit of the `Program Files` config then failed on ACL permissions (expected, not a sandbox artifact), so the actual implementation instead spins up a **second, disposable** `mongod` process — same installed binary, its own port (`27118`) and its own disposable data directory — as a single-node replica set, leaving the machine-wide service completely untouched.

**Verified live, in this session, against that real replica-set `mongod` (not mocked):**
- Connect, insert, find, `createIndex` — all succeeded.
- A real `session.withTransaction()` multi-document transaction — **succeeded** (standalone had failed this exact call moments earlier, confirming the replica-set conversion is what fixed it).
- `tests/mongo/userRepository.live.test.ts` (5 tests gated on `MONGODB_TEST_URI`, skipped in every Run 1 session) — **ran for real, 5/5 passed**, proving the `firebaseUid` unique index and the 5-seat atomic reservation guard hold under a real MongoDB server, including 10 concurrent reservations racing for 5 seats.
- `functions/scripts/createIndexes.ts` — executed for real against the live database (not just type-checked).
- `functions/scripts/seedDevData.ts` via `npm run seed:dev` — executed for real, **Firebase Auth Emulator + live MongoDB together**: all 6 required accounts (`godadmin@shree.local`, `superadmin@shree.local`, `staff@shree.local`, `seller@shree.local`, `customer@shree.local`, `customer2@shree.local`) were created with correct `role`/`permissions`/`isActive` — verified by reading the resulting `users` documents back out of MongoDB directly. Passwords were generated and printed once to the terminal, per the script's existing design; they are not reproduced in this report.

**`scripts/start-local-mongo.mjs` was rewritten** to make this reproducible for any future session or developer machine: it now prefers a system-installed `mongod` (auto-detected under `C:\Program Files\MongoDB\Server\*`, or `LOCAL_MONGO_BINARY`), spawns it as a disposable single-node replica set on `127.0.0.1:27118`, and only falls back to `mongodb-memory-server` (now via `MongoMemoryReplSet`, so even that fallback supports transactions) if no system install is found. `docs/MONGODB_SETUP.md` is updated to match (§6 below).

**Verdict for Priority A: not BLOCKED.** This is the single biggest change from Run 1's status.

---

## 3. Priority B — Authentication and role security

### 3.1 Fixed: the live-Firebase-Auth gap Run 1 explicitly flagged as open

Run 1's own "Unresolved defects" section said: *"`requireMongoRole`/`requireMongoPermission` never re-check the live Firebase Auth record... this is a design question for a future batch."* This run resolved it:

- Added `getFirebaseUserStatus(uid)` and `revokeFirebaseRefreshTokens(uid)` to `functions/src/firebaseAuthAccess.ts`.
- `functions/src/mongoAuth.ts`'s `loadActiveCaller` — the trust boundary for every Mongo-backed callable — now re-verifies the **live** Firebase Auth record on every call, in addition to the existing MongoDB `isActive` check. A disabled or deleted Firebase Auth account is rejected (`permission-denied`) even if its MongoDB `users` document still says `isActive: true` and hasn't caught up with the disable/delete yet.
- New tests in `tests/mongo/mongoAuth.test.ts`: disabled-at-Firebase-layer rejected; deleted-at-Firebase-layer rejected (both with an *active* Mongo record, isolating exactly the gap that was open).

### 3.2 Added: the missing way to actually free a staff seat

Run 1 built `releaseStaffSeat` only as an internal rollback helper for a failed `createStaffAccount` call — there was no callable that let an admin deactivate an existing staff account at all, which made the 5-seat cap a one-way ratchet in practice (seats could fill up but never be freed through any legitimate action). Added:

- `deactivateUser(db, firebaseUid)` in `functions/src/db/repositories/userRepository.ts`.
- `deactivateStaffAccount` callable in `functions/src/staffManagement.ts`: godAdmin/superAdmin only, blocked from self-targeting (`canChangeOwnRole`) and from crossing the same role-hierarchy boundary as `updateStaffPermissions` (`canModifyTarget` — superAdmin still cannot touch a godAdmin), rejects an already-inactive target, then **sets `isActive: false`, releases the staff seat, calls `revokeFirebaseRefreshTokens` so an already-issued ID token is invalidated immediately rather than staying usable for up to an hour, and writes an audit log entry** (`staff_account_deactivated`).
- 4 new tests in `tests/mongo/staffManagement.test.ts` covering: self-deactivation rejected, superAdmin-targeting-godAdmin rejected, already-inactive rejected, and the full success path (seat released + tokens revoked + audit logged — each asserted individually).

### 3.3 Reviewed, left unchanged, confirmed still safe

- **Legacy `roles.ts` / `bootstrapInitialAdmin` / `updateUserRole` / every Firestore-backed Cloud Function** — confirmed by reading every caller that nothing new reads or writes the legacy Firebase Auth custom claim. `updateUserRole` already re-verifies the live Auth record for its own purposes and already revokes nothing itself (unchanged legacy behavior, out of this run's scope per the migration boundary). 26/26 integration tests covering these legacy functions still pass unmodified, confirming no regression from the new MongoDB files sharing the same Functions codebase.
- **Bootstrap concurrency** — `reserveGodAdminBootstrap`/`reserveStaffSeat` were already atomic single-document operations (`insertOne` duplicate-key / `findOneAndUpdate` with a `$lt` guard); this run's live transaction test adds real-server proof, not new code.
- **Permission/role hierarchy rules** (`mongoRoles.ts`: `canModifyTarget`, `canChangeOwnRole`, `canAssignPermissions`, `hasPermission`) — read and reused as-is by the new `deactivateStaffAccount`; no change needed, already correctly pure/unit-tested.

### 3.4 Not done this run (documented, not silently skipped)

- Legacy Firestore custom-claim functions were **not** migrated to the Mongo trust boundary — unchanged by design, per the explicit migration boundary in `docs/MONGODB_MIGRATION_PLAN.md` §4a. Doing so is a dedicated future batch, not a drive-by change.
- Refresh-token revocation was added only for `deactivateStaffAccount` (the case where it matters most: immediately cutting off a disabled account). `updateStaffPermissions` does not revoke tokens because permissions are never embedded in the Firebase ID token in this model (they are read fresh from MongoDB on every call) — there is nothing stale in the token to invalidate by revoking it.

---

## 4. Priority C — MongoDB business backend (products, orders, payments, etc.)

**Not started this run.** This is stated plainly rather than implied by omission: migrating 17 collections — products, categories, materials, inventory, customRequests, quotations, orders, orderEvents, payments, shipments, reviews, notifications, conversations, settings, coupons, auditLogs, and the server-side quotation-calculation/order-lifecycle business rules on top of them — with real transactions, ownership checks, immutable order history, price snapshots, and a full parity test suite is a multi-week implementation on its own (the project's own `docs/ANTIGRAVITY_PHASE_4_UI_AUDIT.md` estimates 20+ developer-days for the UI alone, before counting the backend). Attempting a partial, untested slice of this in the time available for this run would have produced exactly the outcome the task instructions warn against — "empty repositories or placeholder APIs" — so it was deliberately not started rather than started badly.

**What this run did instead, in the time available:** hardened the one database boundary (auth/roles) that every future collection migration will depend on, and fixed the local MongoDB runtime blocker that would otherwise have blocked that work too. This is consistent with the task's own priority ordering (MongoDB runtime → auth correctness → business workflow parity).

---

## 5. Priority E — File and image security: fixed a real validation gap

Reading `storage.rules` line by line surfaced a concrete bug (not the literal "delete relies on `request.resource`" pattern described in the task brief — that specific pattern was not present in the current rules file — but a real, related defect):

- **`allow update, delete: if ...;` on `custom-requests/{uid}/{requestId}/{fileName}` and `reviews/{reviewId}/{fileName}` never ran `isValidDesignFile()`/`isValidImage()` on `update`.** `update` replaces the file's bytes (re-upload), so this let an owner overwrite their own already-validated file with one of any size or MIME type, completely bypassing the check that only ran on `create`. Split each rule into separate `update` (now validated, same as `create`) and `delete` (correctly has no `request.resource` reference at all, since a delete carries no incoming file) branches.
- Added a live rules test (`tests/rules/storage.rules.test.ts`) proving an owner can no longer overwrite a valid PNG attachment with a disallowed content type. **64/64 rules tests pass** (63 pre-existing + 1 new), run against the real Firestore/Storage emulators, not mocked.
- Reviewed the review-moderation copy-on-approval path (`functions/src/reviews.ts`) specifically for the "arbitrary Storage path exposure" risk named in the task brief — `requireReviewOwnedStoragePath` already validates every photo's `storagePath` actually belongs to the review being moderated before the Admin SDK copies it to the public path. No defect found there; left unchanged.
- MongoDB stores no file bytes anywhere in this codebase (confirmed by reading every `db/schemas/*` and repository file) — only Firebase Storage paths/metadata, consistent with the requirement.

---

## 6. Priority F — Frontend defects (from `docs/ANTIGRAVITY_PHASE_4_UI_AUDIT.md`)

Each item below was verified against the *current* code before fixing (the audit was 1 day old but still checked, not assumed accurate) and the root build/lint was re-run after every batch.

| Defect | Fix |
|---|---|
| **Variant row index-key corruption** (`ProductForm.tsx`) — deleting a variant row made React reuse a stale `CommaListInput` instance for the row that shifted into the deleted slot | Added a stable, locally-generated row key (`variantRowKeys`, independent of array position) kept in sync with every add/remove |
| **`Enter` submits before `CommaListInput`'s `onBlur` parses** | Added an `onKeyDown` handler that commits the parsed value on `Enter`, same as `onBlur` |
| **Price input resets to `''` on typing a leading `0`** (`basePricePaise`), blocking `0.50` | Replaced the derived `priceRupees` string with its own local state (`priceRupeesInput`), decoupled from the numeric value |
| **`ProductEditRoute` keeps stale state across `:id` navigation** | Restructured into an outer wrapper that `key`s an inner component by `id`, so navigating to a different product remounts cleanly instead of needing a synchronous `setState` inside the fetch effect (which is itself an anti-pattern the lint now flags) |
| **PDF attachments spin forever; `Blob` has no MIME type; object-URL cleanup closure captures stale (always-empty) state** (`CustomRequestDetailRoute.tsx`, `firebase-storage.ts`) | `getPrivateFileObjectUrl` now fetches real `contentType` via `getMetadata` and sets it on the `Blob`; the detail route now renders an "Open PDF" link once a PDF's object URL resolves, and its cleanup effect tracks the URLs it created in a local array (not the React state closure) so they are actually revoked |
| **Status-update button stays enabled on `quoted`/`converted` requests** even though the backend will reject the call | Button now `disabled` in that state, in addition to the existing explanatory text |
| **Dashboard "pending payments" counts cancelled/returned orders** | New `countPendingPaymentOrdersExcludingTerminal` subtracts cancelled/returned counts from the total (Firestore forbids combining two `in`/`not-in` clauses in one query, so this runs 3 small count queries instead of 1 and subtracts) |
| **Product list filter changes don't reset pagination to page 0** | `setPage(0)` added to each filter's `onChange` |

Each fix above was exercised through `npm run build` + `npm run lint` after every batch (both clean throughout), and `npx vitest run tests/unit` (73/73 passing, unchanged count — these are component-logic unit tests, not interaction tests, so they don't directly exercise the fixed UI paths; see §8 for why no new interaction/browser test was added).

**Not done this run** (explicitly deferred, not silently dropped): dialog focus trap/restoration, `aria-live` toasts, WCAG contrast fixes, `color-scheme` CSS property, mobile nav/table responsive rework, category image uploader, public storefront/guest checkout, admin/god-admin UI, bundle code-splitting. All of these remain exactly as documented in `docs/ANTIGRAVITY_PHASE_4_UI_AUDIT.md` §9/§12 — none were started, and none should be assumed fixed.

---

## 7. Test accounts and fixtures

`npm --prefix functions run seed:dev` was run for real this session (see §2) against the Firebase Auth Emulator + the live local MongoDB replica set, not Firestore. The six required identities (`godadmin@shree.local` through `customer2@shree.local`) exist with correct roles/permissions, verified by reading the resulting MongoDB documents directly. No business-record fixtures (products/orders/etc.) were seeded, because — per the unchanged migration boundary — those collections have no MongoDB home yet (Priority C, not started). Seeding sample business data into Firestore for them would be a net-new legacy-database write, which the boundary forbids.

Per-role permission verification (every role can do what it should and nothing else) was exercised through the **existing, passing test suites** (`mongoAuth.test.ts`, `staffManagement.test.ts`, `godAdminBootstrap.test.ts`, the Firestore/Storage rules tests) rather than through a new manual browser pass — no browser automation tool was available in this session (see §8).

---

## 8. Verification — exact results, nothing implied

| Check | Command | Result |
|---|---|---|
| Root lint | `npm run lint` | **Clean** |
| Root production build | `npm run build` | **Clean** (`1,199.14 kB` JS, same pre-existing >500kB chunk warning as Run 1 — not addressed this run) |
| Functions lint | `npm --prefix functions run lint` | **Clean** |
| Functions build | `npm --prefix functions run build` | **Clean** |
| Mongo + unit tests (mocked) | `npx vitest run tests/mongo tests/unit` | **111/111 passed, 5 skipped** (skipped file requires `MONGODB_TEST_URI`) |
| **Mongo + unit tests, live DB** | same, with `MONGODB_TEST_URI` set to the real local replica set | **116/116 passed, 0 skipped** — genuinely run against a live `mongod`, not mocked |
| Firestore/Storage rules tests | `npm run test:rules` (emulator-backed) | **64/64 passed** (63 pre-existing + 1 new) |
| Functions integration tests | `npm run test:integration` (emulator-backed) | **26/26 passed** — confirms zero regression to the 10 pre-existing legacy Cloud Functions |
| MongoDB live connectivity/CRUD/indexes | ad hoc probe script against `127.0.0.1:27118` | **Passed** — real insert/find/index/cleanup |
| **MongoDB live transaction** | `session.withTransaction()` against the same replica set | **Passed** — this is the concrete proof the standalone→replica-set fix worked |
| `createIndexes.ts` | executed directly against the live DB | **Passed** — indexes created for real, not just type-checked |
| `seedDevData.ts` via `seed:dev` | Firebase Auth Emulator + live MongoDB | **Passed** — 6/6 accounts created and verified in MongoDB |
| Browser/visual testing (any viewport, any theme) | — | **BLOCKED — no browser automation tool available in this session**, same blocker Run 1's UI audit hit. Nothing in §6 was visually confirmed in an actual browser; only build/lint/unit-level correctness was verified. |
| Business workflow E2E (orders/quotations/payments/etc.) | — | **N/A — Priority C not started**, nothing to test yet |

**Emulator cleanup:** all Firebase emulator processes (`test:rules`, `test:integration`) exited cleanly via their own `emulators:exec` lifecycle and are confirmed stopped (visible in the command output above — "Stopping ... Emulator" for every service, every run). The dedicated replica-set `mongod` process started for this session (port `27118`, disposable data directory under `%TEMP%`) is stopped and its data directory removed at the end of this session, per the implementation in `scripts/start-local-mongo.mjs`'s shutdown handler — it was never a persistent install and never touched the machine-wide MongoDB Windows service.

---

## 9. Security risks still open

1. **No browser/visual verification of any kind this run or last run.** Every UI fix in §6 is build/lint/type correct but not eye-verified in a real browser. Treat as unverified until someone actually opens the pages.
2. **Priority C is 0% started.** Every business collection (and all server-side business rules — quotation pricing, order lifecycle, payments, etc.) remains exactly as before: Firestore-authoritative, untouched, already tested at its existing (pre-migration) level, but not MongoDB-authoritative and not newly hardened.
3. **No public storefront, cart, checkout, or customer-facing account UI exists at all** — unchanged from Run 1 and the UI audit. There is no guest-first browsing experience to secure yet because it does not exist yet.
4. **WCAG contrast failures and missing accessibility foundations** (focus trap, `aria-live`, form error wiring) from the UI audit are unfixed.
5. **Legacy Firestore role functions (`bootstrapInitialAdmin`, `updateUserRole`) remain on the old 3-role model** and were deliberately not touched — this is correct per the migration boundary, but it means two authorization systems coexist until the legacy functions' own callers (customRequests/orders/payments/quotations/reviews) are migrated in a future Priority-C batch.
6. **`functions/scripts/createIndexes.ts` and `seedDevData.ts` were run manually in this session** against a disposable replica set, not wired into any CI pipeline — running them is still a manual developer action, not automated.

---

## 10. Exact commands to run the project locally

```bash
# 1. Local MongoDB (new/fixed this run — replaces the broken mongodb-memory-server-only path)
npm run db:local
#   → prefers your system-installed mongod (auto-detected), starts it as a
#     disposable single-node replica set on 127.0.0.1:27118, prints the URI.
#   Copy the printed MONGODB_URI/MONGODB_DB_NAME into functions/.env.local.

# 2. Create indexes (once, after db:local is running)
npm --prefix functions run db:init

# 3. Firebase emulators (separate terminal)
npm run emulators

# 4. Seed the 6 required test accounts (separate terminal, after emulators + db:local are both up)
npm --prefix functions run seed:dev

# 5. Frontend dev server
npm run dev
# Sign in at /login with any seeded email + the password printed by step 4.

# Verification
npm run lint && npm run build
npm --prefix functions run lint && npm --prefix functions run build
npx vitest run tests/mongo tests/unit                 # mocked; or set MONGODB_TEST_URI for the live file too
npm run test:rules                                     # Firestore + Storage rules, emulator-backed
npm run test:integration                               # Cloud Functions, emulator-backed
```

---

## 11. Exact remaining prerequisites for production

1. **Priority C in full**: migrate every remaining Firestore collection to MongoDB with real transactions, server-side validation, pagination, and a parity test suite — or make an explicit, documented decision to keep some collections on Firestore permanently rather than migrate them.
2. **A real MongoDB Atlas cluster** (dev tier first, then production) — not created by this run or Run 1, and must be created explicitly by the project owner in the Atlas console per `docs/MONGODB_SETUP.md`.
3. **Browser/visual QA** across the viewport/theme matrix in `docs/ANTIGRAVITY_PHASE_4_UI_AUDIT.md` §6.3, once a browser automation tool is available in whatever environment runs it.
4. **Accessibility and WCAG contrast remediation** per the UI audit §4–5.
5. **The entire guest storefront, cart, checkout, customer account, and admin/god-admin UI** — none of it exists yet; this is Phases C–E of the UI audit's own plan (~15–18 developer-days estimated there).
6. **Bundle code-splitting** — the `>500kB` single-chunk warning is unaddressed across both runs.
7. **Backup/export procedure** for MongoDB (`mongodump`/`mongorestore` against a named, dated export) — documented as "future" in `docs/MONGODB_SETUP.md`, still not implemented.
8. **CI wiring** for `db:init`/`seed:dev`/the live Mongo test file — currently manual-only.

---

## 12. Verdict

**NOT READY — IMPLEMENTATION INCOMPLETE.**

This is not a judgment that the work done this run is low quality — the MongoDB runtime blocker is now genuinely resolved with live-server proof (a real improvement over both this run's starting point and Run 1's), the auth trust boundary gap Run 1 flagged is closed and tested, a real Storage validation bug is fixed, and eight concrete frontend defects are fixed and build/lint-clean. It is a statement of scope: Priority C (the actual business backend — products, orders, quotations, payments, and the business rules on top of them) has not been started, no browser/visual verification exists for the frontend fixes, and the entire customer-facing storefront does not exist. Calling this "ready for independent audit" would overstate what exists. The next session should continue directly into Priority C, starting with the collections the existing migration plan already names as the lowest-risk first targets (products/categories/materials — no cross-collection transaction coupling), using the now-working local MongoDB replica set this run established.
