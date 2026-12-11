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

## Phase 4 — Seller dashboard & catalogue management

Built and verified against the Firebase Emulator Suite only
(`demo-shree-creation`). Nothing deployed to `shree-creation-2e768`; the
project stays on Spark per standing instruction.

- [x] Git baseline confirmed clean at phase start (`main`, two prior
      commits, nothing untracked) — no new baseline commit was needed;
      this phase's changes are left uncommitted in the working tree for
      the owner to review and commit.
- [x] **Seller dashboard** (`src/routes/SellerHome.tsx`, replacing the
      Phase 3 placeholder it was explicitly documented as) — 8 stat cards
      (total/active products, new custom requests, pending quotations,
      active orders, orders in production, orders awaiting dispatch,
      pending payments), each from a real Firestore aggregate count
      (`getCountFromServer`, `src/features/dashboard/useSellerDashboardStats.ts`,
      `src/lib/repositories/{products,customRequests,quotations,orders}.ts`).
      Loading (skeleton grid), error (alert + retry), and empty
      ("no activity yet") states — no invented numbers.
- [x] **Seller layout** (`src/components/layout/{SellerLayout,SellerSidebar,SellerMobileNav}.tsx`) —
      desktop sidebar + mobile bottom nav, dark/light theme toggle, glass
      panels using the existing `--glass-*`/`--primary`/`--accent*`
      tokens in `src/index.css`. Protected by the existing
      `ProtectedRoute roles={['seller','superAdmin']}` — unchanged,
      still the real enforcement is Firestore/Storage rules, not this
      route guard.
- [x] **UI primitive kit** (`src/components/ui/*`) — Button, Input,
      Textarea, Select, Label, Card, Badge, Checkbox, Dialog, Skeleton,
      EmptyState, Alert, Toast/ToastProvider. Hand-rolled Tailwind
      components (no shadcn/ui CLI run yet, no Radix dependency added) —
      first UI primitives in the repo; every later screen reuses them.
- [x] **Product catalogue management** (`/seller/products*`,
      `src/features/products/*`, `src/routes/seller/Product{New,Edit}Route.tsx`) —
      list with search (title/slug), category filter, availability
      filter, client-side pagination; create/edit form covering name,
      slug (auto-suggested, editable), category, description, base
      price, materials (checkbox list from the materials collection),
      thickness options, dimensions, variant options, inventory
      quantity, availability status, featured flag, multi-image upload
      with per-file progress/removal/failure handling
      (`ProductImageUploader.tsx`, existing `firebase-storage.ts`
      `uploadFile`/`storagePaths.catalogueImage`), and a live preview
      panel; archive/restore (soft `isActive` toggle, no hard delete).
      `ProductDoc` extended with `thicknessOptions`, `dimensions`,
      `availabilityStatus`, `isFeatured` (all optional-safe additions).
- [x] **Category management** (`/seller/categories`,
      `CategoryManagementRoute.tsx`, `CategoryFormDialog.tsx`) — create,
      edit, archive, restore, display order (`sortOrder`), description.
      Archiving a category with existing products shows the live
      product count in a confirmation dialog before proceeding (soft
      archive only — there is no hard-delete button at all, so
      accidental deletion of a category with products is structurally
      not possible, not just discouraged). New Storage path family
      `categories/{categoryId}/{file}` (public read, seller/admin write)
      added to `storage.rules` so category images are actually supported,
      not just a dangling `imageUrl` field with no upload path.
- [x] **Material management** (`/seller/materials`,
      `MaterialManagementRoute.tsx`, `MaterialFormDialog.tsx`) — create,
      edit, archive, restore; name, description, available thicknesses
      (free-form string list), unit, cost per unit, availability,
      internal notes (seller-only). `MaterialDoc` extended with
      `description`, `thicknesses`, `internalNotes`. Fully data-driven —
      MDF/Acrylic/Sunboard are not hardcoded anywhere; the seller adds
      them (and anything else) through this screen.
- [x] **Custom request management** (`/seller/custom-requests*`,
      `CustomRequestListRoute.tsx`, `CustomRequestDetailRoute.tsx`) —
      queue with search (title) and status filter; detail view showing
      customer (joined from `users/{uid}`), requested design, material
      preference (new `CustomRequestDoc.materialPreference` field),
      dimensions, description, submission date, and private attachment
      previews via the existing `getPrivateFileObjectUrl` (authenticated
      read, short-lived object URL — never a public download URL).
      Status changes (`under_review`/`rejected`) go through a **new**
      Cloud Function, `updateCustomRequestStatus`
      (`functions/src/customRequests.ts`), not a direct client write —
      audit-logged and notifies the customer, matching the existing
      `updateOrderStatus` pattern. The quotation editor and `quoted`/
      `converted` transitions are explicitly out of scope for this phase.
- [x] Categories/products/materials repositories extended
      (`src/lib/repositories/{products,categories,materials,customRequests,quotations,orders}.ts`)
      with seller-facing create/update/archive/restore/list-all/count
      helpers — all are thin wrappers over the existing `createRepository`
      convenience layer; no new permission is granted beyond what
      `firestore.rules` already allowed sellers.
