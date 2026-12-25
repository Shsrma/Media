import { validatePriceRange } from '@/lib/pricing'

export interface ProductFormValues {
  title: string
  slug: string
  categoryId: string
  description: string
  basePricePaise: number | null
  maxPricePaise?: number | null
  stockQty: number | null
  dimensions?: {
    widthCm: number | null
    heightCm: number | null
    depthCm: number | null
    notes: string
  } | null
  variantOptions?: { name: string; values: string[] }[] | null
}

export type ProductFormErrors = Partial<Record<keyof ProductFormValues, string>>

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Pure, framework-free validator used by ProductForm — kept separate so it
 * can be unit-tested without any DOM/React rendering infrastructure.
 */
export function validateProductForm(values: ProductFormValues): ProductFormErrors {
  const errors: ProductFormErrors = {}

  if (!values.title.trim()) {
    errors.title = 'Product name is required.'
  } else if (values.title.trim().length > 140) {
    errors.title = 'Product name must be 140 characters or fewer.'
  }

  if (!values.slug.trim()) {
    errors.slug = 'Slug is required.'
  } else if (!SLUG_PATTERN.test(values.slug.trim())) {
    errors.slug = 'Slug must be lowercase letters, numbers, and hyphens only (e.g. "acrylic-nameplate").'
  }

  if (!values.categoryId) {
    errors.categoryId = 'Choose a category.'
  }

  if (!values.description.trim()) {
    errors.description = 'A short description is required.'
  }

  if (values.basePricePaise === null || !Number.isFinite(values.basePricePaise)) {
    errors.basePricePaise = 'Base price is required.'
  } else if (!Number.isSafeInteger(values.basePricePaise) || values.basePricePaise <= 0) {
    errors.basePricePaise = 'Base price must be a positive amount.'
  } else {
    const rangeError = validatePriceRange(values.basePricePaise, values.maxPricePaise ?? null)
    if (rangeError) errors.maxPricePaise = rangeError
  }

  if (values.stockQty !== null) {
    if (!Number.isSafeInteger(values.stockQty) || values.stockQty < 0) {
      errors.stockQty = 'Inventory quantity must be zero or a positive whole number.'
    }
  }

  if (values.dimensions) {
    const dims = [values.dimensions.widthCm, values.dimensions.heightCm, values.dimensions.depthCm]
    if (dims.some((d) => d !== null && (!Number.isFinite(d) || d < 0))) {
      errors.dimensions = 'Dimensions must be zero or positive numbers.'
    }
  }

  if (values.variantOptions && values.variantOptions.length > 0) {
    const hasInvalidVariant = values.variantOptions.some(
      (v) => !v.name.trim() || v.values.length === 0,
    )
    if (hasInvalidVariant) {
      errors.variantOptions = 'Each variant option must have a name and at least one value.'
    }
  }

  return errors
}

export function isProductFormValid(values: ProductFormValues): boolean {
  return Object.keys(validateProductForm(values)).length === 0
}
