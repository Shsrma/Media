# Shree Creation (श्री क्रिएशन)

E-commerce and custom laser-cutting manufacturing platform for **Shree Creation** (Jaipur, Rajasthan, India) — covering acrylic, MDF, and sunboard cutting, nameplates, LED boards, neon signs, and custom décor.

> **Production Status:**
>
> **This repository is currently intended for local development and business-owner demonstration. It is not production-deployed or production-ready.**
>
> Production deployment, production database provisioning, billing upgrades (Firebase Blaze), and final security/browser QA are intentionally deferred.

---

## Current Version: WhatsApp Catalogue

Customers browse products and order on WhatsApp. The cart and checkout are hidden until the shop has a screen for managing orders (`VITE_ENABLE_ONLINE_CHECKOUT=true` shows them).

- **Prices:** one fixed price or a "from – to" range, editable from the seller's product list.
- **Cost price:** private, in the seller-only `productCosts` collection. Never add it to `products`, which visitors can read.
- **Custom and bulk orders (`/custom-order`):** opens WhatsApp with the request filled in.
- **Drafts (`/seller/send-draft`):** opens WhatsApp with an approval message. The seller attaches the draft picture.
- **Contact and map (`/contact`):** filled in by the shop at `/seller/shop`.

The feature list below describes the earlier plan and is partly out of date.

---

## Project Introduction

Shree Creation combines standard catalogue shopping with custom-made laser-cutting orders:

- **Intended users:**
  - **Guest:** Browse public products and categories without signing in (planned storefront UI).
  - **Customer:** Register/sign in, submit custom design requests with reference files, review/accept/reject quotations, track order manufacturing and shipping, record/view payments, and submit purchase-verified reviews.
  - **Staff (e.g., Seller Operations):** Manage products, categories, materials, custom requests, quotations, orders, production updates, shipping, and review moderation according to assigned permissions (hard cap of 5 active staff seats).
  - **Super Admin:** Full operational & staff management (cannot modify God Admin).
  - **God Admin:** Platform owner with unrestricted administrative authority, bootstrapped once via a secret-gated callable.

- **Main business workflows:**
  1. **Catalogue & Custom Templates:** Seller manages categories, open-ended materials, thickness options, dimensions, variants, pricing (stored as integer *paise*), inventory/availability, and multi-image uploads.
  2. **Custom Manufacturing (Workflow A):** Customer submits custom dimensions, material preference, and private reference files (images/PDF) → Seller reviews and issues a server-computed quotation → Customer accepts → Order is created atomically with a frozen quotation snapshot.
  3. **Production & Delivery (Workflow C):** 22-state order lifecycle (`new` → `in_production` → `quality_check` → `ready_to_ship` → `shipped` → `delivered`/`received`, plus returns/cancellation), immutable `orderEvents` timeline, and manual payment tracking (`cash`, `upi`, `bank_transfer`).
  4. **Reviews (Workflow B):** Verified-purchase reviews with private pending photos copied by a Cloud Function to a public path only upon seller approval.

---

## Feature Status (Honest Snapshot)

### Implemented and Verified (via Automated Tests / CLI)
- **Local MongoDB replica-set runner (`npm run db:local`):** Spawns a disposable single-node replica set (`rs0` on `127.0.0.1:27118`) using system-installed MongoDB (`8.x`) with `mongodb-memory-server` fallback; verified live multi-document transactions, indexes (`db:init`), and 5/5 live atomicity tests (`userRepository.live.test.ts`).
- **MongoDB role, permission & staff-seat backend (`functions/src/mongoRoles.ts`, `mongoAuth.ts`, `godAdminBootstrap.ts`, `staffManagement.ts`):**
  - 4 persisted MongoDB roles (`godAdmin`, `superAdmin`, `staff`, `customer`), 14 granular permissions, atomic 5-seat cap (`reserveStaffSeat` / `releaseStaffSeat`), live Firebase Auth disabled/deleted account re-checks, `deactivateStaffAccount` with immediate Firebase refresh-token revocation, and append-only MongoDB `auditLogs`.
  - Verified by 116/116 tests in `tests/unit` + `tests/mongo` (111 unit/mocked + 5 live MongoDB replica-set tests).
