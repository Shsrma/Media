import { HttpsError } from 'firebase-functions/v2/https'
import { checkReviewOwnedStoragePath } from './reviewPhotoPath'

/** Non-negative integer paise amount — the only numeric money shape trusted server-side. */
export function requirePaise(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isSafeInteger(value) || value < 0) {
    throw new HttpsError('invalid-argument', `${fieldName} must be a non-negative integer (paise).`)
  }
  return value
}

export function requirePositiveInt(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new HttpsError('invalid-argument', `${fieldName} must be a positive integer.`)
  }
  return value
}

export function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpsError('invalid-argument', `${fieldName} is required.`)
  }
  return value
}

export function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

/**
 * Throwing wrapper around the pure `checkReviewOwnedStoragePath` check (see
 * reviewPhotoPath.ts) for use inside moderateReview. Never trust
 * `photo.storagePath` as supplied by the client beyond this check.
 */
export function requireReviewOwnedStoragePath(storagePath: unknown, reviewId: string): string {
  const check = checkReviewOwnedStoragePath(storagePath, reviewId)
  if (!check.valid) {
    throw new HttpsError(check.code, check.reason)
  }
  return storagePath as string
}

export interface ShippingAddressInput {
  line1: string
  line2: string
  city: string
  state: string
  pincode: string
  country: string
}

export function requireShippingAddress(value: unknown): ShippingAddressInput {
  if (typeof value !== 'object' || value === null) {
    throw new HttpsError('invalid-argument', 'shippingAddress is required.')
  }
  const v = value as Record<string, unknown>
  return {
    line1: requireNonEmptyString(v.line1, 'shippingAddress.line1'),
    line2: typeof v.line2 === 'string' ? v.line2 : '',
    city: requireNonEmptyString(v.city, 'shippingAddress.city'),
    state: requireNonEmptyString(v.state, 'shippingAddress.state'),
    pincode: requireNonEmptyString(v.pincode, 'shippingAddress.pincode'),
    country: requireNonEmptyString(v.country, 'shippingAddress.country'),
  }
}
