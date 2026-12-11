/**
 * The new, MongoDB-authoritative five-tier hierarchy
 * (docs/SECURITY_PLAN.md §6, docs/MONGODB_MIGRATION_PLAN.md). This is
 * intentionally a separate type from the legacy `Role` in `roles.ts` — the
 * two are not interchangeable, and nothing here is a Firebase Auth custom
 * claim. `guest` is never persisted: it is simply the absence of
 * `request.auth`.
 *
 * Pure (no Firebase/Mongo imports) so it can be unit-tested directly.
 */
export type MongoRole = 'godAdmin' | 'superAdmin' | 'staff' | 'customer'

export const MONGO_ROLES: readonly MongoRole[] = ['godAdmin', 'superAdmin', 'staff', 'customer']

export function isValidMongoRole(value: unknown): value is MongoRole {
  return typeof value === 'string' && (MONGO_ROLES as readonly string[]).includes(value)
}

export const MAX_ACTIVE_STAFF_ACCOUNTS = 5

/**
 * Individually assignable staff permissions (project brief §6). Staff never
 * get an implicit "all permissions" grant — every permission must be
 * explicitly listed on their user document. godAdmin/superAdmin bypass
 * permission checks entirely (see `hasPermission` below) rather than having
 * every permission enumerated, since their authority is role-based, not
 * permission-based.
 */
export const PERMISSIONS = [
  'catalog.manage',
  'categories.manage',
  'materials.manage',
  'requests.manage',
  'quotations.manage',
  'orders.manage',
  'production.manage',
  'payments.manage',
  'shipping.manage',
  'returns.manage',
  'reviews.manage',
  'customers.view',
  'reports.view',
  'staff.manage',
] as const

export type Permission = (typeof PERMISSIONS)[number]

export function isValidPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value)
}

export function isValidPermissionList(value: unknown): value is Permission[] {
  return Array.isArray(value) && value.every(isValidPermission)
}

/**
 * godAdmin and superAdmin always pass — their authority comes from the role
 * itself (project brief §6: "Administrative access", "Complete platform
 * ownership"), not from an enumerated permission list. staff must have the
 * specific permission on their own user document. customer never has any
 * permission (customers act on their own records through separate,
 * ownership-scoped checks, not the staff permission system).
 */
export function hasPermission(role: MongoRole, grantedPermissions: readonly Permission[], required: Permission): boolean {
  if (role === 'godAdmin' || role === 'superAdmin') return true
  if (role !== 'staff') return false
  return grantedPermissions.includes(required)
}

/**
 * Staff can never grant themselves (or anyone) a permission they don't
 * already hold — "No self-assignment of permissions" (project brief §6).
 * Only godAdmin/superAdmin may set a staff member's permission list; this
 * function only expresses the rule, callers (`staffManagement.ts`) are
 * responsible for checking the caller's own role before calling it.
 */
export function canAssignPermissions(callerRole: MongoRole): boolean {
  return callerRole === 'godAdmin' || callerRole === 'superAdmin'
}

/**
 * "Super Admin cannot modify God Admin" and "God Admin cannot be demoted or
 * deleted by Super Admin or staff" (project brief §6) — expressed as a pure
 * rule so it can be unit-tested and reused by both the role-change and
 * account-disable code paths without duplicating the logic.
 */
export function canModifyTarget(callerRole: MongoRole, targetRole: MongoRole): boolean {
  if (callerRole === 'godAdmin') return targetRole !== 'godAdmin' // godAdmin cannot target another godAdmin either — see canChangeOwnRole
  if (callerRole === 'superAdmin') return targetRole === 'staff' || targetRole === 'customer'
  return false
}

/** No one may change their own role through the staff/role-management path — self-promotion is always rejected, even for godAdmin. */
export function canChangeOwnRole(callerUid: string, targetUid: string): boolean {
  return callerUid !== targetUid
}
