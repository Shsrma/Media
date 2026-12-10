# Shree Creation — Project Baseline & Requirements Audit

**Status:** Greenfield project. This document is a baseline/requirements audit, not an
audit of an existing implementation.

## 1. Nature of this project

Shree Creation is being built as a **completely new application**, from an empty
repository, with a fresh Firebase backend.

- No prior source-code repository exists or is assumed to exist for this codebase.
- The previous website, https://shree-creation.netlify.app/, is used **only as a
  reference for existing business information** (business name, address, phone
  number, product categories, general look-and-feel inspiration).
- **No code, components, build tooling, database schema, or data from the old site
  has been cloned, imported, ported, or assumed reusable.**
- No Firebase project, credentials, or environment configuration from any prior
  system has been reused or assumed to exist. All Firebase configuration for this
  project must be created fresh and supplied by the business owner (see
  `DEPLOYMENT_PLAN.md` and `PROGRESS.md` for the exact list of missing config).
- No fake/sample products, customers, orders, or reviews have been created in this
  audit or in the initial scaffold. Any sample data used during development will be
  clearly marked as such and kept out of production.

## 2. Business baseline (source: owner-provided brief, cross-checked against the
   reference site for continuity only)

| Field | Value |
|---|---|
| Legal/trade name | Shree Creation (श्री क्रिएशन) |
| Address | 215-A, 200 Feet Bypass Road, Brij Mandal Colony, Jhotwara, Jaipur, Rajasthan 302012, India |
| Phone | +91 95490 04444 |
| Initial delivery area | Jaipur |
| Future delivery area | All India (phased rollout) |

### Business activities (product/service domains)
Laser cutting, acrylic cutting, MDF cutting, sunboard cutting, acrylic & MDF
nameplates, LED boards, neon signs, wall clocks, wall decorations, keyholders,
rangoli, customized cutouts, other customized decorative products.

These are a mix of **catalogue-style products** (clocks, keyholders, decor) and
**custom-manufactured products** (nameplates, neon signs, cutouts made to a
customer's own design/dimensions). The platform must support both flows from one
data model (see `DATABASE_SCHEMA.md`).

## 3. Core objective

A combined **e-commerce + custom manufacturing management platform** that lets:

- **Customers**: browse the catalogue, place orders, submit custom design requests
  with reference images, receive and approve quotations, track production and
  shipping, and leave reviews (with photos) on purchased products.
- **Sellers**: run the entire operation — catalogue, quotations, orders,
  production, shipping, manual payments, returns, review moderation — from one
  protected dashboard.
- **Super Admin**: everything a seller can do, plus user/role management, system
  settings, and audit visibility.

Payments are **manual only** at launch: cash, UPI, bank transfer, recorded by the
seller against an order. No online payment gateway is integrated in this phase.

## 4. Non-functional baseline requirements

- Trusted, backend-enforced authorization. Role (`customer` / `seller` /
  `super_admin`) is never client-assignable; it is set only via Firestore rules +
  Cloud Functions/custom claims, never via a client-writable profile field.
- Private customer attachments (custom-request references, sketches) must be
  readable only by their owner and authorized seller/admin accounts — never
  public.
- Public review photographs are a **separate, explicitly moderated** publication
  step — a photo a customer uploads to a review is not public until approved.
- Historical integrity: once an order is placed, the product/quotation data it was
  based on must be preserved as a **snapshot**, independent of later catalogue or
  quotation edits.
- Premium Liquid-Glass/Glassmorphism UI, dark and light themes, persisted theme
  preference, responsive + mobile bottom navigation, PWA installability.

## 5. Explicit out-of-scope for this phase

- No online payment gateway integration.
- No production deployment without explicit configuration + owner approval.
- No invented/placeholder Firebase project credentials.
- No fabricated product, customer, or order records.
- No claim of "done"/"working" for any feature not actually implemented and
  tested in this repository.

## 6. Audit conclusion

The working directory contained only `.git`, `.gitattributes`, and `LICENSE` prior
to this phase — confirmed empty of any application code. The project has been
initialized as a new React + TypeScript + Vite application. This document, together
with `SOFTWARE_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `ROUTE_MAP.md`,
`IMPLEMENTATION_PLAN.md`, `DEPLOYMENT_PLAN.md`, and `SECURITY_PLAN.md`, forms the
baseline against which all future implementation work will be measured. Progress
against this baseline is tracked in `PROGRESS.md`.
