export interface CategoryFormValues {
  name: string
  slug: string
  sortOrder?: number | null
}

export type CategoryFormErrors = Partial<Record<keyof CategoryFormValues, string>>

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function validateCategoryForm(values: CategoryFormValues): CategoryFormErrors {
  const errors: CategoryFormErrors = {}
  if (!values.name.trim()) {
    errors.name = 'Category name is required.'
  }
  if (!values.slug.trim()) {
    errors.slug = 'Slug is required.'
  } else if (!SLUG_PATTERN.test(values.slug.trim())) {
    errors.slug = 'Slug must be lowercase letters, numbers, and hyphens only.'
  }
  if (values.sortOrder !== undefined && values.sortOrder !== null) {
    if (!Number.isSafeInteger(values.sortOrder) || values.sortOrder < 0) {
      errors.sortOrder = 'Display order must be zero or a positive whole number.'
    }
  }
  return errors
}