- [x] Pure, framework-free form validators
      (`src/lib/validation/{productValidation,categoryValidation,materialValidation}.ts`)
      used by the forms and unit-tested directly (no DOM needed).
- [x] `npm run lint` — clean, zero errors/warnings.
- [x] `npm run build` — clean (`tsc -b && vite build`).
- [x] **New** `npm run test:unit` (`vitest run tests/unit`) — 25 tests,
      all passing: product/category/material validators (required
      fields, slug format, price/stock bounds, `slugify`). Wired into
      `npm run test:all`.
- [x] `npm run test:rules` — **55/55 passing**, up from 42. 13 new
      Firestore tests (seller create/update on `categories`/`materials`;
      customer denied on both; archived category unreadable by a guest;
      a different customer denied from changing another customer's
      request status) + 3 new Storage tests (`categories/{id}/...`
      public-read/seller-write).
- [x] `npm run test:integration` — **26/26 passing**, up from 21. New
      `tests/integration/custom-request-status.test.ts` (5 tests):
      signed-out rejected, non-seller rejected, invalid status rejected,
      seller's change reflected in Firestore, customer notification
      created.
- [x] `npm run test:all` — all five steps (lint, build, test:unit,
      test:rules, test:integration) pass in sequence.
- [ ] **Not covered by automated tests**: actual rendering/interaction of
      the new screens in a browser (dashboard cards, product form
      validation messages on screen, image upload UI, dialogs, mobile
      nav, dark/light theme on these specific screens). No React
      component-testing infrastructure (Testing Library/jsdom) exists in
      this repo yet — adding it was out of scope for this phase rather
      than silently skipped. All seven screens need a manual pass via
      `npm run dev` + `npm run emulators` before being considered
      customer-ready. See the Phase 4 completion report for the exact
      list of workflows to click through.
- [ ] Inventory as its own screen (`/seller/inventory`) was not built —
      `stockQty`/`availabilityStatus` are managed per-product on the
      product form only, matching what Part 2/3 of the phase brief
      actually required; a dedicated inventory dashboard is future work.
- [ ] Product search is client-side over a single bounded fetch (up to
      500 products / 300 custom requests), not server-side query
      pagination per filter combination — a deliberate, documented
      tradeoff appropriate for a small business catalogue; revisit if the
      catalogue grows into the thousands.
- [ ] No shadcn/ui components were generated (`Phase 0` left this as a
      checkbox); this phase hand-rolled a comparable Tailwind-only
      primitive set instead rather than running the CLI mid-phase.

### Phase 4 — Remediation Batch 1 (post-review fixes)

**Phase 4 is still not marked complete.** An independent review
(`docs/GEMINI_REVIEW_PHASE_4.md`) found High-severity security and
data-integrity gaps in the first pass above. This batch fixes exactly six
of them — EMU-01, SEC-01, SEC-02, FUNC-01, FUNC-02, FUNC-05 — and
deliberately leaves the rest (FUNC-03/04/06/07/08/09, SEC-03/04/05/06/07,
A11Y-01, PERF-01) open for a later batch. Full detail, file list, and
exact test counts per finding: `docs/GEMINI_REVIEW_PHASE_4.md` §"Claude
Remediation — Batch 1".

- [x] **EMU-01 (fail-closed emulator safety)** — `tests/integration/testAdmin.ts`
      and `tests/integration/firebase-client-init.test.ts` now refuse to
      initialize any Firebase SDK (real or Admin) unless
      `FIRESTORE_EMULATOR_HOST`/`FIREBASE_AUTH_EMULATOR_HOST`
      (/`FIREBASE_STORAGE_EMULATOR_HOST`) are already set — verified by
      running both directly with `npx vitest run ...` with no emulator
      started, and both failed closed immediately with a clear message,
      before any Firebase call. New committed `.env.test` (dummy
      emulator-only values, matching `docs/FIREBASE_SETUP.md` exactly, no
      secrets) now overrides `.env.local` for every `vitest run`, so test
      runs no longer read the real `shree-creation-2e768` project id at
      all — confirmed by grepping a fresh `firestore-debug.log` for
      `projectId` after `npm run test:integration` and finding zero
      matches (previously showed a project-id mismatch warning).
- [x] **SEC-01 (`customRequests` owner self-advancement)** —
      `firestore.rules`' customer-owned update branch now locks
      `customerId`/`status`/`quotationId`/`createdAt` unchanged and
      allowlists the actual customer-editable fields
      (`title`/`description`/`dimensions`/`categoryId`/`materialPreference`/`attachments`/`updatedAt`).
      8 new rules tests prove the owner is denied self-promoting to
      `under_review`/`quoted`/`converted`, forging `quotationId`,
      reassigning `customerId`, or back-dating `createdAt`, while still
      being allowed to edit legitimate content fields.