- **Legacy Firestore & Storage Security Rules (`firestore.rules`, `storage.rules`):**
  - Default-deny rules covering `users`, `categories`, `materials`, `products`, `customRequests`, `quotations`, `orders`, `orderEvents`, `payments`, `shipments`, `reviews`, `notifications`, `settings`, `coupons`, and `auditLogs`, plus isolated Storage paths (`custom-requests/`, `orders/*/production/`, `orders/*/quality-control/`, `reviews/`, `reviews-public/`, `catalogue/`, `categories/`).
  - Verified by 64/64 emulator-backed rules tests (`npm run test:rules`).
- **Legacy Firebase Cloud Functions (`functions/src/index.ts`, `quotations.ts`, `orders.ts`, `payments.ts`, `reviews.ts`, `customRequests.ts`):**
  - `onUserCreated`, `bootstrapInitialAdmin`, `updateUserRole`, `createQuotation`, `acceptQuotation`, `updateOrderStatus`, `recordPayment`, `onReviewCreated`, `moderateReview`, `updateCustomRequestStatus`.
  - Verified by 26/26 emulator-backed integration tests (`npm run test:integration`).
- **Local account seeding (`npm --prefix functions run seed:dev`):** Idempotently creates 6 test accounts in Firebase Auth Emulator + MongoDB `users`.

### Implemented, Not Fully Verified
- **Seller Workspace UI (`/seller/*`):**
  - Dashboard (`/seller`) with 8 live `getCountFromServer` stats, Product list/create/edit (`/seller/products`, `/new`, `/:id/edit`), Category CRUD + archive/restore (`/seller/categories`), Material CRUD + archive/restore (`/seller/materials`), and Custom Request queue/detail (`/seller/custom-requests`, `/:id`) calling `updateCustomRequestStatus`.
  - TypeScript build (`tsc -b && vite build`) and ESLint pass cleanly, and Phase 4 UI fixes (`CommaListInput`, `ProductImageUploader` concurrent uploads + deferred deletion, `ProductEditRoute` keying, PDF preview, object URL revocation) are in place.
  - **Not yet verified in a live browser:** Automated browser inspection was blocked because Chrome remote debugging was unavailable, and no React/DOM testing harness is installed.
- **Auth Screens (`/login`, `/register`, `/forgot-password`, `/verify-email`, `/account`):** Compile cleanly and call Firebase Auth helpers, but were not visually verified in a browser this session.
- **MongoDB Cloud Functions in Emulator Runtime:** Loaded cleanly into the Functions emulator (`bootstrapGodAdmin`, `createStaffAccount`, `updateStaffPermissions`, `deactivateStaffAccount`), but exercised only via mocked Vitest tests (`tests/mongo/*.test.ts`), not yet via end-to-end `httpsCallable` emulator integration tests.

### Partially Implemented
- **Database Migration (Firestore → MongoDB):** Only the new role/permission/staff-seat/bootstrap/audit model lives in MongoDB (`users`, `settings`, `auditLogs`). **All 17 business collections** (`products`, `categories`, `materials`, `customRequests`, `quotations`, `orders`, etc.) still reside in Firestore.
- **Auth / Route Protection Split:** `seedDevData.ts` assigns roles in MongoDB without Firebase Auth custom claims, whereas the frontend (`AuthProvider.tsx` / `ProtectedRoute.tsx`), `firestore.rules`, `storage.rules`, and `updateCustomRequestStatus` still authorize via Firebase Auth custom claims. As a result, seeded `seller@shree.local` / `superadmin@shree.local` accounts hit `/403` on `/seller` unless given legacy custom claims or migrated.
- **Category Images:** `storage.rules` (`categories/{categoryId}/{fileName}`) and `storagePaths.categoryImage` exist, but `CategoryFormDialog.tsx` has no image upload UI and stores `imageUrl: ''`.
- **Custom Requests:** Seller queue/detail UI exists, but the customer submission form (`/custom-requests/new`) does not exist yet.

