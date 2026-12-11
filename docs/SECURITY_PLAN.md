# Security Plan — Shree Creation

## 1. Authentication & role trust model

- Firebase Authentication is the identity provider (email/password at minimum;
  Google/phone can be added later without schema change).
- Role (`customer` / `seller` / `super_admin`) is stored as a **custom claim** on
  the Auth token, set exclusively by the `setUserRole` callable Cloud Function.
- `setUserRole` itself checks that the **caller** already has the `super_admin`
  claim before writing a claim on another account. The very first admin account
  is bootstrapped out-of-band (one-time admin script run by the owner with the
  Firebase Admin SDK, documented in `DEPLOYMENT_PLAN.md`), never through a public
  endpoint.
- `users/{uid}.roleDisplay` is a denormalized convenience field for UI display
  and admin lists only. **No security rule ever reads it for authorization** —
  rules read `request.auth.token.role`. This prevents a user from editing their
  own Firestore document to self-promote.
- New sign-ups default to `customer` via an `onUserCreate` Auth trigger that sets
  the claim server-side at account creation.

## 2. Firestore security rules — design principles

- Default-deny: every collection is denied unless an explicit rule grants access.
- Ownership checks use `request.auth.uid == resource.data.customerId` (read) and
  equivalent on create (`request.resource.data.customerId == request.auth.uid`).
- Seller/admin checks use `request.auth.token.role in ['seller','super_admin']`.
- Clients **never** write: `role` claims, `isVerifiedPurchase`, `moderationStatus`,
  denormalized rating fields, `auditLogs`, or order/quotation snapshot fields —
  these are Cloud-Function-only writes enforced by rules rejecting client writes
  to those fields/collections outright.
- `orders`: customers can read their own; create is **disallowed directly** —
  orders are created only by a Cloud Function converting an accepted quotation or
  processing a catalogue checkout, so totals/snapshots can't be forged client-side.
- `reviews`: create allowed only by the order's customer, only when the
  referenced order's status is `delivered` (checked server-side by a Function
  that stamps `isVerifiedPurchase`, not trusted from the client payload); photo
  visibility gated by `moderationStatus == 'approved'`.
- `customRequests`: create/read restricted to the owning customer and
  seller/admin; attachments metadata inherits the same rule, and the Storage
  objects themselves are additionally access-controlled (see §3).
- `payments`, `shipments`, `orderEvents`: customer read-only on their own order's
  subset; write restricted to seller/admin.
- `auditLogs`: no client read or write at all — service-account/Function access
  only (rules deny all client access; logs are viewed through an admin-only page
  that calls a Function, not direct Firestore reads, if broader visibility is
  needed later).

## 3. Storage security — three isolated workflows

| Path pattern | Workflow | Access rule |
|---|---|---|
| `/custom-requests/{uid}/{requestId}/{file}` | A: customer reference images/sketches | Read/write: owner `uid` or seller/admin claim. No public read. |
| `/orders/{orderId}/production/{file}` | C: seller manufacturing proofs/revisions/progress/QC/packaging | Write: seller/admin only. Read: seller/admin + the order's `customerId` (checked via a Firestore lookup in rules, or by mirroring `customerId` into the object's custom metadata at upload time for a cheaper rule check). |
| `/reviews/{reviewId}/{file}` (pending) | B: review photos before moderation | Read/write: uploading customer + seller/admin only — **not public**. |
| `/reviews-public/{reviewId}/{file}` | B: review photos after approval | A Cloud Function **copies** the approved file from the pending path to this public path on moderation approval. Public read; no public write. Keeping pending and public photos in physically separate paths means a rules mistake on one can't accidentally expose the other. |
| `/catalogue/{productId}/{file}` | Product catalogue images | Public read. Write: seller/admin only. |

Rationale for copy-on-approval (review photos) rather than a single path with a
status flag: it removes any possibility that a future rule change makes
*unapproved* photos public, since the public bucket path only ever contains
Function-written, already-approved content.

## 4. Private attachment delivery to the browser

- The client never constructs a guessable public download URL for private paths.
- For owner/seller viewing, the client requests a **time-limited signed URL** via
  a callable Cloud Function that re-checks Firestore ownership/role before
  issuing it (defense in depth on top of Storage rules, and lets us log access).
