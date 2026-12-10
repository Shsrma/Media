# Firebase Setup — Shree Creation

This is the step-by-step companion to `docs/DEPLOYMENT_PLAN.md`. It covers two
separate paths:

- **Path A — Emulator-only local development.** No real Firebase project is
  needed. This is the default for day-to-day feature work.
- **Path B — A real Firebase project** (staging or production), for whenever
  work needs to run against the real backend or be deployed.

No credentials for either path have been invented in this repository — every
value below is either a documented dummy (safe, emulator-only) or something
*you* must obtain from the Firebase console.

> **Billing constraint (Phase 3, explicit owner instruction):** the real
> project (`shree-creation-2e768`) must stay on the **Spark (free) plan**
> during development. Blaze is required to deploy Cloud Functions, but
> deployment is **not** happening in this phase anyway — see §7 and
> `docs/DEPLOYMENT_PLAN.md`. Every automated test in this repo runs against
> the Emulator Suite under the separate `demo-shree-creation` demo project
> id, which requires no billing plan at all.

## 0. Prerequisites

- Node.js 20+ (this repo was built against Node 26; Cloud Functions target
  Node 20 — see §7's version note).
- Firebase CLI (`npm i -g firebase-tools`, or use `npx firebase-tools`). This
  machine already has `firebase-tools 15.23.0` installed globally.
- A JDK (the Firebase Emulator Suite's Firestore/Storage emulators run on the
  JVM). This machine already has OpenJDK 25 installed.
- `firebase login` once, interactively, before anything that talks to a real
  project (not needed for emulator-only work).

## Path A — Emulator-only local development (no real project required)

1. Install dependencies:
   ```bash
   npm install
   npm --prefix functions install
   ```
2. Copy `.env.example` to `.env.local` and use these **dummy** values — the
   emulators don't validate most of them, they only need to exist:
   ```
   VITE_FIREBASE_API_KEY=test-api-key
   VITE_FIREBASE_AUTH_DOMAIN=localhost
   VITE_FIREBASE_PROJECT_ID=demo-shree-creation
   VITE_FIREBASE_STORAGE_BUCKET=demo-shree-creation.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=000000000000
   VITE_FIREBASE_APP_ID=1:000000000000:web:0000000000000000000000
   VITE_FIREBASE_FUNCTIONS_REGION=asia-south1
   VITE_USE_FIREBASE_EMULATORS=true
   ```
   The project id `demo-shree-creation` is special: any Firebase project id
   starting with `demo-` is treated by the tooling as a local-only "demo"
   project — the emulators accept it with no real GCP project behind it, and
   nothing can accidentally reach production with these values.
3. Create `functions/.secret.local` (git-ignored) with a throwaway value for
   local testing of the bootstrap function:
   ```
   BOOTSTRAP_ADMIN_SECRET="test-local-bootstrap-secret"
   ```
   This is **not** the production secret — see §6 for that.
4. Start the emulators:
   ```bash
   npm run emulators
   ```
   This opens the Emulator UI at http://127.0.0.1:4000 (Auth, Firestore,
   Storage, Functions all visible/inspectable there).
5. In another terminal, run the app:
   ```bash
   npm run dev
   ```
   With `VITE_USE_FIREBASE_EMULATORS=true`, `src/lib/firebase.ts` connects
   every client SDK to the local emulators automatically — registering a
   customer, signing in, etc. all work against local-only fake data.
6. Run the automated checks any time:
   ```bash
   npm run test:rules          # Firestore + Storage security rules (42 tests)
   npm run test:integration    # Cloud Functions + business-flow (21 tests)
   npm run test:all            # lint + build + both of the above, in order
   ```
7. To keep emulator data between restarts instead of starting empty each
   time:
   ```bash
   npm run emulators:export   # start emulators, write ./emulator-data on exit
   npm run emulators:import   # start emulators, pre-loaded from ./emulator-data
   ```
   `emulator-data/` is git-ignored.

This repository's actual `.env.local` currently uses the **real, confirmed**
`shree-creation-2e768` web config (not the dummy values above) together
with `VITE_USE_FIREBASE_EMULATORS=true` — both work equally well for local
development, since every `connect*Emulator()` call routes the SDK to
`127.0.0.1` regardless of which project id the client config declares (this
is exactly what `tests/integration/firebase-client-init.test.ts` exists to
prove). Use the dummy values above only if you don't have the real config
to hand.

