# Local Development — Shree Creation

Everything in this project runs against the **Firebase Emulator Suite**
during development. The real project (`shree-creation-2e768`) stays on the
**Spark (free) plan** and untouched — see docs/DEPLOYMENT_PLAN.md for the
explicit billing constraint.

## Required software

| Tool | Version used in this repo | Notes |
|---|---|---|
| Node.js | 26.x (functions target 20, see below) | `node -v` |
| npm | 11.x | ships with Node |
| Firebase CLI | 15.23.0 | `npm i -g firebase-tools`, or `npx firebase-tools` |
| Java (JDK) | 17+ (OpenJDK 25 used here) | required by the Firestore/Storage emulators |

Check what's installed:
```bash
node -v
npm -v
firebase --version
java -version
```

## Environment variables

Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
The confirmed `shree-creation-2e768` Web App config is already filled in
(see `docs/FIREBASE_SETUP.md`). **Leave `VITE_USE_FIREBASE_EMULATORS=true`**
for ordinary local development — this is what keeps the running app pointed
at the local emulators instead of the real project. `.env.local` is
git-ignored; never commit it.

## Installing dependencies

```bash
npm install
npm --prefix functions install
```

## Starting the emulators

```bash
npm run emulators
```
Starts Auth (9099), Firestore (8080), Storage (9199), Functions (5001), and
the Emulator UI (4000 — http://127.0.0.1:4000) under the local-only demo
project id `demo-shree-creation`. This is a fake project id reserved for
emulator use; it never touches `shree-creation-2e768` or any real backend.

In a second terminal, run the app:
```bash
npm run dev
```
Registering, signing in, browsing, etc. all hit the local emulators.

## Emulator data import/export

Preserve emulator state across restarts instead of starting from empty
every time:
```bash
npm run emulators:export   # starts the emulators, writes ./emulator-data on exit (Ctrl+C)
npm run emulators:import   # starts the emulators, pre-loaded from ./emulator-data
```
`emulator-data/` is git-ignored — it's local scratch state, not something to
commit.

## Running the automated test suites

| Command | What it does |
|---|---|
| `npm run lint` | ESLint across the client app |
| `npm run build` | TypeScript check + production Vite build |
| `npm run test:rules` | Firestore + Storage security rules tests, against a disposable emulator instance |
| `npm run test:integration` | Cloud Functions + end-to-end business-flow tests, against a disposable emulator instance (builds `functions/` first) |
| `npm run test:all` | All four, in order — stops at the first failure |

`test:rules` and `test:integration` each spin up their own emulator
instance via `firebase emulators:exec`, run the tests, and shut the
emulators back down automatically — nothing is left running, and nothing
ever touches `shree-creation-2e768`.

Current status (see `docs/PROGRESS.md` for the authoritative, up-to-date
count): all four steps pass — 42 rules tests, 21 integration tests (role
bootstrap/management, the real `src/lib/firebase.ts` client module, and the
full quotation → order → status → payment → review → moderation business
flow), zero lint errors, clean build.

## What each test file covers

- `tests/rules/firestore.rules.test.ts` — Firestore security rules: profile
  privacy, role immutability, price/quotation-total tampering, cross-customer
  order access, order-event immutability, review purchase-gating and
  moderation visibility.
- `tests/rules/storage.rules.test.ts` — Storage security rules: private
  custom-request attachments, catalogue upload restrictions, pending vs.
  public review photos, order production/quality-control photo ownership.
- `tests/integration/auth-roles.test.ts` — default role claim on signup, the
  one-time `bootstrapInitialAdmin` gate, admin-only `updateUserRole`.
- `tests/integration/firebase-client-init.test.ts` — the real
  `src/lib/firebase.ts` module initializes correctly and reaches the Auth
  emulator.
- `tests/integration/business-flow.test.ts` — the full server-trusted
  business flow: seller creates a quotation (server-computed cost
  breakdown) → customer accepts it (order created with a frozen snapshot) →
  seller transitions order status (immutable history) → seller records a
  payment → customer submits a review on the delivered order → the
  `onReviewCreated` trigger verifies the purchase → seller moderates
  (approves) the review → the photo is copied to the public Storage path.

## Troubleshooting

- **"Missing required environment variable" at app startup** — `.env.local`
  is missing or incomplete; copy `.env.example` again.
- **Emulator port already in use** — a previous `npm run emulators` (or
  `test:rules`/`test:integration`) didn't shut down cleanly; find and stop
  the leftover `java`/`node` process, or restart your terminal.
- **`firebase firestore:databases:list` returns a 403** (seen once while
  configuring this project) — this means no Firestore database has been
  created yet on the *real* project; irrelevant to emulator-only
  development, which never talks to the real project at all.
- **Rules tests intermittently fail with a "Null value error" in
  storage.rules** — this happened once during development here because two
  test files cleared shared emulator state concurrently; fixed by
  `fileParallelism: false` in `vitest.config.ts`. Don't remove that setting.
- **The `onReviewCreated`/`isVerifiedPurchase` check is flaky** — Firestore
  triggers run asynchronously and a cold-started Functions emulator can take
  a few seconds on the first invocation; `business-flow.test.ts` polls for
  up to ~15s rather than asserting on the first read.

## Production setup prerequisites (not done, not attempted here)

See `docs/DEPLOYMENT_PLAN.md` and `docs/FIREBASE_SETUP.md` for the full,
current list. As of this document, confirmed still pending:
- Firestore database has not been created on `shree-creation-2e768` (403 on
  a read-only check).
- Firebase Storage bucket existence not independently verified.
- Auth providers (email/password) not independently verified as enabled.
- The project remains on the **Spark (free) plan** — Blaze (required for
  Cloud Functions deployment) is explicitly **not** being enabled yet, per
  the business owner's instruction to defer billing until the application
  is complete and demonstrated.
- **No deployment of any kind has occurred.** Rules, indexes, and functions
  exist locally and are verified against emulators only.
