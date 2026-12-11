# Implementation Plan — Shree Creation

This plan sequences work into phases. **Only Phase 0 is executed in this initial
foundation stage.** Phases 1+ require explicit owner approval before starting,
per the development rules in the project brief.

## Phase 0 — Foundation (this stage)

- [x] Inspect working directory, confirm greenfield.
- [x] Scaffold Vite + React + TypeScript project.
- [x] Install core dependencies (React Router, Firebase SDK, Framer Motion,
      Lucide, Tailwind CSS, shadcn/ui prerequisites, PWA plugin).
- [x] Establish feature-based folder structure.
- [x] Write baseline documentation (this set of 8 files).
- [ ] Owner review and go-ahead for Phase 1.

## Phase 1 — Core infrastructure

- Firebase project creation (by owner) + `.env` wiring (`VITE_FIREBASE_*`).
- `src/lib/firebase.ts` client initialization.
- Tailwind theme tokens for the dark/light glassmorphism palette; shadcn/ui
  `init` + base component generation (button, input, dialog, card, sheet,
  dropdown-menu, tabs, toast/sonner, skeleton, avatar, badge).
- Theme switcher (dark/light) with persisted preference.
- `AuthContext` (Firebase Auth state + custom-claim role resolution).
- App shell: responsive navbar, mobile bottom nav, footer.
- React Router setup with `ProtectedRoute` per `ROUTE_MAP.md`.
- Firestore security rules v1 + Storage rules v1 (per `SECURITY_PLAN.md`),
  deployed to a dev Firebase project only.
- Cloud Functions scaffold (`functions/`): `onUserCreate`, `setUserRole`.

## Phase 2 — Catalogue & browsing

- `products`, `categories`, `materials` CRUD (seller) — **done, see Phase 4
  below** (built ahead of schedule at the owner's request). Public
  guest-facing browse/carousels/cards are still not built.
- Product carousels, product cards, skeleton loaders, empty states (guest-facing — not built).
- Seller catalogue image upload workflow (separate from custom-request/review
  workflows, public Storage path) — **done, see Phase 4**.

## Phase 3 — Cart, checkout, custom requests

- Cart context + persistence.
- Checkout flow with manual payment method selection (no gateway).
- Custom request form: multi-image upload with preview/remove, progress,
  description + dimensions, private Storage path.

## Phase 4 — Quotations & orders

- Seller quotation editor (from a custom request or ad hoc), revisions with
  `revisionOf` chaining.
- Customer quotation accept/reject/request-revision.
- `onQuotationAccepted` Function: creates the order with frozen
  `quotationSnapshot`/`itemsSnapshot`.
- Order list/detail, `orderEvents` timeline rendering.

## Phase 5 — Production, shipping, payments

- Seller production workspace: proof/revision/progress/QC/packaging photo
  upload, each written as an `orderEvents` entry with scoped attachments.
- Customer design approval action on proofs.
- Manual payment recording (`payments`), `paymentStatus` derivation.
- Shipment entry + status, customer-facing tracking view.

## Phase 6 — Reviews

- Review submission gated on delivered-order verification
  (`verifyPurchaseForReview` Function).
- Review photo upload (pending, private) + moderation queue (seller).
- Copy-on-approval to the public review photo path; public display on product
  pages with verified-purchase label.

## Phase 7 — Notifications

- `notifications` collection + in-app bell/inbox.
- FCM web push registration + `sendNotification` Function fan-out.
- Email notifications (provider TBD with owner — e.g. Firebase Extensions
  "Trigger Email" vs. a transactional email API).
- WhatsApp: click-to-chat links from order/quotation pages pointing at the
  business number; no Business API automation in this phase.

## Phase 4 — Seller dashboard & catalogue management (done — see docs/PROGRESS.md)

Pulled forward from Phase 8/2 at the owner's explicit request. Delivered:
seller dashboard overview (real aggregate counts), full product
catalogue management (CRUD, search/filter/pagination, archive/restore,
multi-image upload), category management (CRUD, archive/restore, display
order, images), material management (open-ended, no hardcoded list), and
a custom-request queue/detail view with an authorized
`updateCustomRequestStatus` Cloud Function. Quotation editor, order
workspace, and the customer-facing storefront are explicitly deferred to
later phases per the owner's instruction.

## Phase 8 — Reports, admin, returns, coupons, audit

- Reports/analytics (sales by period, production throughput).
- Returns workflow.
- Coupons CRUD + checkout application.
- Super Admin: user/role management UI, settings, audit log viewer.
- (Seller dashboard overview and catalogue/category/material management
  moved to Phase 4, above — done.)

## Phase 9 — PWA, polish, QA

- PWA manifest/service worker, installability, offline app-shell.
- Accessibility pass on forms/navigation.
- Cross-device responsive QA (mobile bottom nav, tablet, desktop).
- Firestore composite index deployment, security rules test suite.

## Phase 10 — Deployment

- Per `DEPLOYMENT_PLAN.md` — staging first, then production, each gated on
  explicit owner approval and confirmed external configuration.

## Explicitly not planned in any phase without separate owner request

- Online payment gateway integration.
- WhatsApp Business API automation (beyond click-to-chat).
- Multi-warehouse / multi-branch inventory.