## Path B — a real Firebase project (staging or production)

### 1. The project (already created — do not create another one)

The real Firebase project for this app already exists and must be reused,
not recreated:

| Field | Value |
|---|---|
| Project name | Shree-creation |
| Project ID | `shree-creation-2e768` |
| Project number | `405890100926` |
| Auth domain | `shree-creation-2e768.firebaseapp.com` |
| Storage bucket | `shree-creation-2e768.firebasestorage.app` |
| Web app ID | `1:405890100926:web:309abba983fff7afe9f8ef` |
| Measurement ID | `G-BN0VVF1MFX` |

The full Web App client config (all six values above plus `apiKey`) has been
confirmed and is pre-filled in `.env.example` — see §2.

`.firebaserc` (git-ignored, already present locally) maps `default` and
`staging` to this project id. There is currently no separate production
project — see `docs/DEPLOYMENT_PLAN.md` §1.

✅ **CLI access gap — resolved.** The CLI is now logged in as
`ankur.sharma2003sep20@gmail.com` (the account with real access to this
project), confirmed by:
- `firebase login:list` → `Logged in as ankur.sharma2003sep20@gmail.com`
- `firebase projects:list` → shows `Shree-creation` /
  `shree-creation-2e768 (current)` / `405890100926` alongside two unrelated
  projects on the same account
- `firebase use shree-creation-2e768` → `Now using project
  shree-creation-2e768` (an explicit selection, not just `.firebaserc` being
  echoed)
- `firebase use` → `shree-creation-2e768`
- `firebase apps:list` → shows the registered Web app `Shree Creation Web`,
  App ID `1:405890100926:web:309abba983fff7afe9f8ef`, matching
  `.env.local`/`.env.example` exactly.

The previous blocker (CLI logged into `ankur.sharma2003920@gmail.com`, which
could not see this project at all) is gone. `.firebaserc`'s `default` was
already correct and was not changed.

