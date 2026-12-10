# Software Architecture — Shree Creation

## 1. Technology stack

| Concern | Choice | Reason |
|---|---|---|
| Build tool | Vite | Fast dev server + HMR, native TS/ESM, simple PWA plugin ecosystem |
| Framework | React 19 + TypeScript | Type safety across a large multi-role domain model |
| Styling | Tailwind CSS | Utility-first, pairs with shadcn/ui, easy theme tokens for glassmorphism |
| Components | shadcn/ui (Radix primitives) | Accessible, unstyled primitives we theme ourselves — avoids a heavy opinionated UI kit |
| Motion | Framer Motion | Declarative transitions for glass panels, route transitions, carousels |
| Icons | lucide-react | Tree-shakeable, consistent stroke icon set |
| Routing | React Router v6 | Standard SPA routing, nested layouts, role-guarded routes |
| Auth | Firebase Authentication | Email/password + phone/Google providers, integrates with custom claims for roles |
| Database | Cloud Firestore | Document model fits catalogue/orders/quotations; real-time listeners for order status |
| File storage | Firebase Storage | Private per-owner paths for custom-request/manufacturing images, public paths for catalogue/approved review images |
| Server logic | Cloud Functions (2nd gen) | Role assignment, quotation→order transitions, order snapshotting, notification fan-out, signed URL issuance |
| Push | Firebase Cloud Messaging | Order/quotation status push notifications (web push) |
| Hosting | Firebase Hosting | Static SPA hosting + Cloud Functions/Hosting rewrites |

All versions pinned in `package.json` to the latest mutually-compatible stable
releases; no experimental/canary packages.

