/**
 * Pure (no Firebase/Admin SDK imports) validation that a review photo's
 * Storage path genuinely belongs to the review being moderated. Wrapped by
 * `requireReviewOwnedStoragePath` in `validation.ts` for use inside
 * `moderateReview` (functions/src/reviews.ts), which uses the Admin SDK to
 * copy the file — bypassing storage.rules entirely — so this check is the
 * only thing standing between a forged `storagePath` (another customer's
 * custom-request attachment, another review's photo, a path-traversal
 * string) and that file becoming publicly readable. Kept dependency-free
 * so it can be unit-tested directly, without the Cloud Functions runtime.
 * See docs/GEMINI_REVIEW_PHASE_4.md, finding SEC-02.
 */
export type ReviewPhotoPathCheck =
  | { valid: true }
  | { valid: false; reason: string; code: 'invalid-argument' | 'failed-precondition' }

export function checkReviewOwnedStoragePath(storagePath: unknown, reviewId: string): ReviewPhotoPathCheck {
  if (typeof storagePath !== 'string' || storagePath.length === 0) {
    return { valid: false, code: 'invalid-argument', reason: 'A review photo is missing a valid storagePath.' }
  }
  if (storagePath.includes('..') || storagePath.includes('\\')) {
    return {
      valid: false,
      code: 'invalid-argument',
      reason: 'storagePath must not contain path traversal segments.',
    }
  }

  const expectedPrefix = `reviews/${reviewId}/`
  if (!storagePath.startsWith(expectedPrefix)) {
    return {
      valid: false,
      code: 'failed-precondition',
      reason: `storagePath must belong to review "${reviewId}" (expected prefix "${expectedPrefix}"); refusing to copy an unrelated file.`,
    }
  }

  const fileName = storagePath.slice(expectedPrefix.length)
  if (fileName.length === 0 || fileName.includes('/')) {
    return {
      valid: false,
      code: 'invalid-argument',
      reason: "storagePath must point directly to a single file under the review's own path, with no sub-paths.",
    }
  }

  return { valid: true }
}
