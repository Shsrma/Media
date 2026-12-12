# Shree Creation — Independent Technical Audit & Demo-Readiness Report

**Audit Date:** 2026-12-12
**Project:** Shree Creation (`E:\A\my projects\Media\Media`)
**Scope:** Independent architecture, feature, MongoDB migration, local setup, security, test, build, and UI/browser verification audit prior to business-owner demonstration.
**Constraints Respected:** No existing uncommitted changes were overwritten or reverted; no production deployment, Spark-to-Blaze upgrade, billing change, or production database write occurred; no secrets or passwords were exposed.

---

## 1. Executive Summary

Shree Creation has a well-engineered backend test foundation and a clean Phase 4 seller-catalogue codebase, **but it is NOT READY for an end-to-end business-owner demonstration today.**

While all automated CLI suites passed during this audit—**116/116** unit + MongoDB tests (including **5/5** against a real local MongoDB replica set), **64/64** emulator-backed Firestore/Storage rules tests, and **26/26** emulator-backed Cloud Functions integration tests—the repository sits mid-migration between two incompatible authorization systems:

1. **Dual Auth Split Blocks Seeded Demo Accounts:** `npm --prefix functions run seed:dev` creates 6 local accounts (`godadmin@shree.local`, `superadmin@shree.local`, `staff@shree.local`, `seller@shree.local`, `customer@shree.local`, `customer2@shree.local`) with roles in **MongoDB** and `customClaims = null` in Firebase Auth. However, the React frontend (`AuthProvider.tsx`, `ProtectedRoute.tsx`), `firestore.rules`, `storage.rules`, and `updateCustomRequestStatus` still authorize via **Firebase Auth custom claims**. As a result, signing in as `seller@shree.local` redirects to `/403 — Not allowed`.
2. **No Seeded Sample Business Data & No Public Storefront:** `seedDevData.ts` intentionally seeds zero products, categories, materials, or custom requests, and `/` remains a Phase 1 placeholder card.
3. **Browser Verification Blocked:** Live Chrome DevTools inspection could not run because Google Chrome was not running with remote debugging enabled (`DevToolsActivePort` missing).
4. **Incomplete MongoDB Migration:** Only `users` (role/permission authority), `settings` (`godAdminBootstrap`, `staffQuota`), and role `auditLogs` live in MongoDB. All 17 business collections remain in Firestore.

---

## 2. Repository and Git State at Audit Start and Finish

- **Git branch & HEAD at start:** `main` at commit `e7ce109` (`Version-5`), clean working tree (`git status --short` returned empty).
- **Prior commits inspected:** `e7ce109 Version-5`, `36dc6d3 Version-4`, `5f3380c Version-3`, `a5d8ba3 Verison-2`, `8141bf4 Version-1`, `3dd55b6 Initial commit`.
- **Environment files observed (names/presence only, no secrets read):**
  - Present: `.env.example`, `.env.local`, `.env.test`, `functions/.secret.local` (contains `BOOTSTRAP_ADMIN_SECRET` only; `GOD_ADMIN_BOOTSTRAP_SECRET` is absent).
  - Missing: `functions/.env.local` and `functions/.env.example` do not exist on disk.
- **Files created/modified by this audit (at finish):**
  - Modified: `README.md`
  - Created: `docs/GEMINI_INDEPENDENT_AUDIT_REPORT.md`, `docs/UNCLE_DEMO_GUIDE.md`
  - No application source code, rules, dependencies, or Firebase configurations were altered.

---

## 3. Architecture Actually Found

The platform is currently a **hybrid transitional architecture**:

- **Frontend (`src/`):** React `19.3.1` + TypeScript + Vite `8.4.2` + Tailwind CSS v4. Connects directly to Firebase Auth, Firebase Storage, Firebase Functions (`httpsCallable`), and **Firestore** (via `src/lib/repositories/*`). **Never connects directly to MongoDB.**
- **Firebase Authentication:** Owns user identity (`uid`, email/password, email verification, password reset, refresh token revocation).
- **Cloud Functions (`functions/src/`):**
  - **New MongoDB-backed callables:** `bootstrapGodAdmin`, `createStaffAccount`, `updateStaffPermissions`, `deactivateStaffAccount` (using `functions/src/db/connection.ts` and `mongoAuth.ts`).
  - **Legacy Firestore-backed functions:** `onUserCreated`, `bootstrapInitialAdmin`, `updateUserRole`, `createQuotation`, `acceptQuotation`, `updateOrderStatus`, `recordPayment`, `onReviewCreated`, `moderateReview`, `updateCustomRequestStatus`.