⚠️ **New finding while verifying read-only, in its place**: `firebase
firestore:databases:list` returns `HTTP Error: 403, Cloud Firestore API has
not been used in project shree-creation-2e768 before or it is disabled.`
This means **no Firestore database has been created yet** on this project
(not just "region unconfirmed" — it looks like it doesn't exist at all).
`firebase functions:list` also failed (`Failed to list functions for
shree-creation-2e768`), consistent with nothing having been deployed there
yet — expected, since no deploy has been run. See §1a below.

### 1a. Remaining setup tasks (console work, not yet done from this repo)

None of the following has been confirmed from this repository — don't
assume any of it, check it in the console:

1. **Build → Authentication → Sign-in method** — confirm **Email/Password**
   is enabled (this phase's code only uses that provider). Not yet
   verified; the CLI has no read-only command for this.
2. **Build → Firestore Database** — ⚠️ **likely not created yet** (see the
   403 finding above). If it genuinely doesn't exist: create it in
   **Native mode**, region **asia-south1 (Mumbai)** — this project's
   documented preference — and note that the region **cannot be changed
   later** without migrating to a new project, so this is a deliberate
   owner decision, not something to default through automatically. This
   action was **not taken** here — database creation is a real resource
   change and out of scope for a read-only verification pass.
3. **Build → Storage** — confirm a default bucket exists. `.env.local`
   already has `shree-creation-2e768.firebasestorage.app` (the newer
   `.firebasestorage.app` naming), taken from the confirmed Web App config
   — but whether that bucket has actually been provisioned (vs. just being
   the name a bucket *would* have) has not been independently verified,
   and no CLI command here could confirm it read-only.
4. **Project settings → Usage and billing** — confirm the project is on the
   **Blaze** plan (required for Cloud Functions and for
   `functions:secrets:set`). Not yet verified; `firebase functions:list`
   failing is consistent with either "not deployed yet" or "not on Blaze
   yet" — it doesn't distinguish the two, so this still needs a console
   check.
5. **Build → App Check** — not configured (`VITE_FIREBASE_APPCHECK_SITE_KEY`
   is blank by design, per §4 below). Needed before any public deployment,
   not before further local development.
6. **Project settings → Cloud Messaging** — no VAPID key generated yet
   (`VITE_FIREBASE_VAPID_KEY` is blank). Only needed once push notifications
   are actually implemented (a later phase) — not a blocker now.

### 2. Client config — confirmed and already in place

All six Web App config values (plus Measurement ID) have been confirmed and
are already in `.env.example` and in the local, git-ignored `.env.local`:
```
VITE_FIREBASE_API_KEY=AIzaSyDo2iqgNqyuDaZkWClJSoLhy7zNWDMIs3g
VITE_FIREBASE_AUTH_DOMAIN=shree-creation-2e768.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=shree-creation-2e768
VITE_FIREBASE_STORAGE_BUCKET=shree-creation-2e768.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=405890100926
VITE_FIREBASE_APP_ID=1:405890100926:web:309abba983fff7afe9f8ef
VITE_FIREBASE_MEASUREMENT_ID=G-BN0VVF1MFX
VITE_FIREBASE_FUNCTIONS_REGION=asia-south1
VITE_USE_FIREBASE_EMULATORS=true
```
This web config is not a secret — it's meant to ship in the client bundle.
Security comes from the rules files, not from hiding this config. Nothing
here was invented: every value matches what was confirmed from the Firebase
console's Web App SDK setup screen. `VITE_USE_FIREBASE_EMULATORS` is kept
`true` by default (per explicit instruction) for ordinary day-to-day
development — flip it to `false` locally only when deliberately testing
against the real `shree-creation-2e768` backend, and be aware of the CLI
access gap in §1 if that real-backend testing needs any admin action too.

### 3. Cloud Messaging (push notifications) — optional for this phase

**Project settings → Cloud Messaging → Web configuration → Generate key
pair.** Copy the resulting key into `VITE_FIREBASE_VAPID_KEY`. Not required
until the notifications phase, but free to set up now.

### 3a. Analytics — configured but not activated

`VITE_FIREBASE_MEASUREMENT_ID` is set, and `src/lib/firebase.ts` exports
`initAnalytics()`, which uses `firebase/analytics`'s own `isSupported()`
check and never runs against the emulators or without a measurement id. It
is **not called automatically** anywhere yet — no page currently calls it —
because activating real user analytics is a product/privacy decision (cookie
consent, privacy policy wording) that hasn't been made, not a technical
blocker. Call `initAnalytics()` from app startup code once that decision is
made.

### 4. App Check — optional but recommended before any public deployment

**Build → App Check → Apps → (your web app) → Register**, provider
**reCAPTCHA v3**. Create a reCAPTCHA v3 site key at
https://www.google.com/recaptcha/admin (register your real domain), then
paste the site key into `VITE_FIREBASE_APPCHECK_SITE_KEY`. Leave this blank
during local/emulator work — App Check is never initialized against the
emulators (see `src/lib/firebase.ts`).

### 5. The CLI is already pointed at the project

`.firebaserc` (git-ignored, already created in this repo) maps both
`default` and `staging` to `shree-creation-2e768`:
```json
{
  "projects": {
    "default": "shree-creation-2e768"
  }
}
```
There is no `production` alias yet — a dedicated production project has not
been created. Even though `default` already points at the real project,
get in the habit of running `firebase use shree-creation-2e768` (or
`firebase use default`) explicitly and checking the output before any
`firebase deploy`, and never deploy anything without the explicit approval
called for in `docs/DEPLOYMENT_PLAN.md`.

### 6. The bootstrap secret (per real project)

`bootstrapInitialAdmin` requires a secret value that only you know. Set it
**once per real project** (staging and production each need their own):
```bash
firebase use staging
firebase functions:secrets:set BOOTSTRAP_ADMIN_SECRET
# paste a long random value when prompted — store it in your password manager
```
This value is never committed to git and is not visible in the Firebase
console after being set — treat it like any other credential.

### 7. Deploy rules, indexes, and functions — NOT done; blocked by the Spark plan

```bash
firebase use staging                 # confirm target before every deploy
firebase deploy --only firestore:rules,firestore:indexes,storage
cd functions && npm run build && cd ..
firebase deploy --only functions
```
Deploy rules/indexes **before** functions on a first deploy, so data is never
briefly left unprotected.

⚠️ **This has not been run.** Cloud Functions deployment requires the
**Blaze** plan, and the explicit instruction for this phase is to keep the
project on **Spark** until the business owner decides to consider
production billing — see `docs/DEPLOYMENT_PLAN.md`. Nine functions exist
locally, built and fully tested against emulators, ready to deploy once
that decision is made: `onUserCreated`, `bootstrapInitialAdmin`,
`updateUserRole`, `createQuotation`, `acceptQuotation`,
`updateOrderStatus`, `recordPayment`, `onReviewCreated`, `moderateReview`.

⚠️ **Platform constraint on region**: `onUserCreated` (the Auth
"before create" blocking trigger that stamps the default `customer` role
claim) is pinned to `us-central1` in `functions/src/index.ts`. As of this
writing, Firebase Auth blocking (identity platform) triggers only run in
`us-central1` regardless of the project's chosen region — this is a Firebase
platform limitation, not a choice made for this project. Every other
function (`bootstrapInitialAdmin`, `updateUserRole`, and all Firestore-
triggered functions added in later phases) uses `asia-south1` as configured
in `setGlobalOptions`. Re-verify this constraint against current Firebase
documentation before each major Functions SDK upgrade, in case it changes.

### 8. One-time super admin bootstrap

This must be done once per real project (staging and production each need
their own bootstrap), after deploying functions.

1. Register a normal account through the deployed app (or via the Firebase
   console's Authentication → Add user, then have that user sign in once
   through the app to establish a session) — this will be the super admin
   account.
2. Obtain that user's ID token. The simplest way is to sign in through the
   running app and read it from the browser console:
   ```js
   await firebase.auth().currentUser.getIdToken() // if using the compat SDK, or
   // in this app's modular SDK, temporarily log it from firebase-auth.ts during bootstrap only
   ```
   or sign in via the Identity Toolkit REST API with the project's API key:
   ```bash
   curl -s "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=<VITE_FIREBASE_API_KEY>" \
     -H "Content-Type: application/json" \
     -d '{"email":"admin@example.com","password":"<password>","returnSecureToken":true}' \
     | jq -r .idToken
   ```
3. Call the callable function's HTTPS endpoint with that ID token and the
   bootstrap secret from §6:
   ```bash
   curl -s "https://asia-south1-<project-id>.cloudfunctions.net/bootstrapInitialAdmin" \
     -H "Authorization: Bearer <idToken>" \
     -H "Content-Type: application/json" \
     -d '{"data":{"secret":"<BOOTSTRAP_ADMIN_SECRET value>"}}'
   ```
   A `{"result":{"ok":true}}` response means the account now has the
   `superAdmin` custom claim. A second attempt against the same project —
   even with the correct secret — is rejected with `already-exists`,
   confirmed by the automated test in `tests/integration/auth-roles.test.ts`.
4. The admin's browser session needs to sign out and back in (or force a
   token refresh) to pick up the new claim.
5. Every subsequent role change goes through `updateUserRole`, called by a
   signed-in super admin — there is no public UI for this in Phase 1 by
   design; it will get an admin-only screen in a later phase.

### 9. Running automated tests against emulators tied to this real project

`npm run test:rules` and `npm run test:integration` always run against the
**local emulators** under the `demo-shree-creation` demo project id, never
against a real project — this is intentional so test runs can never touch
real data or require any billing plan. There is nothing to configure
differently here even once a real project exists. See
`docs/LOCAL_DEVELOPMENT.md` for the full command reference and what each
test file covers (42 rules tests, 21 integration tests as of Phase 3).

## Troubleshooting

- **"Missing required environment variable"** at app startup: `.env.local`
  is missing or incomplete — copy `.env.example` and fill it in (dummy
  emulator values are fine for local dev, see Path A).
- **Emulator rules tests intermittently fail with "Null value error" in
  storage.rules**: this happened once during development here because two
  test files cleared shared emulator state concurrently — fixed by setting
  `fileParallelism: false` in `vitest.config.ts`. If you add new test files
  under `tests/rules/`, keep that setting.
- **`functions:secrets:set` says you need Blaze**: Functions (and secrets)
  require the Blaze plan — see §1 step 5.