### Planned / Not Yet Implemented
- Guest-first public storefront (`/`, `/products`, `/products/:slug`, `/categories/:slug`, `/about`, `/contact`).
- Cart and manual-payment checkout (`/cart`, `/checkout`).
- Customer self-service pages (`/custom-requests*`, `/quotations/:id`, `/orders*`, `/orders/:id/review/:productId`, `/notifications`).
- Seller workflow UIs for quotations (`/seller/quotations*`), orders (`/seller/orders*`), inventory (`/seller/inventory`), returns, reviews moderation, coupons, and reports.
- Admin / God Admin UI (`/admin/users`, `/admin/settings`, `/admin/audit-logs`, staff seat management).
- MongoDB migration for business collections, automated backup/restore (`mongodump`/`mongorestore`), App Check activation, rate limiting, and UI/accessibility contrast & focus-trap fixes.

---

## Technology Stack

| Layer | Technologies & Versions (Verified in `package.json` / `functions/package.json`) |
|---|---|
| **Frontend** | React `^19.3.1`, TypeScript `~6.0.3`, Vite `^8.4.0` (`8.4.2`), Tailwind CSS `^4.3.5` (`@tailwindcss/vite`), React Router `^7.18.7`, Framer Motion `^15.0.2`, Lucide React `^1.89.0`, `vite-plugin-pwa` `^2.0.0` |
| **Client Auth & SDK** | Firebase JS SDK `^13.5.0` (Auth, Firestore, Storage, Functions) |
| **Backend / Functions** | Firebase Functions v2 `^6.3.1`, `firebase-admin` `^13.0.2` (Functions) / `^14.6.0` (root test devDep), TypeScript `^5.7.2`, Node engine `"20"` |
| **Database** | MongoDB driver `^7.10.0` (role/permission authority), Cloud Firestore (transitional legacy business data) |
| **Local Tooling & Testing** | Vitest `^5.1.2`, `@firebase/rules-unit-testing` `^6.0.0`, `mongodb-memory-server` `^12.0.0`, `tsx` `^4.23.15`, ESLint `^10.15.0` |

---

## Architecture

- **Frontend (Browser):** Talks only to Firebase Authentication, Firebase Functions (`httpsCallable`), Firebase Storage, and (during the transitional phase) Firestore. **The browser never connects directly to MongoDB and never receives MongoDB credentials.**
- **Firebase Authentication:** Owns user identity (`uid`, email verification, password reset, refresh token revocation).
- **Firebase Cloud Functions:** Trusted server boundary (`asia-south1`, plus `us-central1` for `beforeUserCreated`). Authorizes sensitive operations and connects to MongoDB via `functions/src/db/connection.ts`.
- **MongoDB:** Authoritative store for `users` (roles, granular permissions, active status), `settings` (one-time God Admin bootstrap singleton & atomic 5-seat `staffQuota`), and `auditLogs` for role/staff actions.
- **Cloud Firestore (Legacy Transition):** Still stores `products`, `categories`, `materials`, `customRequests`, `quotations`, `orders`, `orderEvents`, `payments`, `shipments`, `reviews`, `notifications`, `settings`, `coupons`, and legacy `auditLogs` until Priority C migration.
- **Firebase Storage:** Stores public catalogue/category/approved-review media and private custom-request, production, QC, and pending-review files behind `storage.rules`.

```mermaid
flowchart LR
  Browser["React + Vite Frontend"] -->|Identity| Auth["Firebase Auth Emulator"]
  Browser -->|Files| Storage["Firebase Storage Emulator"]
  Browser -->|Legacy Business Data| Firestore["Firestore Emulator (Transitional)"]
  Browser -->|Trusted RPCs| Functions["Cloud Functions Emulator"]
  Functions -->|Verify Live User| Auth
  Functions -->|Roles, Staff Quota, Audit| Mongo[("Local MongoDB Replica Set")]
  Functions -->|Legacy Workflows| Firestore
  Functions -->|Copy Approved Review Photos| Storage
```

---

## Prerequisites

| Software | Version Verified | Notes |
|---|---|---|
| **Node.js** | `v26.12.1` (host) / `20` (`functions` `engines`) | Node 20+ recommended to match Functions runtime and modern Vite |
| **npm** | `11.18.0` | Ships with Node.js |
| **Java (JDK)** | OpenJDK `25.0.3` (`17+` required) | Required by Firestore and Storage emulators |
| **Firebase CLI** | `15.23.0` | Global `firebase-tools` (`npm i -g firebase-tools`) |
| **MongoDB Community Server** | `8.3.4` (recommended on Windows) | `npm run db:local` prefers a system `mongod` on a separate disposable port (`27118`) and falls back to `mongodb-memory-server` |

