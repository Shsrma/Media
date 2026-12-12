import { describe, expect, it } from 'vitest'
import { validateCategoryForm } from '@/lib/validation/categoryValidation'

describe('validateCategoryForm', () => {
  it('accepts a valid category', () => {
    expect(validateCategoryForm({ name: 'Acrylic Products', slug: 'acrylic-products' })).toEqual({})
  })

  it('requires a name', () => {
    expect(validateCategoryForm({ name: '', slug: 'x' }).name).toBeDefined()
  })

  it('requires a slug', () => {
    expect(validateCategoryForm({ name: 'MDF', slug: '' }).slug).toBeDefined()
  })

  it('rejects a slug with spaces or uppercase letters', () => {
    expect(validateCategoryForm({ name: 'MDF', slug: 'MDF Products' }).slug).toBeDefined()
  })

  it('accepts a valid non-negative sortOrder and rejects negative or fractional values', () => {
    expect(validateCategoryForm({ name: 'MDF', slug: 'mdf', sortOrder: 0 }).sortOrder).toBeUndefined()
    expect(validateCategoryForm({ name: 'MDF', slug: 'mdf', sortOrder: -1 }).sortOrder).toBeDefined()
    expect(validateCategoryForm({ name: 'MDF', slug: 'mdf', sortOrder: 1.5 }).sortOrder).toBeDefined()
  })
})