- **MongoDB (`functions/src/db/`):** Local single-node replica set (`rs0`, `127.0.0.1:27118`) via `scripts/start-local-mongo.mjs`. Owns `users` (authoritative `role`, `permissions`, `isActive`), `settings` (`godAdminBootstrap`, `staffQuota`), and `auditLogs` for role/staff actions.
- **Firebase Storage (`storage.rules`):** Owns binary uploads (`custom-requests/`, `orders/*/production/`, `orders/*/quality-control/`, `reviews/`, `reviews-public/`, `catalogue/`, `categories/`).

### Remaining Firestore Dependencies Classified

| Component / Collection | Files | Classification | Notes |
|---|---|---|---|
| `products`, `categories`, `materials`, `inventory` | `src/lib/repositories/{products,categories,materials}.ts`, `firestore.rules` | **Unfinished migration (Transitional Legacy)** | Documented in `MONGODB_MIGRATION_PLAN.md` §4a as Priority C targets; currently 100% Firestore. |
| `customRequests`, `quotations`, `orders`, `orderEvents`, `payments`, `shipments`, `reviews`, `notifications` | `functions/src/{customRequests,quotations,orders,payments,reviews,notifications,auditLog}.ts`, `src/lib/repositories/*`, `firestore.rules` | **Unfinished migration (Transitional Legacy)** | Complete server-trusted workflows in Firestore; not yet migrated to MongoDB. |
| `users/{uid}` (Firestore), `bootstrapInitialAdmin`, `updateUserRole`, `onUserCreated`, `authHelpers.ts` | `functions/src/{index,roles,authHelpers}.ts`, `src/lib/firebase-auth.ts`, `src/context/AuthProvider.tsx` | **Intentional legacy bridge (Pending Cutover)** | Retained so Phase 4 `/seller` UI and legacy integration tests continue functioning until frontend + business collections switch to MongoDB auth. |
| `settings`, `coupons`, `conversations` | `firestore.rules`, `src/lib/repositories/{settings,coupons}.ts` | **Unfinished migration (Transitional Legacy)** | Mostly schema/repo stubs without UI. |

---

## 4. Feature-by-Feature Implementation Status

Status legend: `VERIFIED WORKING` · `IMPLEMENTED, NOT FULLY VERIFIED` · `PARTIALLY IMPLEMENTED` · `NOT IMPLEMENTED` · `BLOCKED`

### A. Authentication and Authorization
| Feature | Status | Evidence & Notes |
|---|---|---|
| Registration, Login, Email Verification, Password Reset | `IMPLEMENTED, NOT FULLY VERIFIED` | `src/lib/firebase-auth.ts` + `src/routes/{Login,Register,ForgotPassword,VerifyEmail}.tsx`; Auth Emulator `signInWithPassword` verified via script, browser UI not visually verified. |
| User Profile Management (`/account`) | `PARTIALLY IMPLEMENTED` | `src/routes/Account.tsx` is a Phase 1 stub showing email/verified/role + sign out; no address or profile editing UI. |
| God Admin Bootstrap (`bootstrapGodAdmin`) | `VERIFIED WORKING` (mocked) / `IMPLEMENTED, NOT FULLY VERIFIED` (emulator) | Atomic `reserveGodAdminBootstrap` + recovery rollback + audit log verified in `tests/mongo/godAdminBootstrap.test.ts` (7/7 mocked); not exercised via live `httpsCallable` emulator test; no frontend UI; `GOD_ADMIN_BOOTSTRAP_SECRET` missing in `functions/.secret.local`. |
| Super Admin & Staff Roles + Permissions (`createStaffAccount`, `updateStaffPermissions`) | `VERIFIED WORKING` (mocked + live repo cap) | `mongoRoles.ts` (14/14), `staffManagement.ts` (13/13 mocked), `userRepository.live.test.ts` (5/5 real MongoDB replica-set concurrency); no frontend UI or `functions-api.ts` wrapper. |
| Max 5 Active Staff Cap | `PARTIALLY IMPLEMENTED` | Enforced atomically by `reserveStaffSeat` (`findOneAndUpdate($lt: 5)`) and proven in `userRepository.live.test.ts` (10 concurrent callers → 5 granted). **Gap:** `seedDevData.ts` inserts 2 `staff` docs directly without updating `settings/staffQuota`, leaving `count` at `0`. |
| Staff Deactivation & Token Revocation (`deactivateStaffAccount`) | `VERIFIED WORKING` (mocked) | Sets `isActive: false`, calls `releaseStaffSeat`, `revokeFirebaseRefreshTokens`, and writes MongoDB `auditLogs` (`staffManagement.test.ts`). `mongoAuth.ts` also checks live `getFirebaseUserStatus`. |
| Protected Routes & Frontend Role Resolution | `PARTIALLY IMPLEMENTED` | `ProtectedRoute.tsx` + `AuthProvider.tsx` work for legacy custom claims only; fail (`/403`) for MongoDB-seeded accounts (`seller@shree.local`). |
| Guest Access | `PARTIALLY IMPLEMENTED` | Unauthenticated visitors can reach `/`, `/login`, `/register`, `/forgot-password`, `/403`, and Firestore rules permit reading `isActive == true` products/categories, but no storefront browse page exists. |
| Audit Logging | `VERIFIED WORKING` | Both MongoDB (`auditLogRepository.ts`) and legacy Firestore (`auditLog.ts`) write append-only audit logs from backend functions. |

