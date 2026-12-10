# Deployment Plan — Shree Creation

**No deployment has been performed.** This document describes the intended
process and the configuration it depends on; it is not a record of actions
taken. For exact, copy-pasteable console steps and `.env.local` values, see
`docs/FIREBASE_SETUP.md`.

> **Billing constraint (explicit, as of Phase 3):** `shree-creation-2e768`
> must stay on the **Spark (free) plan** for the remainder of development.
> The business owner will consider production billing and Storage costs
> only after the application is complete and demonstrated. This plan's own
> §2/§4 steps that require Blaze (deploying Cloud Functions,
> `functions:secrets:set` against the real project) are therefore
> deliberately **not executed** right now — they're documented for when
> that decision is made, not as something in progress.

## 1. Environments

| Environment | Firebase project | Purpose |
|---|---|---|
| Local dev | Firebase Emulator Suite (Auth, Firestore, Storage, Functions) | Day-to-day development without touching real data |
| Staging | **`shree-creation-2e768`** (project name "Shree-creation", project number `405890100926`) — the one real project that exists so far | Owner review before go-live |
| Production | Not yet created — a separate dedicated Firebase project | Live site |

`.firebaserc` (git-ignored, already present locally) maps both `default` and
`staging` to `shree-creation-2e768`; `production` remains a placeholder until
a second, separate project is created. Staging and production must stay
**separate Firebase projects** once production exists — never the same
project — so a staging mistake can never touch real customer data.

**Nothing has been deployed to `shree-creation-2e768` yet.** Its existence
only means the client env config in §3 can now be partly filled in; it does
not mean any rules, functions, or indexes have been pushed there — see §6.

## 2. Required external configuration (owner-provided, none invented)

- [x] Create the Firebase project — done (`shree-creation-2e768`).
- [x] Full Web App client config confirmed and filled in — `apiKey`,
      `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`,
      `appId`, `measurementId` are all in `.env.example` and the local
      `.env.local`. Nothing invented.
- [x] **Firebase CLI account access — fixed.** The CLI is now logged in as
      `ankur.sharma2003sep20@gmail.com`; `firebase projects:list` shows
      `shree-creation-2e768` and `firebase use shree-creation-2e768` succeeds
      explicitly. See `docs/FIREBASE_SETUP.md` §1 for the full verification
      transcript.
- [ ] ⚠️ **Cloud Firestore has likely not been created yet** — found while
      verifying CLI access (read-only `firebase firestore:databases:list`):
      `HTTP Error: 403, Cloud Firestore API has not been used in project
      shree-creation-2e768 before or it is disabled.` This needs an owner
      decision in the console (Native mode, asia-south1 region) — not
      something to create automatically from here. As of Phase 3, this is
      explicitly a "do not create production resources" boundary, not just
      a pending task — it stays unresolved here by instruction, and all
      Firestore-dependent development continues against the emulator.
- [ ] Production Storage bucket creation is explicitly **not** happening in
      this phase either, for the same reason — "do not create a production
      Storage bucket" per the Phase 3 instruction.
- [ ] Confirm which Authentication providers are enabled on this project (at
      minimum email/password — not verified from this repo; no read-only CLI
      command exists to check this).
- [ ] Confirm Firebase Storage's default bucket actually exists (the bucket
      *name* is known and already in `.env.local` from the confirmed Web App
      config, but its existence hasn't been independently verified — no
      read-only CLI command for this either).
- [ ] Confirm the project is on the Blaze plan (required for Cloud Functions
      and for `functions:secrets:set`).
- [ ] Enable Cloud Messaging + generate a Web Push certificate (VAPID key) for
      FCM, if not already done (`VITE_FIREBASE_VAPID_KEY` left blank).
- [ ] Decide and supply an email-sending provider (Firebase "Trigger Email"
      extension needs an SMTP/SendGrid-type provider configured by the owner, or
      an alternative transactional email API key).
- [ ] Confirm the WhatsApp business number for click-to-chat links (same as
      +91 95490 04444, to confirm).
- [ ] Decide on a custom domain (if any) and provide DNS access for Firebase
      Hosting domain verification.
- [ ] Provide/approve a tax rate and any delivery-fee policy for Jaipur vs.
      future all-India delivery, for the `settings` collection.
