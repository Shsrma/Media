export interface MaterialFormValues {
  name: string
  unit: string
  costPerUnitPaise: number | null
}

export type MaterialFormErrors = Partial<Record<keyof MaterialFormValues, string>>

export function validateMaterialForm(values: MaterialFormValues): MaterialFormErrors {
  const errors: MaterialFormErrors = {}
  if (!values.name.trim()) {
    errors.name = 'Material name is required.'
  }
  if (!values.unit.trim()) {
    errors.unit = 'Unit is required.'
  }
  if (values.costPerUnitPaise === null || !Number.isSafeInteger(values.costPerUnitPaise) || values.costPerUnitPaise < 0) {
    errors.costPerUnitPaise = 'Cost per unit must be zero or a positive amount.'
  }
  return errors
}
