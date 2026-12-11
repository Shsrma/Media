import { describe, expect, it } from 'vitest'
import {
  canAssignPermissions,
  canChangeOwnRole,
  canModifyTarget,
  hasPermission,
  isValidMongoRole,
  isValidPermission,
  isValidPermissionList,
  MAX_ACTIVE_STAFF_ACCOUNTS,
} from '../../functions/src/mongoRoles'

describe('isValidMongoRole', () => {
  it('accepts every defined role', () => {
    expect(isValidMongoRole('godAdmin')).toBe(true)
    expect(isValidMongoRole('superAdmin')).toBe(true)
    expect(isValidMongoRole('staff')).toBe(true)
    expect(isValidMongoRole('customer')).toBe(true)
  })

  it('rejects the retired legacy role name and garbage input', () => {
    expect(isValidMongoRole('seller')).toBe(false)
    expect(isValidMongoRole('guest')).toBe(false)
    expect(isValidMongoRole(123)).toBe(false)
    expect(isValidMongoRole(null)).toBe(false)
  })
})

describe('isValidPermission / isValidPermissionList', () => {
  it('accepts a known permission and rejects an unknown one', () => {
    expect(isValidPermission('catalog.manage')).toBe(true)
    expect(isValidPermission('not.a.permission')).toBe(false)
  })

  it('validates a list only if every entry is valid', () => {
    expect(isValidPermissionList(['catalog.manage', 'orders.manage'])).toBe(true)
    expect(isValidPermissionList(['catalog.manage', 'bogus'])).toBe(false)
    expect(isValidPermissionList([])).toBe(true)
    expect(isValidPermissionList('catalog.manage')).toBe(false)
  })
})

describe('hasPermission', () => {
  it('godAdmin and superAdmin always pass, regardless of their granted list', () => {
    expect(hasPermission('godAdmin', [], 'staff.manage')).toBe(true)
    expect(hasPermission('superAdmin', [], 'staff.manage')).toBe(true)
  })

  it('staff must have the specific permission explicitly granted', () => {
    expect(hasPermission('staff', ['orders.manage'], 'orders.manage')).toBe(true)
    expect(hasPermission('staff', ['orders.manage'], 'payments.manage')).toBe(false)
    expect(hasPermission('staff', [], 'orders.manage')).toBe(false)
  })

  it('customer never has any staff permission, even if a list were somehow populated', () => {
    expect(hasPermission('customer', ['orders.manage'], 'orders.manage')).toBe(false)
  })
})

describe('canAssignPermissions', () => {
  it('only godAdmin and superAdmin may assign permissions', () => {
    expect(canAssignPermissions('godAdmin')).toBe(true)
    expect(canAssignPermissions('superAdmin')).toBe(true)
    expect(canAssignPermissions('staff')).toBe(false)
    expect(canAssignPermissions('customer')).toBe(false)
  })
})

describe('canModifyTarget', () => {
  it('godAdmin can modify superAdmin/staff/customer but not another godAdmin', () => {
    expect(canModifyTarget('godAdmin', 'superAdmin')).toBe(true)
    expect(canModifyTarget('godAdmin', 'staff')).toBe(true)
    expect(canModifyTarget('godAdmin', 'customer')).toBe(true)
    expect(canModifyTarget('godAdmin', 'godAdmin')).toBe(false)
  })

  it('superAdmin can only modify staff/customer, never godAdmin or another superAdmin', () => {
    expect(canModifyTarget('superAdmin', 'staff')).toBe(true)
    expect(canModifyTarget('superAdmin', 'customer')).toBe(true)
    expect(canModifyTarget('superAdmin', 'godAdmin')).toBe(false)
    expect(canModifyTarget('superAdmin', 'superAdmin')).toBe(false)
  })

  it('staff and customer can never modify anyone through this path', () => {
    expect(canModifyTarget('staff', 'customer')).toBe(false)
    expect(canModifyTarget('customer', 'customer')).toBe(false)
  })
})

describe('canChangeOwnRole', () => {
  it('rejects a caller targeting their own uid, including for godAdmin', () => {
    expect(canChangeOwnRole('uid-1', 'uid-1')).toBe(false)
  })

  it('allows a caller targeting a different uid', () => {
    expect(canChangeOwnRole('uid-1', 'uid-2')).toBe(true)
  })
})

describe('MAX_ACTIVE_STAFF_ACCOUNTS', () => {
  it('is exactly 5, per the project brief', () => {
    expect(MAX_ACTIVE_STAFF_ACCOUNTS).toBe(5)
  })
})