- [ ] Confirm whether a GitHub repository + CI (GitHub Actions) should run
      `firebase deploy`, or deployments will be run manually from a developer
      machine.

## 3. Environment variables

`.env.local` (git-ignored) at the project root:

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_VAPID_KEY=
```

None of these values exist yet in this repository. The app must fail fast (clear
error, not a silent broken state) if they are missing, rather than falling back
to placeholder/fake values.

## 4. Deployment sequence (once approved)

1. `firebase use <project-alias>` to target the correct project — **always
   confirm which project is targeted before any deploy command**, staging and
   production are easy to confuse.
2. Deploy Firestore/Storage security rules and indexes first
   (`firebase deploy --only firestore:rules,firestore:indexes,storage`) so data
   access is never briefly unprotected.
3. Deploy Cloud Functions (`firebase deploy --only functions`).
4. Build the client (`npm run build`) and deploy Hosting
   (`firebase deploy --only hosting`).
5. Smoke-test critical paths on staging: register, browse, custom request
   submission, quotation flow, order status change, review submission.
6. Only after explicit owner sign-off, repeat against production.

## 5. Rollback

- Firebase Hosting keeps prior releases; `firebase hosting:rollback` reverts the
  static site instantly.
- Cloud Functions are versioned per deploy; redeploying a prior git tag's
  `functions/` redeploys the prior behavior.
- Firestore data changes from Functions bugs are **not automatically
  reversible** — this is why rules/Functions changes get staging verification
  first, and why `auditLogs` exist (to reconstruct what happened).

## 6. Current status

The Firebase project `shree-creation-2e768` exists (owner-created) and
`.firebaserc` now points `default`/`staging` at it. The full Web App client
config has been confirmed and is in `.env.example`/`.env.local` — the
client app can now be run against the real project (with
`VITE_USE_FIREBASE_EMULATORS=false`) once the console checks below are
confirmed. **No deploy has occurred to it** — no rules, no indexes, no
functions, nothing.

**CLI access — now fixed.** The CLI is logged in as
`ankur.sharma2003sep20@gmail.com`; `firebase projects:list` lists
`shree-creation-2e768`, and `firebase use shree-creation-2e768` succeeds as
an explicit selection (not just `.firebaserc` being echoed back). Full
transcript in `docs/FIREBASE_SETUP.md` §1.

**New finding in its place: Cloud Firestore appears not to have been
created on this project yet.** A read-only `firebase
firestore:databases:list` returned `HTTP Error: 403, Cloud Firestore API
has not been used in project shree-creation-2e768 before or it is
disabled.` This is a real console action (create the database, Native mode,
pick a region) that has **not** been performed here — it's a resource
creation decision for the owner, not something to do silently as a side
effect of a verification pass. `firebase functions:list` also failed,
consistent with nothing deployed yet (expected).

Also not yet confirmed from this repo (owner should verify in the console
before the first deploy): which Auth providers are enabled, whether the
Storage bucket actually exists yet, and Blaze plan status. See §2's
checklist.

What **is** in place and ready to deploy once the above is confirmed and
the owner decides to move off Spark: `firebase.json`, `.firebaserc`,
`firestore.rules`, `storage.rules`, `firestore.indexes.json`, and
`functions/` (now 9 functions — `onUserCreated`, `bootstrapInitialAdmin`,
`updateUserRole`, `createQuotation`, `acceptQuotation`,
`updateOrderStatus`, `recordPayment`, `onReviewCreated`, `moderateReview` —
TypeScript, builds cleanly with `npm run build`). See
`docs/FIREBASE_SETUP.md` for the exact console steps, `.env` values, secret
setup, and the one-time super-admin bootstrap procedure — none of which has
been run against `shree-creation-2e768` yet.

Local development and all automated tests (`npm run test:rules` — 42 tests,
`npm run test:integration` — 21 tests, or `npm run test:all` for both plus
lint/build) still run entirely against the Firebase Emulator Suite under
the separate `demo-shree-creation` demo project id — this requires no real
Firebase project, no billing plan, and has not touched
`shree-creation-2e768` or any other real backend. Per explicit instruction,
`shree-creation-2e768` remains on the **Spark plan**, no billing account
has been connected, no production Storage bucket has been created, and
nothing is deployed to the real project without further, separate approval.

This file will be updated again once a dedicated production project is
created, and once rules/functions are actually deployed to
`shree-creation-2e768`.
