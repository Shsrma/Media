# MongoDB Migration Plan — Shree Creation

**Status: Run 1 in progress.** This document is the migration inventory required before any code was written, built from reading the actual current source (not assumed from prior docs), plus the resulting phased plan.

## 1. Why this exists

The project brief (MASTER IMPLEMENTATION RUN 1) requires MongoDB Atlas/MongoDB to become the **only** application database, with Firestore retired as a source of truth, Firebase Authentication retained as the identity provider, and all MongoDB access happening through trusted backend code (Cloud Functions) — the browser must never see a MongoDB credential.

## 2. Repository discovery (performed before any edit)

- Git: branch `main`, commit `5f3380c` ("Version-3") at the start of this run, with the Pre-Batch 2 emulator-hardening changes still uncommitted in the working tree (`functions/src/admin.ts`, three `tests/integration/*.ts` files, new `tests/integration/emulatorSafety.ts`, `docs/GEMINI_REVIEW_PHASE_4.md`) plus a new untracked `docs/ANTIGRAVITY_PHASE_4_UI_AUDIT.md`. All of this was preserved — nothing was discarded or overwritten.
- Read in full: `docs/PROGRESS.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/DATABASE_SCHEMA.md`, `docs/SECURITY_PLAN.md`, `docs/ROUTE_MAP.md`, `docs/GEMINI_REVIEW_PHASE_4.md`, `docs/ANTIGRAVITY_PHASE_4_UI_AUDIT.md`.
- Confirmed by reading `src/App.tsx`: the only routes that currently render anything beyond a Phase-1 placeholder are `/`, `/login`, `/register`, `/forgot-password`, `/403`, `/verify-email`, `/account` (all Phase 1 stubs per the UI audit), and the entire `/seller/*` tree (dashboard, products, categories, materials, custom-request queue — Phase 4). **There is no public storefront, no cart, no checkout, no customer-facing order/quotation/review screen, and no admin/staff/god-admin UI anywhere in the current source.**
- Confirmed role model today: `functions/src/roles.ts` → `'customer' | 'seller' | 'superAdmin'` only, stored exclusively as a Firebase Auth **custom claim**, set only by `bootstrapInitialAdmin`/`updateUserRole`. No `godAdmin`, `staff`, or `guest` concept exists yet, and no permission system beyond a 3-way role string.
- Confirmed every current Firestore dependency: `functions/src/{admin,customRequests,orders,payments,quotations,reviews,notifications,auditLog,index}.ts` all import `adminDb`/`FieldValue` from `firebase-admin/firestore`; `src/lib/repositories/*` and `src/lib/firebase-firestore.ts` are the entire client-side Firestore data-access layer; `firestore.rules`/`storage.rules` are the entire current authorization boundary for every collection in `docs/DATABASE_SCHEMA.md`.
- Confirmed the previous emulator isolation hardening (`tests/integration/emulatorSafety.ts`, the `FUNCTIONS_EMULATOR`-gated guard in `functions/src/admin.ts`) is intact and must be preserved/extended, not replaced, for MongoDB test safety too.

## 3. Migration inventory

| Area | Existing implementation (Firestore) | Required MongoDB replacement | Existing tests | Missing tests | Risk |
|---|---|---|---|---|---|
| **users / roles** | `users/{uid}` Firestore doc (display-only) + Auth custom claim `role` (`customer`\|`seller`\|`superAdmin`), set by `bootstrapInitialAdmin`/`updateUserRole` | New `users` Mongo collection, `firebaseUid` unique-indexed, authoritative `role` (`godAdmin`\|`superAdmin`\|`staff`\|`customer`) + `permissions: string[]`, looked up fresh on every sensitive backend call — **built in Run 1** | 7 integration tests (`auth-roles.test.ts`) against the old model | New Mongo-backed role tests | High — this is the authorization root for everything else |
| **God Admin bootstrap** | `bootstrapInitialAdmin` (secret-gated, one-time via `settings/bootstrap` Firestore transaction) | New Mongo-backed bootstrap using a Mongo transaction-guarded singleton doc — **built in Run 1** | Covered above | New tests | High |
| **Staff 5-seat cap** | Does not exist | Atomic Mongo count-and-insert — **built in Run 1** | None | New tests | Medium |
| **products / categories / materials** | Full CRUD, seller UI, `firestore.rules` | Not migrated this run — **left on Firestore** | 63/63 rules tests, 51/51 unit tests | — | Low today (already tested, working); becomes the first Run-2 migration target since it has no cross-collection transaction coupling |
| **customRequests / quotations / orders / orderEvents / payments / shipments** | Full server-trusted Cloud Functions + rules, no UI beyond the seller custom-request queue | Not migrated this run — **left on Firestore** | 26/26 integration tests | — | Medium — transactional (`acceptQuotation`), must not be migrated piecemeal; a dedicated Run-2 batch with a full parity test suite before any cutover, per explicit instruction "do not delete Firestore implementation files until MongoDB parity and tests are proven" |
| **reviews / notifications** | Function-trusted, rules-gated | Not migrated this run | Covered by business-flow tests | — | Medium |
| **inventory / settings / coupons / conversations / auditLogs** | Schema documented, mostly unbuilt UI | Not migrated this run | None beyond what's implicit | — | Low (least-built today) |
| **Guest storefront / cart / checkout** | Does not exist at all | New backend API + MongoDB `orders` (guest-capable) once built | None | None | Out of scope this run — Run 2 |
| **Business workflow UI (quotation editor, order workspace, admin/god-admin screens)** | Does not exist | New frontend | None | None | Out of scope this run — Run 2 |