- Signed URLs are short-lived (minutes) and are not persisted in Firestore.

## 5. Input validation & abuse prevention

- File upload constraints enforced both client-side (immediate UX feedback) and
  **server-side** (Storage rules: `request.resource.size`, `contentType` allow-list
  of image/PDF types for design docs; Cloud Function re-validates on finalize).
- Firestore rules validate field presence/type/length on create for
  customer-writable documents (e.g. `customRequests`, `reviews` text length,
  `rating` in `[1,5]`) to reduce malformed/garbage data reaching the dashboard.
- Rate-limiting of custom request submissions / review submissions is deferred to
  a later phase (App Check + Function-level throttling) — flagged in
  `IMPLEMENTATION_PLAN.md` as not yet implemented.
- Firebase App Check is planned (not yet enabled) to reduce abuse from
  non-app clients hitting Firestore/Functions directly.

## 6. Audit logging

- Every role change, quotation revision, order status change, and review
  moderation decision is written to `auditLogs` by the Cloud Function performing
  the action — never by the client — so the log can't be bypassed or forged.

## 7. Secrets & configuration

- No Firebase API keys, service account keys, or project IDs are committed to
  the repository. Client-side Firebase config (`VITE_FIREBASE_*`) is read from
  environment variables and is not itself a secret (Firebase web config is
  inherently public — security is enforced by rules, not by hiding this config),
  but Admin SDK service-account credentials used by Cloud Functions/scripts are
  **never** placed in the client bundle, and must be supplied via Firebase's own
  Functions config/secret manager, not `.env` files committed to git.
- `.env*` is git-ignored from the first commit of this project.

## 8. Current status (Phase 1 — implemented and tested)

Role naming note: this document originally used `super_admin`; the
implementation uses `superAdmin` (camelCase) throughout — custom claims,
`roleDisplay`, rules, and Cloud Functions. Treat `superAdmin` as the
canonical spelling going forward.

- `firestore.rules` and `storage.rules` are written, default-deny, and
  covered by 26 passing automated tests (`npm run test:rules`) exercising all
  10 scenarios required for this phase — see §9 below.
- `functions/src/index.ts` implements `onUserCreated` (default `customer`
  claim on account creation), `bootstrapInitialAdmin` (one-time, secret-gated
  — see §9a), and `updateUserRole` (super-admin-only, audit-logged,
  re-verifies the caller's *live* Auth record rather than trusting a
  possibly-stale ID token claim, and blocks a caller from changing their own
  role). All three are covered by `tests/integration/auth-roles.test.ts`
  (7 passing tests) run against the real Auth + Firestore + Functions
  emulators.
- `src/lib/firebase.ts` never falls back to invented/placeholder credentials
  — missing env vars throw a descriptive error naming exactly which variable
  is missing and pointing at `docs/FIREBASE_SETUP.md`.
- Private Storage reads (`getPrivateFileObjectUrl` in
  `src/lib/firebase-storage.ts`) deliberately avoid `getDownloadURL()` for
  private paths, since that API embeds a long-lived access token in the URL
  itself that bypasses Storage Rules for anyone holding the link. Instead it
  reads bytes through the authenticated SDK (`getBytes`), so every access is
  still rules-checked, and hands back a short-lived, this-tab-only
  `URL.createObjectURL` reference.

## 9. Phase 1 test coverage

a. **`bootstrapInitialAdmin` as the only path to the first super admin.**
   Requires an authenticated caller, a secret known only to the project
   owner (`BOOTSTRAP_ADMIN_SECRET`, set via `firebase functions:secrets:set`,
   never committed), and succeeds at most once per project — enforced by an
   atomic Firestore transaction on `settings/bootstrap`, which Firestore
   rules make unreadable/unwritable by any client (§2). There is
   deliberately no UI for this — see `docs/FIREBASE_SETUP.md` §8 for the
   documented, owner-run procedure.

