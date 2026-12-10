# Route Map — Shree Creation

Legend: 🌐 Guest · 👤 Customer · 🛠 Seller · 👑 Super Admin (each tier includes
access of tiers to its left unless noted).

## Public / guest

| Path | Page | Access |
|---|---|---|
| `/` | Home (hero, carousels, categories) | 🌐 |
| `/products` | Catalogue browse + filters | 🌐 |
| `/products/:slug` | Product detail, reviews (approved only) | 🌐 |
| `/categories/:slug` | Category listing | 🌐 |
| `/about` | Business info (address, phone, story) | 🌐 |
| `/contact` | Contact + WhatsApp click-to-chat | 🌐 |
| `/login` | Login | 🌐 (redirects if authed) |
| `/register` | Register | 🌐 (redirects if authed) |

## Customer

| Path | Page |
|---|---|
| `/account` | Profile + addresses |
| `/cart` | Cart |
| `/checkout` | Checkout (manual payment method selection) |
| `/custom-requests/new` | New custom request form (multi-upload) |
| `/custom-requests` | My custom requests list |
| `/custom-requests/:id` | Request detail + status |
| `/quotations/:id` | View/accept/request-revision on a quotation |
| `/orders` | My orders |
| `/orders/:id` | Order detail: status timeline, production photos relevant to the order, shipment tracking, design approval action |
| `/orders/:id/review/:productId` | Submit review + photos (only if delivered & not yet reviewed) |
| `/notifications` | Notification center |

## Seller (prefix `/seller`)

| Path | Page |
|---|---|
| `/seller` | Dashboard overview (orders needing action, pending quotations, low stock) |
| `/seller/products` | Product list + create/edit |
| `/seller/products/new`, `/seller/products/:id/edit` | Catalogue image workflow |
| `/seller/categories` | Category CRUD |
| `/seller/materials` | Material CRUD |
| `/seller/inventory` | Inventory levels |
| `/seller/custom-requests` | Incoming custom request queue |
| `/seller/custom-requests/:id` | Review request, draft quotation |
| `/seller/quotations` | All quotations |
| `/seller/quotations/:id/edit` | Quotation editor / revision |
| `/seller/orders` | Order list + filters by status |
| `/seller/orders/:id` | Full order workspace: status update, production photo upload (proofs/revisions/progress/QC/packaging), payment recording, shipment entry |
| `/seller/returns` | Return requests queue |
| `/seller/reviews` | Review moderation queue |
| `/seller/coupons` | Coupon CRUD |
| `/seller/reports` | Sales/production reports |

## Super Admin (prefix `/admin`)

| Path | Page |
|---|---|
| `/admin/users` | User list, role assignment (seller/admin promotion via callable function) |
| `/admin/settings` | Store-wide settings |
| `/admin/audit-logs` | Audit log viewer |

Everything under `/seller/*` is also reachable by Super Admin.

## Route guarding

- A single `<ProtectedRoute roles={[...]}>` wrapper reads the resolved auth state
  (uid + custom-claim role) from `AuthContext`.
- Unauthenticated access to a customer/seller/admin route → redirect to `/login`
  with a `from` redirect target.
- Authenticated but wrong role → redirect to a `/403` page, not a silent failure.
- Route-level guarding is a UX convenience only — the real authorization boundary
  is Firestore/Storage security rules (see `SECURITY_PLAN.md`); no route guard is
  ever treated as sufficient access control on its own.