## 4. Decision: phased cutover, not a big-bang rewrite

Per the explicit project rule *"Do not delete Firestore implementation files until MongoDB parity and tests are proven"* and *"Do not maintain Firestore and MongoDB as competing live databases"* (for any **one** collection — not a blanket ban on incremental migration), Run 1 draws the line here:

- **New in Run 1, MongoDB-authoritative from day one** (nothing to migrate — these concepts don't exist in Firestore yet): `users` (role/permission authority), the God Admin bootstrap process, the staff 5-seat cap, audit logging for role changes.
- **Unchanged in Run 1, still Firestore-authoritative**: `products`, `categories`, `materials`, `customRequests`, `quotations`, `orders`, `orderEvents`, `payments`, `shipments`, `reviews`, `notifications`. These are working, tested (89 combined rules+integration tests), and migrating them without a dedicated parity-test batch would risk silently breaking a real, functioning system for no safety benefit — the explicit instruction is to avoid exactly that. They are the first items queued for Run 2's migration batch.
- This means, honestly: **Firestore and MongoDB are both "live" during this transition window**, but never for the *same* collection at the same time — `users`/role authority moves to MongoDB completely and immediately (old Firestore `users/{uid}.roleDisplay` becomes purely a legacy display mirror, documented as such, not read by any new authorization check), while every other collection stays 100% on Firestore until its own dedicated migration. This is the "one clear source of truth per data type" principle applied per-collection, not violated by it.

## 4a. The explicit migration boundary (binding for every future change, not just Run 1)

- **Firebase Authentication owns identity.** It proves *who* a caller is (`request.auth.uid`, verified by the callable framework before any of this project's code runs) and nothing else — no role, no permission, no business data.
- **MongoDB owns application profiles, roles, permissions, and — once a given collection is migrated — its business records.** Today this means exactly the `users` collection (role/permission authority) and the `settings` singletons used for the staff-seat cap and the God Admin bootstrap guard.
- **Firestore is legacy-only during migration.** Every collection in `docs/DATABASE_SCHEMA.md` other than the new Mongo `users`/`settings` role model remains on Firestore, unchanged, until its own dedicated Run 2 migration batch gives it MongoDB parity and a passing test suite.
- **No new feature may silently write the same business record to both databases.** Concretely: `functions/scripts/seedDevData.ts` seeds Firebase Auth emulator identities and MongoDB `users` role records only — it does **not** seed products/categories/materials/custom requests/quotations/orders/payments/shipments/reviews/notifications into Firestore, even though the original Run 1 brief asked for sample catalogue/workflow data. An earlier draft of that script did seed that sample data into Firestore; it was removed specifically because those collections have no MongoDB home yet, and seeding fresh business data into the collection being retired — however small — contradicts this boundary. Generating that sample data is deferred to whichever Run 2 batch actually migrates those collections to MongoDB.
- **Do not remove old Firestore functionality until replacement parity is tested.** No Firestore-backed Cloud Function, rule, or repository was deleted, disabled, or weakened in Run 1. `tests/integration/business-flow.test.ts` and `tests/integration/custom-request-status.test.ts` still seed their own fixtures directly via `tests/integration/testAdmin.ts` (unchanged) — these are **legacy-test fixtures, isolated to those two files, with no relationship to the new Mongo seed script or the new role model**, and their continued existence is temporary: they stay exactly as they are until the collections they exercise are migrated, at which point they get replaced (not merged or shared) by a Mongo-backed equivalent test suite.

## 5. What was actually implemented in Run 1

See `docs/MIGRATION_REPORT.md` for the as-built record with exact file lists and test results.