---

## Installation & Local Setup

### 1. Clone and install dependencies
```bash
git clone <your-repo-url>
cd Media
npm install
npm --prefix functions install
```

### 2. Configure environment variables
Copy the frontend template:
```bash
cp .env.example .env.local
```
- Keep `VITE_USE_FIREBASE_EMULATORS=true` for local work.
- For clean emulator alignment with `singleProjectMode: true` (`demo-shree-creation`), you can either run the frontend with `npx vite --mode test` (uses committed `.env.test`) or set `VITE_FIREBASE_PROJECT_ID=demo-shree-creation` in `.env.local`.

Create `functions/.secret.local` (git-ignored) with local-only emulator secrets:
```env
BOOTSTRAP_ADMIN_SECRET=test-local-bootstrap-secret
GOD_ADMIN_BOOTSTRAP_SECRET=test-local-god-admin-secret
```

Create `functions/.env.local` (git-ignored) for the Functions Emulator (after step 3 prints the URI):
```env
MONGODB_URI=mongodb://127.0.0.1:27118/shree_creation_dev?replicaSet=rs0
MONGODB_DB_NAME=shree_creation_dev
```

### 3. Start local MongoDB (Terminal 1)
```bash
npm run db:local
```
Starts a disposable single-node replica set (`rs0`) on `127.0.0.1:27118` using a temporary directory. It does **not** touch any machine-wide MongoDB service. Leave this terminal running.

### 4. Initialize MongoDB indexes (Terminal 2)
> **Important:** Standalone scripts (`db:init` and `seed:dev`) do not auto-load `functions/.env.local` — export `MONGODB_URI` and `MONGODB_DB_NAME` in your shell first.

**PowerShell:**
```powershell
$env:MONGODB_URI = "mongodb://127.0.0.1:27118/shree_creation_dev?replicaSet=rs0"
$env:MONGODB_DB_NAME = "shree_creation_dev"
npm --prefix functions run db:init
```

**macOS / Linux (bash):**
```bash
export MONGODB_URI="mongodb://127.0.0.1:27118/shree_creation_dev?replicaSet=rs0"
export MONGODB_DB_NAME="shree_creation_dev"
npm --prefix functions run db:init
```

### 5. Start Firebase Emulators (Terminal 3)
```bash
npm run emulators
```
Starts Auth (`9099`), Firestore (`8080`), Storage (`9199`), Functions (`5001`), Hosting (`5000`), and Emulator UI (`4000`, `http://127.0.0.1:4000`) for `demo-shree-creation`.

### 6. Seed local demo accounts (Terminal 2, with `MONGODB_URI` and `MONGODB_DB_NAME` set)
```bash
npm --prefix functions run seed:dev
```
Creates the 6 demo accounts in the local Auth Emulator and MongoDB `users` collection and prints each newly generated password **once** to your terminal.

### 7. Start the frontend (Terminal 4)
```bash
npm run dev
```
Or to match the `demo-shree-creation` emulator project ID cleanly without editing `.env.local`:
```bash
npx vite --mode test
```
Open the URL printed by Vite (typically `http://localhost:5173`).

---

## Environment Configuration

### Frontend Variables (`.env.example` / `.env.local` / `.env.test`)
`VITE_*` variables are bundled into browser JavaScript and must never hold private secrets.

| Variable | Emulator Mode (`.env.test`) | Local `.env.example` / Production Target |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | `test-api-key` | Public Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `localhost` | `<project>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `demo-shree-creation` | Real project ID (`shree-creation-2e768`) when deployed |
| `VITE_FIREBASE_STORAGE_BUCKET` | `demo-shree-creation.appspot.com` | `<project>.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `000000000000` | Firebase numeric sender ID |
| `VITE_FIREBASE_APP_ID` | `1:000000000000:web:0000...` | Firebase Web App ID |
| `VITE_FIREBASE_MEASUREMENT_ID` | *(optional / omitted)* | GA4 Measurement ID (disabled when `USE_EMULATORS=true`) |
| `VITE_FIREBASE_FUNCTIONS_REGION` | `asia-south1` | `asia-south1` |
| `VITE_USE_FIREBASE_EMULATORS` | `true` | `true` locally; `false` only in real deployments |
| `VITE_FIREBASE_APPCHECK_SITE_KEY` | *(blank)* | reCAPTCHA v3 App Check key (never run in emulators) |