### B. Product Catalogue
| Feature | Status | Evidence & Notes |
|---|---|---|
| Product Create / Edit / Archive / Restore / Pricing / Inventory / Dimensions / Variants / Materials / Thickness / Featured | `IMPLEMENTED, NOT FULLY VERIFIED` | `ProductList.tsx`, `ProductForm.tsx`, `ProductImageUploader.tsx`, `CommaListInput.tsx`, `pendingDeletionQueue.ts`, `productValidation.ts` (15/15 unit tests). Verified build/lint clean and unit logic tested; **browser UI not verified**. Missing `type` selector (`custom_template`), missing negative dimension & duplicate slug validation, `<a href>` reload links in empty states. |
| Search, Filters, Pagination | `IMPLEMENTED, NOT FULLY VERIFIED` | `ProductList.tsx` implements client-side search, category filter, active/archived filter (misnamed `availabilityFilter`), and `PAGE_SIZE = 10` with `setPage(0)` reset on filter change. |
| Categories CRUD & Archive Warning | `PARTIALLY IMPLEMENTED` | `CategoryManagementRoute.tsx` + `CategoryFormDialog.tsx` + `categoryValidation.ts` (4/4 unit tests). **Gap:** Category image upload UI is missing (`imageUrl: ''` hardcoded) despite `storage.rules` `categories/{id}/{file}` support; `requestArchive` lacks `try/catch`. |
| Materials CRUD & Open-Ended Thicknesses | `IMPLEMENTED, NOT FULLY VERIFIED` | `MaterialManagementRoute.tsx` + `MaterialFormDialog.tsx` + `materialValidation.ts` (6/6 unit tests). Not browser-verified. |

### C. Custom Manufacturing Workflow
| Feature | Status | Evidence & Notes |
|---|---|---|
| Custom Request Submission & Uploads (Customer UI) | `NOT IMPLEMENTED` | `customRequestsRepository.createCustomRequest`, `firestore.rules`, and `storage.rules` exist and pass rules tests, but `/custom-requests/new` UI does not exist. |
| Private Attachment Access | `IMPLEMENTED, NOT FULLY VERIFIED` | `getPrivateFileObjectUrl` reads via `getBytes` + `getMetadata` (preserving PDF `contentType`), and `CustomRequestDetailRoute.tsx` revokes created object URLs safely in cleanup. Not browser-verified. |
| Request Status Management & Seller Review | `IMPLEMENTED, NOT FULLY VERIFIED` | `CustomRequestListRoute.tsx`, `CustomRequestDetailRoute.tsx`, and `updateCustomRequestStatus` (`functions/src/customRequests.ts`). Verified in `custom-request-status.test.ts` (5/5 integration). **Gaps:** Backend `updateCustomRequestStatus` lacks a transaction and does not reject overwriting `'quoted'`/`'converted'` requests (though UI disables the button); UI lacks `note` input. |
| Quotations, Revisions, Acceptance & Conversion to Order | `VERIFIED WORKING` (Backend) / `NOT IMPLEMENTED` (UI) | `createQuotation` and `acceptQuotation` (transactional frozen snapshot) verified in `business-flow.test.ts` (11/11); zero UI screens exist. |

### D. Order Management
| Feature | Status | Evidence & Notes |
|---|---|---|
| Order Creation, Frozen Snapshots, 22-State Status Transitions, Immutable `orderEvents`, Payments, Notifications | `VERIFIED WORKING` (Backend) / `NOT IMPLEMENTED` (UI) | `acceptQuotation`, `updateOrderStatus` (Firestore transaction), `recordPayment`, and `notifications.ts` pass `business-flow.test.ts` in Firestore/Functions emulators. No MongoDB transactions or UI screens exist yet. |
| Production Workflow, Design Approval, QC, Packaging, Shipping, Delivery, Cancellation, Returns | `PARTIALLY IMPLEMENTED` / `NOT IMPLEMENTED` | `orderStatus.ts` defines all 22 statuses and `storage.rules` covers `/orders/{orderId}/production/` & `/quality-control/`; `shipments` has rules/types only; no UI or shipment/return Cloud Functions exist. |