- [x] **SEC-02 (`moderateReview` unvalidated storagePath)** — new
      `functions/src/reviewPhotoPath.ts` (pure, unit-tested) validates
      every photo's `storagePath` actually starts with
      `reviews/{reviewId}/`, has no `..`/`\` traversal, and points at a
      single file with no sub-path, **before** `moderateReview` copies
      anything via the Admin SDK. 11 new unit tests cover a valid path, a
      custom-request path, another review's path, traversal attempts, and
      malformed/empty paths.
- [x] **FUNC-01 (concurrent upload data loss)** — `ProductImageUploader`'s
      `onChange` is now a functional updater (`(prev) => [...prev, path]`),
      so concurrent upload completions can never clobber each other
      regardless of resolution order. 3 new unit tests model both the old
      buggy pattern (proving it actually lost images) and the fixed
      pattern (proving it doesn't, in every completion order).
- [x] **FUNC-05 (premature Storage deletion)** — image removal no longer
      calls `deleteFile` immediately; it's queued
      (`src/lib/pendingDeletionQueue.ts`, 5 new unit tests) and only
      flushed after `createProductWithId`/`updateProduct` actually
      succeeds. In-flight uploads are now cancelled on component unmount.
- [x] **FUNC-02 (comma input stripping)** — `thicknessOptions` and
      `variantOptions[].values` now use a new `<CommaListInput>`
      (`src/components/ui/comma-list-input.tsx`) that keeps raw text
      editable while typing and parses (`src/lib/validation/commaList.ts`,
      8 new unit tests: trim, trailing/leading/consecutive commas,
      de-duplication) only on blur.
- [x] `npm run lint` — clean. `npm run build` — clean.
      `npm --prefix functions run build` — clean.
- [x] `npm run test:unit` — **51/51 passing**, up from 25 (26 new tests
      across 4 new files: `reviewPhotoPath`, `commaList`,
      `concurrentImageUpload`, `pendingDeletionQueue`).
- [x] `npm run test:rules` — **63/63 passing**, up from 55 (8 new SEC-01
      tests).
- [x] `npm run test:integration` — **26/26 passing** (unchanged count; no
      new integration tests added this batch — SEC-02/FUNC-01/FUNC-02/
      FUNC-05 are covered at the unit level instead).
- [x] `npm run test:all` — all five steps pass in sequence.
- [ ] **Not covered by automated tests, still needs manual browser QA**:
      the actual `ProductImageUploader`/`ProductForm` component behavior
      (selecting 3+ images at once and confirming all survive; removing an
      image and confirming the Storage object is only deleted after a
      successful save, and NOT deleted after a failed one; typing a
      trailing comma in the thickness/variant fields and confirming it's
      not stripped mid-keystroke) — no `@testing-library/react`/`jsdom`
      exists in this repo, so these are proven at the pure-logic level
      only (see the unit tests listed above), not by rendering the real
      components.
- [ ] FUNC-03/04/06/07/08/09, SEC-03/04/05/06/07, A11Y-01, PERF-01 remain
      **open** — explicitly out of scope for this batch, not fixed, not
      claimed fixed. See `docs/GEMINI_REVIEW_PHASE_4.md` for descriptions.

## Not started (require explicit approval before beginning, per project rules)

- [ ] Public, guest-facing product catalogue browse UI (product cards,
      carousels, category pages) — still not built; Phase 4 only built
      the seller-facing management screens.
- [ ] Cart, checkout (manual payment selection).
- [ ] Custom request **submission** UI (the customer-facing form +
      upload workflow) — repository exists, no customer-facing screen;
      Phase 4 built the seller-facing queue/detail view only.
- [ ] Quotation editor UI, order workspace UI, payment recording UI,
      review UI — all backend-complete (Functions + rules +
      repositories), no screens yet. **Explicitly deferred past this
      phase per instruction** — not to be started without further
      review.
- [ ] Production management + design approval + manufacturing photo workflow (C) UI.
- [ ] Shipping tracking.
- [ ] Returns.
- [ ] WhatsApp click-to-chat, email notifications, push notifications (FCM).
- [ ] Reports/analytics.
- [ ] Super admin: user/role management, settings, audit log viewer.
- [ ] Coupons UI.
- [ ] PWA manifest/service worker icons.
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
- `npm run test:rules` — **55/55 passing** (up from 42 as of Phase 4 — see
  the Phase 4 section above for what was added): Firestore + Storage
  security rules — role/price/quotation-total tampering, cross-customer
  access, order-event immutability, review visibility/moderation-gating,
  the quality-control Storage path, seller-managed categories/materials,
  and the new `categories/{id}/...` Storage path.
- `npm run test:integration` — **26/26 passing** (up from 21 as of
  Phase 4): 7 role bootstrap/management, 3 importing the real
  `src/lib/firebase.ts` module against the Auth emulator, 11 tests
  driving the full quotation → order → status → payment → review →
  moderation business flow, and 5 new tests for
  `updateCustomRequestStatus`.
- `npm run test:unit` — **25/25 passing** (new in Phase 4): pure
  product/category/material form validators, no emulator required.
- `npm run test:all` — all five steps (lint, build, test:unit,
  test:rules, test:integration) pass in sequence.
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