### Backend-Only Variables (`functions/.env.local` & `functions/.secret.local`)
Never prefix these with `VITE_`.

| Variable | File | Purpose |
|---|---|---|
| `MONGODB_URI` | `functions/.env.local` | MongoDB connection string (functions emulator refuses production-looking Atlas hosts when `FUNCTIONS_EMULATOR=true`) |
| `MONGODB_DB_NAME` | `functions/.env.local` | Database name (must include `test`, `dev`, `emulator`, or `local` during emulator runs) |
| `BOOTSTRAP_ADMIN_SECRET` | `functions/.secret.local` | Legacy Firestore `superAdmin` one-time bootstrap secret |
| `GOD_ADMIN_BOOTSTRAP_SECRET` | `functions/.secret.local` | MongoDB `godAdmin` one-time bootstrap secret |

---

## Demo Accounts

Running `npm --prefix functions run seed:dev` creates six accounts in the **local Auth Emulator** and **local MongoDB** only (see [docs/TEST_ACCOUNTS.md](./docs/TEST_ACCOUNTS.md)):

| Role | Email | MongoDB Role | Assigned Permissions |
|---|---|---|---|
| God Admin | `godadmin@shree.local` | `godAdmin` | All 14 permissions |
| Super Admin | `superadmin@shree.local` | `superAdmin` | All 14 permissions |
| Staff | `staff@shree.local` | `staff` | `customers.view`, `reports.view` |
| Seller operations | `seller@shree.local` | `staff` | 10 catalogue/orders/payments/reviews permissions |
| Customer | `customer@shree.local` | `customer` | None (self-owned resources) |
| Second Customer | `customer2@shree.local` | `customer` | None (isolation testing) |

**Password handling:**
- No passwords are stored in the repository.
- On first seed, `seedDevData.ts` generates a random password per account (`Seed-<hex>!`) and prints it **once** in your terminal.
- Alternatively, set `SEED_PASSWORD_<EMAIL_WITH_UNDERSCORES>` (e.g., `SEED_PASSWORD_SELLER_SHREE_LOCAL`) in your shell before running `seed:dev`.
- Re-running `seed:dev` is idempotent and will not overwrite or re-print existing passwords.

> **Important Current Limitation:** `seed:dev` writes roles to MongoDB and leaves Firebase Auth `customClaims` empty (`null`), and does **not** seed products, categories, or custom requests. Because `/seller/*` and Firestore/Storage rules currently check legacy Firebase Auth custom claims, signing in with `seller@shree.local` will currently redirect to `/403` until the frontend/rules migrate to MongoDB or a legacy `seller` claim is granted via `bootstrapInitialAdmin` / `updateUserRole`.

---

## Available Scripts

### Root (`package.json`)
| Script | Command | Purpose |
|---|---|---|
| `dev` | `vite` | Start Vite frontend dev server |
| `build` | `tsc -b && vite build` | Type-check and build production bundle into `dist/` |
| `lint` | `eslint .` | Run ESLint across root project |
| `preview` | `vite preview` | Preview built `dist/` bundle locally |
| `emulators` | `firebase emulators:start --project demo-shree-creation` | Start Auth, Firestore, Storage, Functions, Hosting, UI emulators |
| `emulators:export` | `firebase emulators:start ... --export-on-exit=./emulator-data` | Start emulators and export data on exit |
| `emulators:import` | `firebase emulators:start ... --import=./emulator-data` | Start emulators preloaded from `./emulator-data` |
| `db:local` | `node scripts/start-local-mongo.mjs` | Start disposable local MongoDB replica set on port `27118` |
| `test:unit` | `vitest run tests/unit` | Run pure unit tests (validators, role logic, helpers) |
| `test:mongo` | `vitest run tests/mongo` | Run MongoDB tests (mocked; live file runs if `MONGODB_TEST_URI` is set) |
| `test:rules` | `firebase emulators:exec --only firestore,storage ...` | Run Firestore & Storage security rules tests against emulators |
| `test:integration` | `npm --prefix functions run build && firebase emulators:exec ...` | Run legacy Cloud Functions & client-init integration tests |
| `test:all` | `lint && build && test:unit && test:rules && test:integration` | Sequential verification pipeline (note: does not include `test:mongo`) |