### E. Customer Experience
| Feature | Status | Evidence & Notes |
|---|---|---|
| Guest Landing Page | `PARTIALLY IMPLEMENTED` | `src/routes/Home.tsx` renders only a Phase 1 welcome card with Sign in / Register / My account / Seller area links. |
| Product Browsing, Details, Search/Filters, Cart, Checkout, Order History, Tracking, Notifications, Contact/WhatsApp | `NOT IMPLEMENTED` | Only repositories/types/rules exist in part; zero customer-facing UI pages built. |
| Reviews (Backend Verification & Moderation Copy-on-Approval) | `VERIFIED WORKING` (Backend) / `NOT IMPLEMENTED` (UI) | `onReviewCreated` + `moderateReview` (with `requireReviewOwnedStoragePath` check) verified in `business-flow.test.ts` + `reviewPhotoPath.test.ts` (10/10); zero UI screens exist. |

### F. Seller / Admin Experience
| Feature | Status | Evidence & Notes |
|---|---|---|
| Seller Dashboard (`/seller`) | `IMPLEMENTED, NOT FULLY VERIFIED` | `SellerHome.tsx` + `useSellerDashboardStats.ts` (8 real `getCountFromServer` queries, including `countPendingPaymentOrdersExcludingTerminal`). Needs browser verification. |
| Product, Category, Material, Custom Request Screens | `IMPLEMENTED, NOT FULLY VERIFIED` | Routes exist and compile cleanly; blocked from live browser QA and unreachable by seeded `seller@shree.local` due to dual-auth split. |
| Quotations, Orders, Production, Shipping, Payments, Reviews, Customers, Staff Management, Reports/Analytics UIs | `NOT IMPLEMENTED` | No routes or components exist in `src/App.tsx`. |

---

## 5. MongoDB Migration Completion Status

- **Completed (~15% of schema surface):** Connection pooling/redaction/emulator safety (`functions/src/db/connection.ts`), `users` schema & repository (`functions/src/db/schemas/user.ts`, `userRepository.ts`), role/permission model (`mongoRoles.ts`), live auth boundary (`mongoAuth.ts` + `firebaseAuthAccess.ts`), `godAdminBootstrap.ts`, `staffManagement.ts` (`createStaffAccount`, `updateStaffPermissions`, `deactivateStaffAccount`), index script (`createIndexes.ts`), and account seed script (`seedDevData.ts`).
- **Remaining (~85%):** All 17 business collections (`products`, `categories`, `materials`, `inventory`, `customRequests`, `quotations`, `orders`, `orderEvents`, `payments`, `shipments`, `reviews`, `notifications`, `conversations`, `settings` store config, `coupons`, business `auditLogs`), plus migrating `AuthProvider` / `ProtectedRoute` / Storage authorization away from legacy Firebase Auth custom claims.

---

## 6. Firebase Integration Status

- **Firebase Auth:** Wired in `src/lib/firebase.ts` and `src/lib/firebase-auth.ts`. Emulator connection verified in `firebase-client-init.test.ts` (3/3) and live `signInWithPassword` against `127.0.0.1:9099`.
- **Cloud Functions (`functions/`):** All 14 functions load cleanly in the Functions Emulator (`onUserCreated`, `bootstrapInitialAdmin`, `updateUserRole`, `createQuotation`, `acceptQuotation`, `updateOrderStatus`, `recordPayment`, `onReviewCreated`, `moderateReview`, `updateCustomRequestStatus`, `bootstrapGodAdmin`, `createStaffAccount`, `updateStaffPermissions`, `deactivateStaffAccount`).
- **Firestore & Storage:** Rules compile and pass 64/64 emulator rules tests.
- **App Check & Analytics:** `initAppCheck()` and `initAnalytics()` exist in `src/lib/firebase.ts`, unused and disabled in emulators.
- **Spark Plan Compliance:** Project remains on Spark; nothing deployed; `firebase-debug.log` confirms emulator-only `--project demo-shree-creation` execution.

---

## 7. Local Setup Verification Results

