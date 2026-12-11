import { describe, expect, it } from 'vitest'
import { validateMaterialForm } from '@/lib/validation/materialValidation'

describe('validateMaterialForm', () => {
  it('accepts a valid material', () => {
    expect(validateMaterialForm({ name: 'Acrylic', unit: 'sheet', costPerUnitPaise: 15000 })).toEqual({})
  })

  it('requires a name', () => {
    expect(validateMaterialForm({ name: '', unit: 'sheet', costPerUnitPaise: 100 }).name).toBeDefined()
  })

  it('requires a unit', () => {
    expect(validateMaterialForm({ name: 'MDF', unit: '', costPerUnitPaise: 100 }).unit).toBeDefined()
  })

  it('allows a zero cost', () => {
    expect(validateMaterialForm({ name: 'MDF', unit: 'sheet', costPerUnitPaise: 0 }).costPerUnitPaise).toBeUndefined()
  })

  it('rejects a negative cost', () => {
    expect(validateMaterialForm({ name: 'MDF', unit: 'sheet', costPerUnitPaise: -50 }).costPerUnitPaise).toBeDefined()
  })

  it('rejects a null cost', () => {
    expect(validateMaterialForm({ name: 'MDF', unit: 'sheet', costPerUnitPaise: null }).costPerUnitPaise).toBeDefined()
  })
})