### Cloud Functions (`functions/package.json`)
| Script | Command | Purpose |
|---|---|---|
| `build` | `tsc` | Compile Functions TypeScript to `functions/lib/` |
| `build:watch` | `tsc --watch` | Watch-compile Functions TypeScript |
| `lint` | `eslint src --ext .ts` | Lint `functions/src` (inherits root ESLint config) |
| `db:init` | `tsx scripts/createIndexes.ts` | Create MongoDB indexes (`users`, `auditLogs`) |
| `seed:dev` | `firebase emulators:exec --only auth ... "tsx scripts/seedDevData.ts"` | Seed 6 demo accounts in Auth Emulator + MongoDB |
| `deploy` | `firebase deploy --only functions` | Production deploy (**do not run** while on Spark plan) |

---

## Testing

| Suite | Command | Required Services |
|---|---|---|
| **Lint & Build** | `npm run lint && npm run build && npm --prefix functions run lint && npm --prefix functions run build` | None |
| **Unit Tests** | `npm run test:unit` | None |
| **MongoDB Mocked Tests** | `npm run test:mongo` | None (live test file skipped unless `MONGODB_TEST_URI` is set) |
| **MongoDB Live Replica-Set Tests** | Set `MONGODB_TEST_URI=mongodb://127.0.0.1:27118/shree_creation_userrepository_test?replicaSet=rs0` then run `npx vitest run tests/mongo/userRepository.live.test.ts` | Running `npm run db:local` |
| **Firestore & Storage Rules** | `npm run test:rules` | Java JDK + Firebase CLI (`firebase emulators:exec`) |
| **Functions Integration** | `npm run test:integration` | Java JDK + Firebase CLI (`firebase emulators:exec`) |

---

## Project Structure

```text
├── docs/                        # Architecture, schema, security, migration & audit docs
├── functions/
│   ├── scripts/                 # createIndexes.ts, seedDevData.ts
│   └── src/
│       ├── db/                  # MongoDB connection, client factory, schemas, repositories
│       ├── *.ts                 # Cloud Functions (legacy Firestore + new MongoDB auth/staff)
├── public/                      # Static assets (placeholder favicon.svg)
├── scripts/
│   └── start-local-mongo.mjs    # Disposable local MongoDB replica-set launcher
├── src/
│   ├── components/              # Layout shell, ProtectedRoute, 14 Tailwind UI primitives
│   ├── context/                 # AuthProvider, ThemeContext
│   ├── features/                # Dashboard, products, categories, materials
│   ├── hooks/                   # useAuth, useTheme, useToast
│   ├── lib/                     # Firebase init, Storage/Functions helpers, Firestore repos, validators
│   ├── routes/                  # Auth pages, SellerHome, seller/* routes
│   └── types/                   # TypeScript interfaces & canonical 22-state OrderStatus
├── tests/
│   ├── unit/                    # Pure validator, role, commaList, path & queue unit tests
│   ├── mongo/                   # Mocked MongoDB callable tests + live replica-set test
│   ├── rules/                   # Firestore & Storage rules tests
│   └── integration/             # Emulator integration tests + fail-closed safety guards
├── .env.example                 # Template for local/deployment Vite config
├── .env.test                    # Committed emulator-only Vite test config (demo-shree-creation)
├── firestore.rules              # Legacy Firestore security rules
├── firestore.indexes.json       # Firestore composite index definitions
└── storage.rules                # Firebase Storage security rules
```

---

## Known Limitations