| Step | Command Tested | Result | Findings |
|---|---|---|---|
| **Local MongoDB (`db:local`)** | `npm run db:local` (`node scripts/start-local-mongo.mjs`) | **PASSED** | Auto-detected system `C:\Program Files\MongoDB\Server\8.3\bin\mongod.exe` (`8.3.4`), started disposable single-node replica set `rs0` on `127.0.0.1:27118` with temp `%TEMP%\shree-creation-local-mongo-rs`, untouched machine-wide service, safe clean shutdown verified. |
| **Index Creation (`db:init`)** | `npm --prefix functions run db:init` | **PASSED** | Created indexes on `shree_creation_dev` (`users`, `auditLogs`). **Setup friction:** script does not auto-load `functions/.env.local`; requires `MONGODB_URI` and `MONGODB_DB_NAME` in the shell environment. |
| **Account Seeding (`seed:dev`)** | `firebase emulators:exec --only auth --project demo-shree-creation "npx --prefix functions tsx functions/scripts/seedDevData.ts"` | **PASSED (Idempotent)** | Executed twice back-to-back without duplicates. Created all 6 accounts in MongoDB `users` and Firebase Auth Emulator; all 6 authenticated via `signInWithPassword`. **Gap:** `functions/.env.local` is missing from disk, `GOD_ADMIN_BOOTSTRAP_SECRET` is missing from `functions/.secret.local`, `seedDevData.ts` does not update `settings/staffQuota`, and seeded accounts have `customClaims: null`. |
| **Emulator Isolation Guards** | `tests/integration/emulatorSafety.ts`, `testAdmin.ts`, `functions/src/admin.ts`, `.env.test` | **PASSED** | Verified fail-closed emulator guards and `.env.test` (`demo-shree-creation`) prevent accidental production writes during tests. |

---

## 8. Test Execution Results

| Suite | Command Executed | Passed | Failed | Skipped | Backing Engine | Relevant Warnings / Notes |
|---|---|---:|---:|---:|---|---|
| **Root Lint** | `npm run lint` | Clean | 0 | 0 | ESLint `10.15.0` | Zero errors or warnings |
| **Frontend Build** | `npm run build` | Clean | 0 | 0 | `tsc -b && vite build` | `1,199.14 kB` JS (`367.76 kB` gzip); Vite >500 kB chunk warning |
| **Functions Lint** | `npm --prefix functions run lint` | Clean | 0 | 0 | Root ESLint (`10.16.0`) | `functions/` has no local `eslint.config.js` or `eslint` devDep; inherits root config |
| **Functions Build** | `npm --prefix functions run build` | Clean | 0 | 0 | `tsc` `^5.7.2` | Clean |
| **Unit + Mocked MongoDB** | `npx vitest run tests/unit tests/mongo` | 111 | 0 | 5 | Node + `vi.mock` | The 5 skipped tests are `userRepository.live.test.ts` (requires `MONGODB_TEST_URI`) |
| **MongoDB Live Replica-Set** | `npx vitest run tests/mongo/userRepository.live.test.ts` (with `MONGODB_TEST_URI` -> `127.0.0.1:27118`) | 5 | 0 | 0 | **Real `mongod` 8.3.4 replica set (`rs0`)** | Proved real unique index & 10-caller concurrent 5-seat reservation |
| **Firestore & Storage Rules** | `npm run test:rules` (`BypassSandbox: true`) | 64 | 0 | 0 | **Firebase Firestore + Storage Emulators** | 50 Firestore + 14 Storage tests; sandboxed execution failed on `firebase-tools.json` `EPERM` |
| **Functions Integration** | `npm run test:integration` (`BypassSandbox: true`) | 26 | 0 | 0 | **Firebase Auth/Firestore/Storage/Functions Emulators** | Warns: ADC detected, `firebase-functions` outdated, Node 20 engine vs Node 26 host. Covers legacy 10 functions only, **not** the 4 new MongoDB callables |

**Combined verified total:** **206 tests executed and passed** (111 unit/mocked + 5 live MongoDB + 64 emulator rules + 26 emulator integration), **0 failed**, **0 skipped** when `MONGODB_TEST_URI` is provided.

---

## 9. Browser Verification Results

- **Status:** **BLOCKED**
- **Exact error observed from `browser` subagent (`chrome_devtools` MCP):**
  > `Could not connect to Chrome. Check if Chrome is running and remote debugging is enabled by going to chrome://inspect/#remote-debugging.`  
  > `ENOENT: no such file or directory, open 'C:\Users\ankur\AppData\Local\Google\Chrome\User Data\DevToolsActivePort'`
- **Impact:** None of the auth pages or 7 seller screens were visually opened, resized, or clicked in a real browser during this audit. No light/dark contrast check, mobile layout check, or runtime console inspection was possible.
- **To unblock:** Launch Google Chrome with remote debugging enabled (`chrome://inspect/#remote-debugging`) and re-run the browser verification checklist against `npm run emulators` + `npx vite --mode test`.

