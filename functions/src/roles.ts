export type Role = 'customer' | 'seller' | 'superAdmin'

export const ROLES: readonly Role[] = ['customer', 'seller', 'superAdmin']

export function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}
