import { isValidMongoRole, isValidPermissionList, type MongoRole, type Permission } from '../../mongoRoles'

/**
 * The `users` collection — authoritative role/permission store (see
 * docs/MONGODB_MIGRATION_PLAN.md §4). `_id` is a MongoDB ObjectId (via the
 * driver), `firebaseUid` is a separate, uniquely-indexed field — never used
 * as `_id` directly, so the two ID spaces (Mongo's and Firebase Auth's)
 * stay decoupled, matching "use consistent ObjectId or UUID conventions"
 * without conflating them.
 */
export interface MongoUserDoc {
  firebaseUid: string
  email: string
  name: string
  role: MongoRole
  permissions: Permission[]
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface MongoUserInput {
  firebaseUid: string
  email: string
  name: string
  role: MongoRole
  permissions?: Permission[]
}

export interface UserValidationError {
  field: string
  message: string
}

/**
 * Pure (no MongoDB/Firebase imports) server-side validation — "validate all
 * incoming records on the server" (project brief §4). Never trusts a
 * frontend-supplied role or permission list without this check running
 * first.
 */
export function validateMongoUserInput(input: unknown): UserValidationError[] {
  const errors: UserValidationError[] = []
  if (typeof input !== 'object' || input === null) {
    return [{ field: 'root', message: 'Input must be an object.' }]
  }
  const value = input as Record<string, unknown>

  if (typeof value.firebaseUid !== 'string' || value.firebaseUid.length === 0) {
    errors.push({ field: 'firebaseUid', message: 'firebaseUid is required.' })
  }
  if (typeof value.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) {
    errors.push({ field: 'email', message: 'A valid email is required.' })
  }
  if (typeof value.name !== 'string' || value.name.trim().length === 0) {
    errors.push({ field: 'name', message: 'name is required.' })
  }
  if (typeof value.name === 'string' && value.name.length > 200) {
    errors.push({ field: 'name', message: 'name must be 200 characters or fewer.' })
  }
  if (!isValidMongoRole(value.role)) {
    errors.push({ field: 'role', message: 'role must be one of godAdmin, superAdmin, staff, customer.' })
  }
  if (value.permissions !== undefined && !isValidPermissionList(value.permissions)) {
    errors.push({ field: 'permissions', message: 'permissions must be an array of valid permission strings.' })
  }

  return errors
}