---

## 10. Security Findings by Severity

### HIGH
1. **MongoDB `bootstrapGodAdmin` / `staffManagement` Callables Lack Real Emulator Integration Tests & Fail-Open Risk Check**
   - **Affected files:** `tests/integration/` (absent), `tests/mongo/{godAdminBootstrap,staffManagement,mongoAuth}.test.ts`
   - **Problem:** All 4 new MongoDB callables are tested only with mocked `getDb`/`userRepository`/`firebaseAuthAccess`. No end-to-end `httpsCallable` test runs against the Functions Emulator + real MongoDB.
   - **Impact:** Serialization, `onCall` request parsing, `defineSecret('GOD_ADMIN_BOOTSTRAP_SECRET')` loading, and real MongoDB index/error handling inside the Functions runtime remain unverified end-to-end.
   - **Status:** Identified by inspection & test execution.
   - **Remediation:** Add `tests/integration/mongo-roles-live.test.ts` gated on `MONGODB_TEST_URI` exercising `bootstrapGodAdmin`, `createStaffAccount`, `updateStaffPermissions`, and `deactivateStaffAccount` through `httpsCallable`.

2. **Dual Authorization Split & Missing `staffQuota` Sync in `seedDevData.ts`**
   - **Affected files:** `functions/scripts/seedDevData.ts`, `src/context/AuthProvider.tsx`, `firestore.rules`, `storage.rules`, `functions/src/customRequests.ts`
   - **Problem:** `seedDevData.ts` writes 2 `staff` accounts directly into MongoDB `users` without calling `reserveStaffSeat`, leaving `settings/staffQuota.count` at `0` (allowing 5 additional staff seats = 7 total). Separately, MongoDB roles are completely ignored by `AuthProvider`, `firestore.rules`, `storage.rules`, and `updateCustomRequestStatus`.
   - **Impact:** Seat cap can be exceeded in dev environments initialized by `seedDevData.ts`; seeded staff/admin users cannot access seller endpoints/UI.
   - **Status:** Reproduced live (`AUTH_CHECK` showed `claims=null` while MongoDB had 2 active staff).
   - **Remediation:** Have `seedDevData.ts` sync `settings/staffQuota` (`countActiveStaff`) and complete the Priority C migration of frontend/business authorization to MongoDB-backed Cloud Functions (or temporary emulator claim sync if needed strictly for legacy demo).

### MEDIUM
3. **`updateCustomRequestStatus` Lacks Transaction and Allows Reverting `'quoted'`/`'converted'` Requests**
   - **Affected file:** `functions/src/customRequests.ts` (L31–72)
   - **Problem:** Reads `customRequests/{id}` outside a transaction, does not block transitions from `'quoted'` or `'converted'` (or no-op same-status updates), hardcodes `actorRole: 'seller'` even for `superAdmin`, and throws a raw Firestore SDK error if `requestId` contains `/`.
   - **Impact:** Direct callable invocation (or concurrent race with `createQuotation`) can revert a quoted/converted request to `'rejected'`/`'under_review'` and emit misleading audit logs.
   - **Status:** Identified by code inspection.
   - **Remediation:** Wrap in `adminDb.runTransaction`, reject `previousStatus in ['quoted', 'converted']` or `previousStatus === newStatus`, reject `/` in `requestId`, and log actual caller role.

4. **Sellers Can Bypass `updateCustomRequestStatus` via Direct Firestore Write**
   - **Affected file:** `firestore.rules` (L100)
   - **Problem:** `allow update: if isSeller() || ...` allows a seller client to mutate `status`, `quotationId`, or `customerId` directly, skipping `auditLogs` and customer `notifications`.
   - **Status:** Identified by code inspection.
   - **Remediation:** Disallow direct client mutation of `status`/`quotationId`/`customerId` once custom-request workflows migrate to Cloud Functions/MongoDB.

5. **`reviews` Customer Update Rule Omits `unchanged('orderId')` and `unchanged('productId')`**
   - **Affected file:** `firestore.rules` (L195–200)
   - **Problem:** While `moderationStatus == 'pending'` and `isVerifiedPurchase == false`, a customer can update `orderId` or `productId` on their pending review before `onReviewCreated` runs.
   - **Status:** Identified by code inspection.
   - **Remediation:** Add `&& unchanged('orderId') && unchanged('productId') && unchanged('createdAt')`.

