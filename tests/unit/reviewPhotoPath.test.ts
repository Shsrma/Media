import { describe, expect, it } from 'vitest'
import { checkReviewOwnedStoragePath } from '../../functions/src/reviewPhotoPath'

const REVIEW_ID = 'reviewA'

describe('checkReviewOwnedStoragePath — SEC-02: moderateReview must never copy an unvalidated storagePath', () => {
  it('1. accepts a valid review-owned image path', () => {
    const result = checkReviewOwnedStoragePath(`reviews/${REVIEW_ID}/photo1.png`, REVIEW_ID)
    expect(result.valid).toBe(true)
  })

  it('2. rejects a custom-request attachment path', () => {
    const result = checkReviewOwnedStoragePath(`custom-requests/victimUid/req1/secret.pdf`, REVIEW_ID)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.code).toBe('failed-precondition')
  })

  it('3. rejects another review\'s image path', () => {
    const result = checkReviewOwnedStoragePath(`reviews/anotherReviewId/photo1.png`, REVIEW_ID)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.code).toBe('failed-precondition')
  })

  it('4. rejects a path containing ".."', () => {
    const result = checkReviewOwnedStoragePath(`reviews/${REVIEW_ID}/../${REVIEW_ID}/photo1.png`, REVIEW_ID)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.code).toBe('invalid-argument')
  })

  it('4b. rejects a traversal path even if it happens to start with the right prefix', () => {
    const result = checkReviewOwnedStoragePath(`reviews/${REVIEW_ID}/../../catalogue/prod1/hero.png`, REVIEW_ID)
    expect(result.valid).toBe(false)
  })

  it('5. rejects an empty storagePath', () => {
    const result = checkReviewOwnedStoragePath('', REVIEW_ID)
    expect(result.valid).toBe(false)
  })

  it('5b. rejects a malformed (non-string) storagePath', () => {
    expect(checkReviewOwnedStoragePath(undefined, REVIEW_ID).valid).toBe(false)
    expect(checkReviewOwnedStoragePath(null, REVIEW_ID).valid).toBe(false)
    expect(checkReviewOwnedStoragePath(42, REVIEW_ID).valid).toBe(false)
    expect(checkReviewOwnedStoragePath({ path: 'reviews/reviewA/x.png' }, REVIEW_ID).valid).toBe(false)
  })

  it('rejects a sub-path nested under the review\'s own prefix', () => {
    const result = checkReviewOwnedStoragePath(`reviews/${REVIEW_ID}/nested/photo1.png`, REVIEW_ID)
    expect(result.valid).toBe(false)
  })

  it('rejects a path that merely starts with the review id as a prefix of a different review', () => {
    // "reviewA2" starts with "reviewA" as a string, but is a different review id — the
    // trailing "/" in expectedPrefix must prevent this from matching.
    const result = checkReviewOwnedStoragePath(`reviews/${REVIEW_ID}2/photo1.png`, REVIEW_ID)
    expect(result.valid).toBe(false)
  })

  it('rejects a backslash-containing path (Windows-style traversal attempt)', () => {
    const result = checkReviewOwnedStoragePath(`reviews/${REVIEW_ID}/..\\..\\secret.png`, REVIEW_ID)
    expect(result.valid).toBe(false)
  })
})
