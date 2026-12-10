# Progress — Shree Creation

Tracks actual, verified completion only. Nothing here is marked done unless it
has been implemented and at minimum manually verified to run.

## Phase 0 — Foundation

- [x] Confirmed working directory was empty of application code (only `.git`,
      `.gitattributes`, `LICENSE`).
- [x] Scaffolded Vite + React + TypeScript app (`react-ts` template).
- [x] Installed: `react-router-dom`, `firebase`, `framer-motion`, `lucide-react`,
      `class-variance-authority`, `clsx`, `tailwind-merge`.
- [x] Installed: `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa` (dev deps).
- [x] Created feature-based folder structure under `src/`.
- [x] Wrote baseline documentation: `PROJECT_AUDIT.md`, `SOFTWARE_ARCHITECTURE.md`,
      `DATABASE_SCHEMA.md`, `ROUTE_MAP.md`, `IMPLEMENTATION_PLAN.md`,
      `DEPLOYMENT_PLAN.md`, `SECURITY_PLAN.md`, this file.
- [x] Tailwind CSS v4 wired into `src/index.css` / `vite.config.ts`.
- [x] Dark/light glassmorphism theme tokens defined (`src/index.css`), with a
      `ThemeProvider`/`useTheme` toggle persisted to `localStorage`.
- [x] `npm run build` and `npm run lint` verified clean; dev server verified to
      serve the app shell.
- [ ] shadcn/ui CLI not yet run — `cn()` utility and Tailwind tokens are in
      place so components can be added in Phase 1, but no shadcn component has
      been generated yet.
- [ ] PWA manifest icons not yet supplied (placeholder noted below).

## Phase 1 — Firebase backend foundation

- [x] `src/lib/firebase.ts`, `firebase-auth.ts`, `firebase-firestore.ts`,
      `firebase-storage.ts` — typed client initialization, no duplicate app
      init, no hardcoded credentials, loud failure on missing env vars.
- [x] Firebase Emulator Suite configured (`firebase.json`: auth, firestore,
      storage, functions, UI) and verified working end to end.
- [x] Authentication: registration, login, logout, password reset, email
      verification (send + resend), auth state restoration (`AuthProvider`),
      protected routes (`ProtectedRoute`), E.164-ish phone validation, mapped
      error messages. Manually exercised via `npm run dev` against the
      emulator and via the integration test suite.
- [x] Role-based access control: roles (`customer`/`seller`/`superAdmin`)
      come only from Auth custom claims, set only by Cloud Functions.
      `onUserCreated` defaults every new account to `customer`.
      `bootstrapInitialAdmin` is the sole, secret-gated, one-time path to the
      first `superAdmin` (see `docs/FIREBASE_SETUP.md` §8). `updateUserRole`
      is the sole subsequent path, super-admin-only, audit-logged, blocks
      self-role-change, re-verifies the caller's live Auth record.
- [x] Firestore service layer (`firebase-firestore.ts`): typed converters,
      `serverTimestamp`, `users`/`settings`/`auditLogs` collection helpers,
      cursor-based `queryPage` pagination helper, normalized error type.
- [x] Storage service layer (`firebase-storage.ts`): path builders matching
      every `storage.rules` path family, resumable upload with progress +
      cancel, client-side pre-validation (not the security boundary),
      `getPrivateFileObjectUrl` (authenticated-SDK read, no leaky long-lived
      download-token URLs for private paths), `getPublicFileUrl` for
      genuinely public paths.
- [x] `firestore.rules` — default-deny, implements every requirement in
      `docs/SECURITY_PLAN.md` §2. 26 automated tests passing
      (`npm run test:rules`), covering all 10 required scenarios.
- [x] `storage.rules` — default-deny, five isolated path families (public
      catalogue, private custom-request, private order-production, private
      pending review, public approved review), cross-service
      `firestore.get()` ownership checks, size/content-type validation.
      Covered by the same `npm run test:rules` suite.
- [x] `functions/` — TypeScript Cloud Functions (`onUserCreated`,
      `bootstrapInitialAdmin`, `updateUserRole`), builds clean
      (`npm --prefix functions run build`), 7 integration tests passing
      against the real Auth+Firestore+Functions emulators
      (`npm run test:integration`).
- [x] `firestore.indexes.json` — composite indexes for every query path
      listed in `docs/DATABASE_SCHEMA.md`.
