import { FieldValue } from 'firebase-admin/firestore'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { adminDb, adminStorage } from './admin'
import { writeAuditLog } from './auditLog'
import { requireRole } from './authHelpers'
import { createNotification } from './notifications'
import { REVIEWABLE_ORDER_STATUSES } from './orderStatus'
import { requireNonEmptyString, requireReviewOwnedStoragePath } from './validation'

/**
 * Firestore rules already restrict review creation to the order's own
 * customer on a delivered/received order, and force
 * isVerifiedPurchase=false / moderationStatus='pending' at write time (a
 * client can't set isVerifiedPurchase=true itself). This trigger is the
 * other half of that design from docs/SECURITY_PLAN.md: it re-verifies the
 * same condition server-side and is the ONLY thing that ever flips
 * isVerifiedPurchase to true, bypassing rules via the Admin SDK.
 */
export const onReviewCreated = onDocumentCreated({ document: 'reviews/{reviewId}', region: 'asia-south1' }, async (event) => {
  const snap = event.data
  if (!snap) return
  const review = snap.data()

  const orderSnap = await adminDb.collection('orders').doc(review.orderId).get()
  const order = orderSnap.data()
  const isLegitimate =
    orderSnap.exists && order?.customerId === review.customerId && REVIEWABLE_ORDER_STATUSES.includes(order?.status)

  if (isLegitimate) {
    await snap.ref.update({ isVerifiedPurchase: true })
  }

  // Notify the seller a review is pending moderation, verified or not —
  // moderation still happens either way.
  if (order?.sellerId) {
    await createNotification({
      userId: order.sellerId as string,
      channel: 'in_app',
      type: 'review_submitted',
      title: 'New review pending moderation',
      body: `A new ${review.rating}-star review was submitted and needs moderation.`,
      data: { reviewId: event.params.reviewId, productId: review.productId },
    })
  }
})

/**
 * Seller/admin-only moderation decision. On approval, copies each pending
 * photo from the private /reviews/{reviewId}/... path to the public
 * /reviews-public/{reviewId}/... path using the Admin SDK (Storage rules
 * deny this copy to every client, including the approving seller) — see
 * docs/SECURITY_PLAN.md §3 for why copy-on-approval, rather than a status
 * flag on one shared path, is the design here.
 */
export const moderateReview = onCall({ region: 'asia-south1' }, async (request) => {
  const uid = await requireRole(request, ['seller', 'superAdmin'])
  const data = request.data ?? {}
  const reviewId = requireNonEmptyString(data.reviewId, 'reviewId')
  const decision = data.decision

  if (decision !== 'approved' && decision !== 'rejected') {
    throw new HttpsError('invalid-argument', 'decision must be "approved" or "rejected".')
  }

  const reviewRef = adminDb.collection('reviews').doc(reviewId)
  const reviewSnap = await reviewRef.get()
  if (!reviewSnap.exists) {
    throw new HttpsError('not-found', 'Review not found.')
  }
  const review = reviewSnap.data()!
  const photos = Array.isArray(review.photos) ? review.photos : []

  let updatedPhotos = photos
  if (decision === 'approved' && photos.length > 0) {
    const bucket = adminStorage.bucket()
    // Validate every photo's storagePath actually belongs to THIS review
    // before copying anything — moderateReview uses the Admin SDK, which
    // bypasses storage.rules, so a forged storagePath (another customer's
    // custom-request attachment, another review's photo, path traversal)
    // would otherwise become publicly readable the moment a seller
    // approves this review. See docs/GEMINI_REVIEW_PHASE_4.md, SEC-02.
    const validatedPhotos = photos.map(
      (photo: { storagePath: string; publicUrl: string | null; status: string }) => ({
        ...photo,
        storagePath: requireReviewOwnedStoragePath(photo.storagePath, reviewId),
      }),
    )
    updatedPhotos = await Promise.all(
      validatedPhotos.map(async (photo) => {
        const fileName = photo.storagePath.split('/').pop()
        const publicPath = `reviews-public/${reviewId}/${fileName}`
        await bucket.file(photo.storagePath).copy(bucket.file(publicPath))
        const encodedPath = encodeURIComponent(publicPath)
        const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media`
        return { ...photo, status: 'approved', publicUrl }
      }),
    )
  } else if (decision === 'rejected') {
    updatedPhotos = photos.map((photo: { status: string }) => ({ ...photo, status: 'rejected' }))
  }

  await reviewRef.update({
    moderationStatus: decision,
    moderatedBy: uid,
    photos: updatedPhotos,
    updatedAt: FieldValue.serverTimestamp(),
  })

  await writeAuditLog({
    actorId: uid,
    actorRole: 'seller',
    action: 'review_moderated',
    targetType: 'review',
    targetId: reviewId,
    after: { decision },
  })

  await createNotification({
    userId: review.customerId as string,
    channel: 'in_app',
    type: 'review_moderated',
    title: decision === 'approved' ? 'Your review was published' : 'Your review was not approved',
    body:
      decision === 'approved'
        ? 'Thanks — your review and photos are now visible on the product page.'
        : 'Your review did not meet our moderation guidelines.',
    data: { reviewId },
  })

  return { ok: true, decision }
})