b. **Security rules test matrix** (`tests/rules/`, all passing):
   1. Unauthenticated read of a private `customRequests` doc — denied.
   2. Customer reads their own `users/{uid}` profile — allowed.
   3. Customer reads another customer's profile — denied.
   4. Customer attempts to set their own `roleDisplay` to `superAdmin` —
      denied (role only ever changes via Cloud Functions, which use the
      Admin SDK and bypass client rules entirely).
   5. Customer attempts to edit a product's price — denied.
   6. Customer attempts to read another customer's order — denied.
   7. Customer attempts to create a product document — denied.
   8. Customer attempts to upload directly to the public catalogue path —
      denied (Storage rules).
   9. An authenticated seller can edit a product, read any order, and
      upload a catalogue image — allowed.
   10. No client — including the review's own author or a seller — can
       write directly to `reviews-public/...`; only the (not-yet-built)
       moderation Cloud Function, via the Admin SDK, can populate it.

c. **Role-management integration tests** (`tests/integration/`, all
   passing): a new account receives the `customer` claim automatically; a
   wrong bootstrap secret is rejected; the correct secret succeeds exactly
   once and a second attempt is rejected; a non-admin calling
   `updateUserRole` is rejected; the bootstrapped admin can promote another
   account; and the admin cannot use `updateUserRole` to change their own
   role.

## 10. Known risks / unresolved items (carried forward, not fixed in Phase 1)

- **Custom claim staleness**: a demoted user's existing ID token still
  carries the old role claim until it naturally refreshes (Firebase tokens
  refresh roughly hourly, or on explicit `getIdToken(true)`).
  `updateUserRole` mitigates this for the *caller* side by re-checking the
  live Auth record, but the *target* user's own open browser session will
  still present stale claims to Firestore/Storage rules until their token
  refreshes or they re-authenticate. Acceptable for this phase; worth a
  forced sign-out-on-demotion mechanism in a later phase if it matters
  operationally.
- **App Check is not enabled** by default (optional site key, see
  `FIREBASE_SETUP.md` §4) — until it is configured for a real deployment,
  Firestore/Storage/Functions are reachable by any caller with a valid
  Firebase Auth session, from any client, not just this app.
- **No rate limiting** on registration, `bootstrapInitialAdmin` attempts (with
  the wrong secret), or any callable — still deferred to a later phase as
  originally planned.
- **`onUserCreated` region constraint** (`us-central1`, see
  `FIREBASE_SETUP.md` §7) is a Firebase platform limitation on blocking
  Auth triggers, not something this project can route around while still
  using that trigger type.
- **`updateOrderStatus` transition validation is intentionally simple**
  (any status to any different status, except out of the two terminal
  states `returned`/`cancelled`). A full transition graph (e.g. disallowing
  `shipped` → `new`) is a reasonable future refinement, not implemented.

## 11. Phase 3 — business-logic Cloud Functions (implemented and tested)

Five new server-trusted Cloud Functions, all requiring the live Auth record
re-check pattern already used by `updateUserRole` (`requireRole` /
`requireUid` in `functions/src/authHelpers.ts`):

- **`createQuotation`** (seller/admin only) — computes the full cost
  breakdown server-side (material, cutting, design, LED/electrical,
  finishing, installation, packaging, delivery, discount, tax) from raw
  paise inputs; the client never supplies a pre-computed subtotal, tax
  amount, or total. Tax is computed from a validated 0–100 rate, not
  accepted as a client-supplied amount.
