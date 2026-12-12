import { describe, expect, it } from 'vitest'
import { isProductFormValid, slugify, validateProductForm } from '@/lib/validation/productValidation'

const validInput = {
  title: 'Acrylic Nameplate',
  slug: 'acrylic-nameplate',
  categoryId: 'cat1',
  description: 'A nice nameplate.',
  basePricePaise: 50000,
  stockQty: 10,
}

describe('validateProductForm', () => {
  it('accepts a fully valid product', () => {
    expect(validateProductForm(validInput)).toEqual({})
    expect(isProductFormValid(validInput)).toBe(true)
  })

  it('rejects an empty title', () => {
    const errors = validateProductForm({ ...validInput, title: '  ' })
    expect(errors.title).toBeDefined()
  })

  it('rejects a title longer than 140 characters', () => {
    const errors = validateProductForm({ ...validInput, title: 'a'.repeat(141) })
    expect(errors.title).toBeDefined()
  })

  it('rejects an invalid slug (uppercase/spaces)', () => {
    expect(validateProductForm({ ...validInput, slug: 'Acrylic Nameplate' }).slug).toBeDefined()
    expect(validateProductForm({ ...validInput, slug: '' }).slug).toBeDefined()
  })

  it('accepts a valid hyphenated slug', () => {
    expect(validateProductForm({ ...validInput, slug: 'mdf-wall-clock-2' }).slug).toBeUndefined()
  })

  it('requires a category', () => {
    expect(validateProductForm({ ...validInput, categoryId: '' }).categoryId).toBeDefined()
  })

  it('requires a description', () => {
    expect(validateProductForm({ ...validInput, description: '' }).description).toBeDefined()
  })

  it('rejects a zero or negative base price', () => {
    expect(validateProductForm({ ...validInput, basePricePaise: 0 }).basePricePaise).toBeDefined()
    expect(validateProductForm({ ...validInput, basePricePaise: -100 }).basePricePaise).toBeDefined()
  })

  it('rejects a null base price', () => {
    expect(validateProductForm({ ...validInput, basePricePaise: null }).basePricePaise).toBeDefined()
  })

  it('allows a null stock quantity (made-to-order)', () => {
    expect(validateProductForm({ ...validInput, stockQty: null }).stockQty).toBeUndefined()
  })

  it('rejects a negative stock quantity', () => {
    expect(validateProductForm({ ...validInput, stockQty: -1 }).stockQty).toBeDefined()
  })

  it('rejects a fractional stock quantity', () => {
    expect(validateProductForm({ ...validInput, stockQty: 1.5 }).stockQty).toBeDefined()
  })

  it('rejects negative or non-finite dimensions', () => {
    expect(
      validateProductForm({ ...validInput, dimensions: { widthCm: -1, heightCm: 10, depthCm: null, notes: '' } }).dimensions,
    ).toBeDefined()
    expect(
      validateProductForm({ ...validInput, dimensions: { widthCm: 10, heightCm: 20, depthCm: 0.5, notes: 'ok' } }).dimensions,
    ).toBeUndefined()
  })

  it('rejects variant options with blank names or empty values', () => {
    expect(validateProductForm({ ...validInput, variantOptions: [{ name: '', values: ['6in'] }] }).variantOptions).toBeDefined()
    expect(validateProductForm({ ...validInput, variantOptions: [{ name: 'Size', values: [] }] }).variantOptions).toBeDefined()
    expect(validateProductForm({ ...validInput, variantOptions: [{ name: 'Size', values: ['6in', '8in'] }] }).variantOptions).toBeUndefined()
  })
})

describe('slugify', () => {
  it('lowercases and hyphenates spaces', () => {
    expect(slugify('Acrylic Name Plate')).toBe('acrylic-name-plate')
  })

  it('strips punctuation', () => {
    expect(slugify('LED Board (6 in x 4 in)!')).toBe('led-board-6-in-x-4-in')
  })

  it('collapses repeated separators and trims leading/trailing hyphens', () => {
    expect(slugify('  -- MDF   Clock -- ')).toBe('mdf-clock')
  })
})