- [x] `docs/FIREBASE_SETUP.md` — step-by-step console instructions, emulator
      path, real-project path, secret setup, bootstrap procedure,
      troubleshooting.
- [ ] App Check — wired in `src/lib/firebase.ts` (`initAppCheck`) but not
      enabled anywhere yet (no real site key configured); optional for this
      phase, required before a real deployment.
- [ ] Rate limiting on registration / bootstrap attempts — deferred, as
      originally planned (see `docs/SECURITY_PLAN.md` §10).
- [x] Real Firebase project identified: `shree-creation-2e768` (owner-created,
      not created by this work). `.firebaserc` points `default`/`staging` at
      it.
- [x] **Full Web App client config confirmed** — `apiKey`, `authDomain`,
      `projectId`, `storageBucket`, `messagingSenderId`, `appId`, and
      `measurementId` are all filled in `.env.example` and in the local,
      git-ignored `.env.local`. Nothing in this config was invented; every
      value matches what was confirmed from the Firebase console. See
      `docs/FIREBASE_SETUP.md` §1–2.
- [x] `src/lib/firebase.ts` extended with a conditional, opt-in
      `initAnalytics()` (never runs against emulators, never without a
      measurement id, uses `firebase/analytics`'s own `isSupported()` check)
      — added because `VITE_FIREBASE_MEASUREMENT_ID` is now known. Not
      called automatically anywhere (privacy/consent decision pending).
- [x] Added `tests/integration/firebase-client-init.test.ts`, which imports
      the **real** `src/lib/firebase.ts` module (not a separate test app)
      and confirms it: initializes once with `projectId` read from
      `.env.local`; wires up `auth`/`db`/`storage`/`functions` against the
      same `app`; resolves `USE_EMULATORS` correctly; and — the real
      end-to-end check — successfully creates a user through the exported
      `auth` instance against the local Auth emulator. 10/10 integration
      tests passing (`npm run test:integration`, up from 7).
- [x] **Firebase CLI access gap — fixed.** The CLI is now logged in as
      `ankur.sharma2003sep20@gmail.com`. Verified: `firebase login:list` →
      that account; `firebase projects:list` → lists `Shree-creation` /
      `shree-creation-2e768` (current) / `405890100926`; `firebase use
      shree-creation-2e768` → `Now using project shree-creation-2e768`
      (explicit selection, succeeds); `firebase use` → `shree-creation-2e768`;
      `firebase apps:list` → shows the registered Web app matching
      `.env.local`'s `appId` exactly. `.firebaserc` was already correct and
      was not changed.
- [ ] ⚠️ **New finding, in its place: Cloud Firestore has likely not been
      created on `shree-creation-2e768` yet.** Read-only `firebase
      firestore:databases:list` → `HTTP Error: 403, Cloud Firestore API has
      not been used in project shree-creation-2e768 before or it is
      disabled.` Creating the database (Native mode, region) is a real
      resource decision for the project owner and was **not** done here.
      `firebase functions:list` also failed, consistent with nothing
      deployed yet.
- [ ] Which Auth providers are enabled, and whether the Storage bucket
      actually exists, still have not been verified from this repo — no
      read-only CLI command exists for either. See
      `docs/FIREBASE_SETUP.md` §1a.
- [ ] Billing/Blaze plan status still not independently verified —
      `functions:list` failing doesn't distinguish "not on Blaze" from
      "nothing deployed yet."
- [ ] Everything in this Phase 1 section above was verified against the
      **emulator suite only** (including the new real-module test, which
      ran against emulators under the `demo-shree-creation` demo project
      id). Nothing has been deployed to, or run against,
      `shree-creation-2e768` itself — per explicit instruction, no deploy
      happens without further approval.

## Phase 3 — Firebase Emulator integration & backend foundation

Everything below was implemented and verified against the Firebase
Emulator Suite only (`demo-shree-creation`). `shree-creation-2e768` was not
deployed to, had no billing change, and had no resource created on it.

- [x] Canonical 22-state order status lifecycle
      (`src/types/orderStatus.ts` / `functions/src/orderStatus.ts`), used by
      `OrderDoc.status`, `OrderEventDoc.fromStatus`/`toStatus`, and the new
      Cloud Functions below.
- [x] `QuotationDoc` extended with a full `costBreakdown` (material,
      cutting, design, LED/electrical, finishing, installation, packaging,
      delivery, discount, tax) plus `estimatedProductionDays` and
      `dispatchEstimateAt`.
- [x] New Storage path family: `orders/{orderId}/quality-control/...`,
      separate from `.../production/...`, same ownership-scoped rules.
- [x] `firestore.rules` tightened: a customer can no longer set a
      quotation's own `status` to `accepted` directly (only `rejected`) —
      acceptance must go through `acceptQuotation` so an order snapshot can
      never be skipped. Review purchase-gating now accepts `delivered` OR
      `received`.
- [x] Client-side repository layer (`src/lib/repositories/`): a generic
      `createRepository<T>` (get/list-with-pagination/listen/update) plus
      named repositories for `products`, `categories`, `materials`,
      `customRequests`, `quotations`, `orders` (+ `orderEvents` listener),
      `reviews`, `notifications`, `settings`, `coupons`. These are a
      convenience layer only — they grant no permission beyond what
      `firestore.rules` already allows.
- [x] `src/lib/functions-api.ts` — typed `httpsCallable` wrappers for every
      new server-trusted action below.
- [x] Five new Cloud Functions (`functions/src/{quotations,orders,
      payments,reviews}.ts`, shared `authHelpers.ts`/`notifications.ts`/
      `validation.ts`): `createQuotation` (server-computed cost breakdown,
      seller/admin only), `acceptQuotation` (the only way an order is
      created — transactional snapshot, seller/admin never involved, the
      quotation's own customer only), `updateOrderStatus` (seller/admin
      only, writes an immutable `orderEvents` entry every time),
      `recordPayment` (seller/admin only, recomputes `paymentStatus` from
      actual recorded payments), `onReviewCreated` (Firestore trigger — the
      only thing that ever flips `isVerifiedPurchase` to `true`),
      `moderateReview` (seller/admin only — on approval, copies the photo
      from the private to the public Storage path via the Admin SDK).
- [x] A minimal role-protected `/seller` route (`SellerHome.tsx`) and
      role-based nav link on the home page, proving `ProtectedRoute
      roles={['seller','superAdmin']}` end to end client-side — not the
      real seller dashboard (later phase).
- [x] `npm run emulators:export` / `npm run emulators:import` /
      `npm run test:all` added; `test:integration` now also starts the
      Storage emulator (needed for the review-photo copy-on-approval test).
- [x] 16 new rules tests (firestore.rules.test.ts + storage.rules.test.ts:
      quotation tampering/acceptance, order-event immutability, review
      visibility/moderation-gating, the new quality-control Storage path) —
      **42/42 rules tests passing**, up from 26.
- [x] New `tests/integration/business-flow.test.ts` (11 tests) exercising
      the real functions end to end: quotation creation with verified cost
      math → acceptance with a frozen snapshot → two status transitions →
      payment recorded to `paid` → review created → purchase verified by
      the trigger → review approved → photo readable at the public path —
      plus negative cases (non-seller rejected at every gated step,
      double-accept rejected, non-owner can't read the pending review).
      **21/21 integration tests passing**, up from 10. A new
      `tests/integration/testAdmin.ts` helper grants test accounts a role
      directly via the Admin SDK against the emulator (test-only — the real
      app never has a path that does this; real role grants still only ever
      happen through `bootstrapInitialAdmin`/`updateUserRole`, unchanged).
- [x] New `firebase-admin` root dev dependency (test-only use, to drive the
      Admin SDK against the emulator from `tests/integration/testAdmin.ts`).
      No new client/runtime dependency was added — checked `package.json`
      first per instruction; `firebase/analytics` etc. already shipped
      inside the existing `firebase` package.
- [x] `docs/LOCAL_DEVELOPMENT.md` created.
- [ ] Transition validation in `updateOrderStatus` is intentionally simple
      (any-to-any except out of `returned`/`cancelled`) — a full state
      machine is a documented future refinement, not implemented.
- [ ] No seller/admin UI exists yet for any of these Functions (creating a
      quotation, moderating a review, etc.) — they are proven correct via
      the emulator test suite, not via any built screen. That UI is later
      phase work.

## Not started (require explicit approval before beginning, per project rules)

- [ ] Product catalogue UI (browse + seller CRUD) — repository layer exists, no screens.
- [ ] Cart, checkout (manual payment selection).
- [ ] Custom request submission UI + image upload workflow (A) — repository exists, no screens.
- [ ] Quotation/order/payment/review UI — all backend-complete (Functions +
      rules + repositories), no customer- or seller-facing screens yet.
- [ ] Production management + design approval + manufacturing photo workflow (C) UI.
- [ ] Shipping tracking.
- [ ] Returns.
- [ ] WhatsApp click-to-chat, email notifications, push notifications (FCM).
- [ ] Seller dashboard, reports/analytics.
- [ ] Super admin: user/role management, settings, audit log viewer.
- [ ] Coupons UI.
- [ ] PWA manifest/service worker.
- [ ] Deployment to staging, then production.

## Placeholder assets requiring replacement

- `public/favicon.svg` is a temporary "SC" monogram placeholder — not a real
  logo. Replace with final branding before any deployment.
- PWA manifest icons are currently empty (`vite.config.ts` → `manifest.icons`)
  pending a real app icon set.

## Known missing external configuration (blocking items)

See `DEPLOYMENT_PLAN.md` §2 and `FIREBASE_SETUP.md` for the full list.
Highlights:
- The real project `shree-creation-2e768` exists with a full confirmed
  client config, but no production project does yet, and Phase 1 remains
  fully verified against the emulator suite only (see above) — nothing has
  been deployed to the real project.
- CLI account access is fixed (see above) — but Cloud Firestore appears not
  to be created on the project yet (403 on `firestore:databases:list`); this
  is a real console action for the owner, not performed here.
- No real `BOOTSTRAP_ADMIN_SECRET` has been set on `shree-creation-2e768` (a
  throwaway local value lives in the git-ignored `functions/.secret.local`,
  for emulator testing only).
- No App Check site key configured.
- Email-sending provider not chosen.
- Tax rate / delivery fee policy not confirmed.
- Domain / hosting decision not confirmed.
- **`shree-creation-2e768` must stay on the Spark plan** (explicit owner
  instruction as of Phase 3) — Cloud Functions deployment requires Blaze,
  so the 9 functions that exist locally stay undeployed until the owner
  decides otherwise. Not a blocker for any further emulator-based
  development.

## Build/test verification log (Phase 1 + Phase 3)

- `npm run build` — clean.
- `npm run lint` — clean, zero errors/warnings.
- `npm --prefix functions run build` (`tsc`) — clean.
- `npm run test:rules` — **42/42 passing** (Firestore + Storage security
  rules — role/price/quotation-total tampering, cross-customer access,
  order-event immutability, review visibility/moderation-gating, the new
  quality-control Storage path).
- `npm run test:integration` — **21/21 passing**: 7 role bootstrap/
  management, 3 importing the real `src/lib/firebase.ts` module against the
  Auth emulator, and 11 new tests driving the full quotation → order →
  status → payment → review → moderation business flow through the real
  Cloud Functions, against the Auth + Firestore + Storage + Functions
  emulators together.
- `npm run test:all` — all four steps (lint, build, test:rules,
  test:integration) pass in sequence.
- `firebase --version` — `15.23.0`. `firebase login:list` — now logged in
  as `ankur.sharma2003sep20@gmail.com` (previously
  `ankur.sharma2003920@gmail.com`, which had no access — fixed by
  `firebase logout` + interactive `firebase login` run by the project
  owner). `firebase projects:list` — lists `Shree-creation` /
  `shree-creation-2e768` (current) / `405890100926`, alongside two
  unrelated projects on the same account. `firebase use
  shree-creation-2e768` — succeeds explicitly: `Now using project
  shree-creation-2e768`. `firebase use` — `shree-creation-2e768`.
  `firebase apps:list` — confirms the registered Web app matches
  `.env.local` exactly. **CLI access is now genuinely verified, not just
  assumed from `.firebaserc`.**
- Read-only `firebase firestore:databases:list` — **403**: Firestore API
  not used/enabled on this project, i.e. no database created yet.
  `firebase functions:list` — failed, consistent with nothing deployed.
  Both reported as findings, not treated as blockers to work around.
- Blocked / not run: anything requiring Firestore/Storage to actually exist
  on the real project (a real deploy, the real bootstrap procedure, App
  Check against a real reCAPTCHA key) — explicitly not claimed as done.

## Explicit non-claims

- No feature in this list is claimed to "work" unless its checkbox is marked
  done above **and** it has been exercised (manually or via test) in this
  repository.
- No fake product, customer, order, or review data has been created — all
  seed data used by the automated tests lives only inside the emulator's
  in-memory state for the duration of that test run.
- No Firebase credentials have been invented or guessed. Emulator-only dummy
  values are clearly documented as such in `FIREBASE_SETUP.md` and are
  rejected by any real Firebase backend.