## 2. High-level architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Browser (PWA)                            │
│  React SPA (Vite build)                                          │
│   - React Router (role-guarded routes)                           │
│   - Feature modules (src/features/*)                             │
│   - Context/providers: Auth, Theme, Cart, Toast                   │
│   - Firebase client SDK (Auth, Firestore, Storage, FCM)           │
└───────────────┬───────────────────────────────┬──────────────────┘
                │ Firestore SDK (rules-enforced)  │ Storage SDK (rules-enforced)
                ▼                                 ▼
┌───────────────────────────────┐   ┌────────────────────────────────┐
│  Cloud Firestore               │   │  Firebase Storage               │
│  (see DATABASE_SCHEMA.md)      │   │  /private/{uid}/...              │
│                                 │   │  /orders/{orderId}/... (scoped)  │
│                                 │   │  /catalogue/... (public)         │
│                                 │   │  /reviews/{reviewId}/... (mixed) │
└───────────────┬────────────────┘   └───────────────┬──────────────────┘
                │ triggers                             │ triggers
                ▼                                       ▼
┌─────────────────────────────────────────────────────────────────┐
│  Cloud Functions                                                   │
│   - onUserCreate: assign default `customer` custom claim           │
│   - setUserRole (callable, admin-only): seller/admin promotion      │
│   - onQuotationAccepted: create order snapshot                     │
│   - onOrderStatusChange: write orderEvents, push notification       │
│   - onReviewPhotoUpload: virus/size check stub, moderation queue    │
│   - sendNotification: FCM + email dispatch                          │
│   - verifyPurchaseForReview: checks orders before allowing a review │
└─────────────────────────────────────────────────────────────────┘
```

## 3. Client-side structure

```
src/
  app/                  # App shell: router config, top-level providers
  components/
    ui/                 # shadcn/ui generated primitives (button, dialog, ...)
    layout/              # AppShell, Navbar, MobileBottomNav, Sidebar (seller)
    common/              # Shared presentational: ProductCard, SkeletonX, EmptyState
  context/               # AuthContext, ThemeContext, CartContext
  providers/             # Composition of context providers for main.tsx
  hooks/                 # useAuth, useFirestoreQuery, useUploadProgress, ...
  lib/
    firebase.ts          # Firebase app/service initialization (env-driven)
    utils.ts             # cn() and small helpers
  types/                 # Shared TS types mirroring Firestore schema
  routes/                # Route-level page components, grouped by role
  features/
    auth/                # Login, register, role-aware redirect
    products/            # Catalogue browse/detail, product admin CRUD
    categories/           # Category browse + admin CRUD
    cart/                 # Cart state + persistence
    checkout/             # Checkout flow (manual payment selection)
    custom-requests/      # Custom request form + image upload workflow (A)
    quotations/           # Quotation view/accept/revision request
    orders/               # Order list/detail/status timeline
    production/            # Seller production board, proof/revision uploads (C)
    shipping/              # Shipment tracking entry/display
    payments/               # Manual payment recording
    returns/                # Return request + resolution
    reviews/                # Review submission + photo upload (B), moderation
    notifications/          # In-app + FCM notification center
    dashboard/               # Seller dashboard (orders, quotations, production overview)
    admin/                   # Super admin: users/roles, settings, audit log viewer
```

Feature modules are self-contained: each owns its own components, hooks, and
Firestore access functions. Cross-feature sharing happens through `types/` and
`lib/`, not by importing one feature's internals from another.

## 4. Role-based access model

| Role | Assigned by | Capabilities |
|---|---|---|
| Guest | default (unauthenticated) | Browse catalogue, read approved reviews, register/login |
| Customer | self-registration | Everything Guest can, plus: cart/checkout, custom requests, quotation approval, own order/shipment tracking, reviews on own verified purchases |
| Seller | Super Admin only, via callable function | Everything Customer can on their own account, plus: catalogue/category/material/inventory CRUD, quotation creation/revision, order & production management, shipment entry, manual payment recording, return handling, review moderation, notification sending |
| Super Admin | bootstrap (first account) + existing admins | Everything Seller can, plus: user/role management, system settings, coupon management, audit log access |

Enforcement is **always server-trusted**:
- Firestore/Storage security rules read role from Firebase Auth **custom claims**,
  never from a client-writable Firestore field.
- Role changes happen only through an admin-gated callable Cloud Function
  (`setUserRole`) that re-checks the caller's own custom claim before writing
  another user's claim.
- The `users/{uid}` Firestore document mirrors the role for display/query
  convenience only; rules never trust it for authorization — they trust
  `request.auth.token.role`.

## 5. State & data flow

- **Server state** (products, orders, quotations, etc.) is read via Firestore
  SDK listeners/queries directly in feature hooks — no separate client-side cache
  layer is introduced at this stage (avoids premature complexity). If read
  patterns later demand it, a query cache (e.g. TanStack Query) can be layered in
  without changing the Firestore access functions' signatures.
- **Client-only state** (cart contents, theme, UI toggles) lives in React
  Context + `localStorage` persistence.
- **File uploads** go directly from the browser to Firebase Storage using
  resumable uploads, with progress reported into local component state; Storage
  paths are structured so security rules — not application code — are the
  enforcement boundary for who can read what.

## 6. Notifications

Three channels, one trigger model:
1. **In-app** (`notifications` collection, read via listener in the bell icon).
2. **Push** (FCM), for status changes while the app is closed.
3. **Email**, for quotations issued, order confirmations, shipment updates.
4. **WhatsApp** is communication-only (click-to-chat / shared order links) in this
   phase — no WhatsApp Business API automation is implemented yet; see
   `IMPLEMENTATION_PLAN.md`.

All are fanned out from Cloud Functions triggers on the relevant Firestore writes,
never fired directly from client code, so a client can't forge a notification.

## 7. PWA

`vite-plugin-pwa` (or an equivalent, manually-configured manifest + service
worker) provides installability, offline app-shell caching, and the FCM service
worker integration point. Business data (orders, catalogue) is **not** aggressively
cached offline in this phase — only the app shell — to avoid staleness in a system
where order/production status must be current.
