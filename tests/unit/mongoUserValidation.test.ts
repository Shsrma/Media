import { describe, expect, it } from 'vitest'
import { validateMongoUserInput } from '../../functions/src/db/schemas/user'

const VALID_INPUT = {
  firebaseUid: 'uid-123',
  email: 'customer@shree.local',
  name: 'Test Customer',
  role: 'customer',
  permissions: [],
}

describe('validateMongoUserInput', () => {
  it('accepts a fully valid input', () => {
    expect(validateMongoUserInput(VALID_INPUT)).toEqual([])
  })

  it('rejects a missing firebaseUid', () => {
    const errors = validateMongoUserInput({ ...VALID_INPUT, firebaseUid: '' })
    expect(errors.some((e) => e.field === 'firebaseUid')).toBe(true)
  })

  it('rejects a malformed email', () => {
    const errors = validateMongoUserInput({ ...VALID_INPUT, email: 'not-an-email' })
    expect(errors.some((e) => e.field === 'email')).toBe(true)
  })

  it('rejects an empty name', () => {
    const errors = validateMongoUserInput({ ...VALID_INPUT, name: '  ' })
    expect(errors.some((e) => e.field === 'name')).toBe(true)
  })

  it('rejects a name over 200 characters', () => {
    const errors = validateMongoUserInput({ ...VALID_INPUT, name: 'x'.repeat(201) })
    expect(errors.some((e) => e.field === 'name')).toBe(true)
  })

  it('rejects an invalid role, e.g. the retired "seller" or a forged "guest"', () => {
    expect(validateMongoUserInput({ ...VALID_INPUT, role: 'seller' }).some((e) => e.field === 'role')).toBe(true)
    expect(validateMongoUserInput({ ...VALID_INPUT, role: 'guest' }).some((e) => e.field === 'role')).toBe(true)
  })

  it('rejects an invalid permissions list', () => {
    const errors = validateMongoUserInput({ ...VALID_INPUT, permissions: ['not.a.permission'] })
    expect(errors.some((e) => e.field === 'permissions')).toBe(true)
  })

  it('rejects a non-object input', () => {
    expect(validateMongoUserInput(null)).toHaveLength(1)
    expect(validateMongoUserInput('a string')).toHaveLength(1)
  })
})