6. **App Check & Rate Limiting Not Enabled**
   - **Affected files:** `src/lib/firebase.ts` (`initAppCheck`), `functions/src/godAdminBootstrap.ts`, `functions/src/index.ts`
   - **Problem:** No rate limiting on registration or secret-gated bootstrap endpoints (`bootstrapInitialAdmin`, `bootstrapGodAdmin`), and App Check is not initialized.
   - **Status:** Documented in `SECURITY_PLAN.md` §10 and confirmed in code.
   - **Remediation:** Enable App Check and add brute-force throttling before any public deployment.

### LOW
7. **Unvalidated Seller Catalogue Writes & `users/{uid}` Profile Updates in `firestore.rules`**
   - **Affected file:** `firestore.rules` (L53–55, L63, L68, L74)
   - **Problem:** No field allowlist on `users/{uid}` updates (owner can alter `isActive` or `createdAt`) and no bounds validation on `products`/`categories`/`materials`.
   - **Remediation:** Add `affectedKeys()` allowlist on `users` and numeric/boolean checks on catalogue collections (or retire when moved to MongoDB).

8. **Legacy Custom Claim Staleness on `updateUserRole` Demotion**
   - **Affected files:** `functions/src/index.ts` (L149–165), `src/context/AuthProvider.tsx`
   - **Problem:** Unlike `deactivateStaffAccount` (which revokes Firebase refresh tokens), legacy `updateUserRole` does not revoke tokens, leaving demoted sellers with valid Firestore/Storage claims for up to 1 hour.

### INFORMATIONAL
- `connection.ts` properly redacts `MONGODB_URI` credentials in errors and rejects production-looking DB names / Atlas URIs when `FUNCTIONS_EMULATOR === 'true'`.
- `npm audit` was not re-run online in this session; `MIGRATION_REPORT.md` recorded 4 moderate root advisories (`vite-plugin-pwa`/`workbox-build`) and 8 moderate `functions` advisories (`firebase-admin` transitive deps), 0 high/critical.

---

## 11. Build Performance and Bundle-Size Observations

- **Bundle size:** `npm run build` produced `dist/assets/index-DBYh3YD3.js` at **`1,199.14 kB` (`367.76 kB` gzip)** and `dist/assets/index-BDpb4qYW.css` at `31.70 kB` (`6.37 kB` gzip), triggering Vite's >500 kB chunk warning.
- **Cause:** Zero `React.lazy()` route splitting in `src/App.tsx`; all Firebase SDK modules, `framer-motion`, `lucide-react`, and all seller routes load in one bundle.
- **Dependency/tooling observations:**
  - `class-variance-authority` (`^0.7.1`) in root `dependencies` is unused in `src/`.
  - `functions/package.json` targets `"node": "20"` while host runs Node `v26.12.1`, and `firebase-functions` (`^6.3.1`) triggers an outdated warning in the emulator.
  - `functions/` lacks its own `eslint.config.js` / `eslint` devDependency (`npm --prefix functions run lint` relies on root ESLint).

---

## 12. Known Bugs and Incomplete Functionality

All remaining issues confirmed against the current codebase (acknowledging that Run 2 fixed `CommaListInput` Enter-submit, variant row index keys, leading-`0` price input, `ProductEditRoute` keying, PDF preview, object-URL revocation, `CustomRequestDetailRoute` disabled button on `quoted`/`converted`, `ProductList` page reset, `countPendingPaymentOrdersExcludingTerminal`, and `storage.rules` `update` validation):

1. **Seeded accounts blocked from `/seller` (`/403`)** due to MongoDB-vs-custom-claim auth mismatch.
2. **Missing category image upload UI** (`CategoryFormDialog.tsx` hardcodes `imageUrl: ''`; `sortOrder` unvalidated; `requestArchive` lacks `try/catch` and loading state).
3. **Missing `ProductForm` validations & fields:** `ProductDoc.type` (`custom_template`) cannot be edited; `dimensions` accept negative/`NaN`; `variantOptions` accept empty names/values; `slug` uniqueness unchecked; empty-state `<a href>` links cause full-page reloads; `ProductPreviewImage` `.then()` has no `.catch()`.
4. **`ProductList.tsx` `availabilityFilter`** filters `isActive` (`Active`/`Archived`) rather than `availabilityStatus` (`in_stock`/`made_to_order`/`out_of_stock`), and silently caps at 500 items.
5. **`CustomRequestDetailRoute.tsx`:** If `users/{customerId}` fails to fetch, the whole page errors out; `updateCustomRequestStatus` `note` field is not exposed in UI.
6. **UI / Accessibility defects (from `ANTIGRAVITY_PHASE_4_UI_AUDIT.md`, verified still present in code):**
   - `Dialog.tsx`: no focus trap or focus restoration.
   - `ToastProvider.tsx`: no `aria-live="polite"`, timeouts not cleared on unmount, overlaps `SellerMobileNav` on mobile.
   - `src/index.css`: Light-mode `--primary`/`--secondary` button contrast (~2.43:1 / ~2.9:1) below WCAG AA 4.5:1; missing `color-scheme` CSS property for native `<select>`.
   - `Home.tsx` & `Account.tsx`: stale `"Phase 1"` placeholder copy; `*` fallback route redirects silently to `/` instead of 404.