- **Unfinished MongoDB migration:** 17 business collections and all customer/order/quotation workflows still live in Firestore; only the new role/permission/staff-seat/bootstrap model is on MongoDB.
- **Seeded accounts vs legacy UI auth:** `seedDevData.ts` creates MongoDB roles without custom claims, while the frontend (`AuthProvider.tsx`), `firestore.rules`, and `storage.rules` still check legacy custom claims, blocking seeded `seller@shree.local` from `/seller` (`/403`). Also, `seedDevData.ts` directly inserts 2 `staff` users without incrementing `settings/staffQuota` (so `createStaffAccount` sees count `0` instead of `2`), and seeds zero products/categories/requests.
- **No public storefront or customer workflows:** `/` is a Phase 1 placeholder; cart, checkout, customer custom-request form, quotation editor, order workspace, reviews UI, notifications UI, and admin/staff UI do not exist yet.
- **No browser verification performed:** Chrome DevTools MCP verification was blocked (`DevToolsActivePort` missing because Chrome remote debugging was not active), and no React component tests exist.
- **Known UI/accessibility & bundle items:** `Dialog` lacks focus trap/restoration, `ToastProvider` lacks `aria-live` and overlaps mobile bottom nav, Light-mode `--primary`/`--secondary` buttons fail WCAG AA contrast, `CategoryFormDialog` lacks image upload UI, `CustomRequestDetailRoute` lacks an input for the rejection/review `note` and errors out if the customer's `users/{uid}` doc is missing, and the production Vite bundle is `1,199.14 kB` (`367.76 kB` gzip) without route-level code splitting.
- **Node version gap:** Local host uses Node `v26.12.1` while `functions/package.json` targets Node `20` and shows an outdated `firebase-functions` warning.

---

## Troubleshooting

| Symptom | Cause & Solution |
|---|---|
| **`npm run db:local` fails to spawn `mongod`** | Install **MongoDB Community Server** (auto-detected under `C:\Program Files\MongoDB\Server\*`), or set `LOCAL_MONGO_BINARY` to your `mongod` binary path. |
| **MongoDB transaction error (`does not support retryable writes`)** | You connected to a standalone `mongod` (e.g., port `27017`) instead of `npm run db:local`'s replica-set instance (`127.0.0.1:27118/?replicaSet=rs0`). |
| **`db:init` or `seed:dev` says `MONGODB_URI` / `MONGODB_DB_NAME` is missing** | Standalone `tsx` scripts do not read `functions/.env.local`. Export both variables in your terminal before running them. |
| **Functions Emulator refuses MongoDB connection** | `connection.ts` blocks production-looking DB names when `FUNCTIONS_EMULATOR=true`. Ensure `MONGODB_DB_NAME` contains `test`, `dev`, `emulator`, or `local` and use `127.0.0.1`. |
| **Firebase Emulator fails on port conflict** | Stop lingering processes on ports `4000`, `5000`, `5001`, `8080`, `9099`, `9199`, or `27118` and retry. |
| **Seeded `seller@shree.local` gets `403 — Not allowed` on `/seller`** | `seed:dev` sets MongoDB roles only; `ProtectedRoute` still checks legacy Firebase Auth custom claims until frontend auth is migrated to MongoDB. |
| **`firestore-debug.log` warns about multiple project IDs** | Start Vite with `npx vite --mode test` (uses `.env.test` with `demo-shree-creation`) instead of `.env.local`'s `shree-creation-2e768`. |
| **Integration test throws `AssertEmulatorSafety`** | Always run integration tests via `npm run test:integration` (wrapped by `firebase emulators:exec`), never `npx vitest run tests/integration` directly. |
| **Build or lint fails after pulling changes** | Run `npm install && npm --prefix functions install`, then re-run `npm run lint && npm run build`. |

---

## Documentation Index

See [docs/](./docs) for detailed architecture, plans, and historical audit records:

- [`docs/GEMINI_INDEPENDENT_AUDIT_REPORT.md`](./docs/GEMINI_INDEPENDENT_AUDIT_REPORT.md) — Current full technical audit & demo-readiness report
- [`docs/UNCLE_DEMO_GUIDE.md`](./docs/UNCLE_DEMO_GUIDE.md) — Non-technical business-owner handover guide
- [`docs/MONGODB_MIGRATION_PLAN.md`](./docs/MONGODB_MIGRATION_PLAN.md) — Binding Firestore → MongoDB migration boundary
- [`docs/MONGODB_SETUP.md`](./docs/MONGODB_SETUP.md) — Local & Atlas MongoDB configuration guide
- [`docs/TEST_ACCOUNTS.md`](./docs/TEST_ACCOUNTS.md) — Local seeded demo identities
- [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md) & [`docs/ROUTE_MAP.md`](./docs/ROUTE_MAP.md) & [`docs/SECURITY_PLAN.md`](./docs/SECURITY_PLAN.md)
