/**
 * Legacy role type backing the existing Firebase Auth **custom claim**
 * (`request.auth.token.role`), still used to gate every Firestore-backed
 * Cloud Function (`customRequests.ts`, `orders.ts`, `payments.ts`,
 * `quotations.ts`, `reviews.ts`, `bootstrapInitialAdmin`/`updateUserRole` in
 * `index.ts`). Deliberately left unchanged in this run — see
 * `docs/MONGODB_MIGRATION_PLAN.md`: migrating these call sites to the new
 * MongoDB-backed role model (`mongoRoles.ts`) is a Run 2 item, not done here,
 * because each one needs individual verification under the new model rather
 * than a mechanical rename of a working, tested system.
 */
export type Role = 'customer' | 'seller' | 'superAdmin'

export const ROLES: readonly Role[] = ['customer', 'seller', 'superAdmin']

export function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}