7. **Missing composite index (`firestore.indexes.json`):** `listProductsByCategoryPage` queries `(categoryId, isActive, createdAt desc)` while the index only has `(categoryId, isActive)`.

---

## 13. README Changes

Rewrote root [README.md](../README.md) from a 35-line Phase 0 stub into a comprehensive, evidence-based onboarding guide containing:
- Honest feature breakdown (Implemented & Verified, Implemented Not Fully Verified, Partially Implemented, Planned/Not Yet Implemented).
- Exact verified technology versions, Mermaid architecture diagram, and MongoDB-vs-Firestore transition note.
- Step-by-step installation, local MongoDB (`db:local`), shell env exports for `db:init`/`seed:dev`, emulator startup, and frontend commands (`vite --mode test` / `dev`).
- Complete environment variable reference (no secrets), demo accounts explanation (including the `/403` custom-claim caveat), scripts table, test matrix, troubleshooting table, and explicit non-production disclaimer.

---

## 14. Exact Instructions for Another Developer to Run the Demo

1. `npm install && npm --prefix functions install`
2. Copy `.env.example` to `.env.local` (keep `VITE_USE_FIREBASE_EMULATORS=true`).
3. Create `functions/.secret.local` with `BOOTSTRAP_ADMIN_SECRET` and `GOD_ADMIN_BOOTSTRAP_SECRET` (local dummy values).
4. **Terminal 1:** `npm run db:local` (starts disposable replica set on `127.0.0.1:27118`).
5. Create `functions/.env.local` with `MONGODB_URI=mongodb://127.0.0.1:27118/shree_creation_dev?replicaSet=rs0` and `MONGODB_DB_NAME=shree_creation_dev`.
6. **Terminal 2:** Export `MONGODB_URI` and `MONGODB_DB_NAME` in the shell, then run `npm --prefix functions run db:init`.
7. **Terminal 3:** `npm run emulators`.
8. **Terminal 2:** `npm --prefix functions run seed:dev` (note generated passwords printed once to terminal).
9. **Terminal 4:** `npx vite --mode test` (aligns `projectId` to `demo-shree-creation`) and open `http://localhost:5173`.

---

## 15. Recommended Next Development Tasks

1. **Unblock Demo Auth & Seed Data (Immediate):** Decide whether the frontend will read MongoDB roles via a callable/profile endpoint (`getMyProfile`) + migrate business routes to Cloud Functions, or temporarily align emulator seeding for demo; seed sample categories, materials, products, and custom requests once their target MongoDB schemas exist; fix `seedDevData.ts` to sync `settings/staffQuota`.
2. **Execute Priority C (MongoDB Business Migration):** Migrate `categories`, `materials`, and `products` first, followed by transactional `customRequests`/`quotations`/`orders`/`payments`, with live replica-set parity tests and `httpsCallable` emulator tests for `bootstrapGodAdmin`/`staffManagement`.
3. **Build Customer Storefront & Remaining Seller/Admin UI:** Guest catalogue browse (`/` + `/products`), custom request submission (`/custom-requests/new`), cart/checkout, quotation editor, order workspace, and admin/staff seat UI.
4. **Run Browser QA & Fix A11y/UI Polish:** Connect Chrome DevTools (`chrome://inspect/#remote-debugging`), verify light/dark themes and mobile/desktop viewports, fix WCAG AA contrast, `Dialog` focus trap, `ToastProvider` `aria-live`/positioning, category image uploader, and add `React.lazy()` code splitting.

---

## 16. Final Demo-Readiness Verdict

### **NOT READY**

While the backend architecture, local MongoDB replica-set runner, security rules, and automated test suites (**206/206 passed**) are solid, the application is **not ready for a live business-owner demonstration**:
1. Signing in with the seeded `seller@shree.local` / `superadmin@shree.local` / `godadmin@shree.local` accounts results in `403 — Not allowed` on `/seller` due to the MongoDB-vs-custom-claim auth split.
2. There is no public storefront (`/`) or customer workflow UI to demonstrate, and zero sample products/categories/requests are seeded.
3. Live browser verification remains **BLOCKED** and unperformed.
