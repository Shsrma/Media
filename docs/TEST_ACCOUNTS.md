# Test Accounts — Local Development Only

**Run 2 update:** this seed script was actually executed end-to-end this run (Firebase Auth Emulator + a real local MongoDB replica set via the updated `npm run db:local` — see `docs/RUN_2_EXECUTION_REPORT.md` §2 and §7), not just type-checked as in Run 1. All six accounts below were created and verified correct (role/permissions/isActive) by reading the resulting MongoDB documents. A `deactivateStaffAccount` callable now exists (godAdmin/superAdmin only) to deactivate the `staff@shree.local`/`seller@shree.local` accounts if you need to free a seat for testing the 5-seat cap boundary — it releases the seat, revokes the account's Firebase refresh tokens, and writes an audit log entry.

Created by `npm --prefix functions run seed:dev` (wraps the script in `firebase emulators:exec --only auth --project demo-shree-creation` automatically — never run `tsx scripts/seedDevData.ts` directly, it will refuse to start without the emulator host variable that wrapper sets).

All six accounts exist only in the **local Firebase Auth emulator** and the **local/test MongoDB** you point `MONGODB_URI`/`MONGODB_DB_NAME` at (see `docs/MONGODB_SETUP.md`) — none of this ever touches `shree-creation-2e768` or a real MongoDB Atlas cluster.

| Role | Email | MongoDB role | Notes |
|---|---|---|---|
| God Admin | `godadmin@shree.local` | `godAdmin` | Every permission |
| Super Admin | `superadmin@shree.local` | `superAdmin` | Every permission |
| Staff | `staff@shree.local` | `staff` | `customers.view`, `reports.view` only |
| Seller operations | `seller@shree.local` | `staff` | Catalogue/categories/materials/requests/quotations/orders/production/payments/shipping/reviews — represents "seller" as staff permissions, per the project's role model (there is no separate seller account type) |
| Customer | `customer@shree.local` | `customer` | — |
| Second Customer | `customer2@shree.local` | `customer` | For testing that one customer cannot see another's data |

## Passwords

The seed script never hardcodes or commits a password:

- If you've set `SEED_PASSWORD_<EMAIL_WITH_UNDERSCORES>` (e.g. `SEED_PASSWORD_GODADMIN_SHREE_LOCAL`) in your shell/`.env.local`-equivalent before running the seed, that value is used.
- Otherwise, a random password is generated and **printed once to your terminal** when the script runs. It is never written to a file, never logged anywhere else, and never sent to any external service.

Re-running the seed script is safe (it's idempotent) — if an account already exists, its password is **not** changed or re-printed; only newly-created accounts get a freshly generated password shown.

## What this script does NOT do

It does **not** seed any business records (products, categories, custom requests, quotations, orders, etc.) into Firestore or MongoDB. See `docs/MONGODB_MIGRATION_PLAN.md` §4a for why — those collections have no MongoDB home yet, and seeding new business data into the Firestore collections being retired would contradict the project's migration boundary. Sample catalogue/workflow data generation is deferred to whichever future batch actually migrates those collections to MongoDB.

## Signing in locally

1. `npm run emulators` (starts the Auth/Firestore/Storage/Functions emulators)
2. `npm --prefix functions run seed:dev` (creates the six accounts above)
3. `npm run dev`, then sign in at `/login` with any of the emails above and the password shown in your terminal from step 2.