- **`acceptQuotation`** (the quotation's own customer only) — the *only*
  way an `orders` document is ever created, inside one Firestore
  transaction: freezes a full snapshot of the quotation, validates it's
  still `sent` and not expired, and writes the order's first immutable
  `orderEvents` entry. `firestore.rules` denies all direct client writes to
  `orders`, and now additionally denies a client ever setting a quotation's
  own `status` to `accepted` directly (only `rejected` is client-writable) —
  acceptance must go through this Function so the order snapshot can never
  be skipped.
- **`updateOrderStatus`** (seller/admin only) — the only way `orders.status`
  changes after creation; writes an immutable `orderEvents` entry every
  time (rules deny update/delete on that subcollection unconditionally).
- **`recordPayment`** (seller/admin only) — manual cash/UPI/bank-transfer
  recording; `orders.paymentStatus` is recomputed from the actual sum of
  recorded `payments` documents, never trusted from the client.
- **`onReviewCreated`** (Firestore trigger, not callable) — the other half
  of the review-verification design from §9/§2: re-verifies server-side
  that the review's order belongs to its customer and is
  delivered/received, then is the *only* thing that ever flips
  `isVerifiedPurchase` to `true`.
- **`moderateReview`** (seller/admin only) — on approval, copies each
  pending photo from the private `/reviews/{reviewId}/...` Storage path to
  the public `/reviews-public/{reviewId}/...` path using the Admin SDK
  (`adminStorage` in `functions/src/admin.ts`) — the copy itself is a
  privileged operation `storage.rules` denies to every client, including
  the approving seller, matching the copy-on-approval design in §3.

Every one of these writes an `auditLogs` entry and, where relevant, creates
a `notifications` document for the affected user (`functions/src/
notifications.ts` — a plain internal helper, not itself a callable, since
notifications are never client-initiated).

Covered end-to-end by `tests/integration/business-flow.test.ts`: seller
creates a quotation → customer accepts it (order + snapshot created) →
seller transitions status twice (immutable history both times) → seller
records a payment (`paymentStatus` becomes `paid`) → customer submits a
review on the delivered order → the trigger verifies the purchase → seller
approves the review → the photo becomes readable at the public path. Also
covered: non-seller callers rejected at every seller-only step; a
quotation can't be accepted twice; a customer can't moderate a review.

## 12. Phase 4 — seller catalogue/dashboard foundation

- **`updateCustomRequestStatus`** (seller/admin only, new Cloud Function) —
  the application's seller UI never calls `customRequests.update()`
  directly for a status change; it always goes through this callable,
  which audit-logs the change and notifies the customer. `firestore.rules`
  still technically permits a direct seller write to `customRequests`
  (unchanged, consistent with `products`/`categories`/`materials` being
  direct seller-writable collections) — this Function is an
  application-level discipline, the same posture already documented for
  other seller-only collections, not an additional rules restriction.
  Restricted to `newStatus` in `['under_review', 'rejected']`; `quoted`
  is set only by `createQuotation`, `converted` only by a future
  acceptance flow.
- **New Storage path family**: `categories/{categoryId}/{file}` — public
  read, seller/admin write, identical shape to the existing
  `catalogue/{productId}/{file}` family, added so category images (Part 5
  of the seller catalogue UI) have a security-rules-backed home. Covered
  by the same `npm run test:rules` suite (3 new tests).
- **Product catalogue images** continue to use the existing
  `catalogue/{productId}/{file}` Storage path and `uploadFile`/
  `getPublicFileUrl` helpers in `src/lib/firebase-storage.ts` — no new
  upload mechanism was introduced. All of it is exercised against the
  Firebase Emulator Suite only, per the project's Spark-plan constraint;
  nothing was deployed to `shree-creation-2e768`.
- **Custom request attachment previews** in the new seller detail screen
  (`/seller/custom-requests/:id`) use the existing
  `getPrivateFileObjectUrl` helper (authenticated `getBytes` + a
  this-tab-only `URL.createObjectURL`), never a public download URL —
  consistent with the existing private-attachment delivery model in §4.
- 13 new Firestore rules tests + 3 new Storage rules tests (55 total, up
  from 42) cover: seller create/update on `categories`/`materials`,
  customer denied on both, archived categories unreadable by guests, a
  different customer denied from updating someone else's custom request
  status, and the new `categories/{id}/...` Storage path's public-read/
  seller-write shape.
- 5 new integration tests (26 total, up from 21) cover
  `updateCustomRequestStatus`: unauthenticated rejected, non-seller
  rejected, an invalid status value rejected, a seller's status change
  reflected in Firestore, and the resulting customer notification.

## 13. Order status lifecycle

`src/types/orderStatus.ts` / `functions/src/orderStatus.ts` (duplicated by
necessity — separate TypeScript programs, same tradeoff already accepted
for `Role`) define the canonical 22-state lifecycle: `new`,
`under_review`, `quotation_sent`, `revision_requested`, `approved`,
`confirmed`, `awaiting_material`, `design_pending`,
`awaiting_design_approval`, `in_production`, `quality_check`,
`ready_to_ship`, `shipped`, `out_for_delivery`, `delivered`, `received`,
`return_requested`, `return_approved`, `return_in_transit`, `returned`,
`cancelled`, `on_hold`. Reviews may be created once an order reaches
`delivered` or `received` (`REVIEWABLE_ORDER_STATUSES`); `returned` and
`cancelled` are terminal for `updateOrderStatus` (`TERMINAL_ORDER_STATUSES`).
