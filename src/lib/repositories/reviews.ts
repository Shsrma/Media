import { doc, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { typedCollection } from '@/lib/firebase-firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { ReviewDoc } from '@/types/firestore'

export const reviewsRepository = createRepository<ReviewDoc>('reviews')

export function listApprovedReviewsForProductPage(
  productId: string,
  pageSize: number,
  after?: Parameters<typeof reviewsRepository.list>[0]['after'],
) {
  return reviewsRepository.list({
    constraints: [where('productId', '==', productId), where('moderationStatus', '==', 'approved')],
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize,
    after,
  })
}

export function listPendingReviewsPage(pageSize: number, after?: Parameters<typeof reviewsRepository.list>[0]['after']) {
  return reviewsRepository.list({
    constraints: [where('moderationStatus', '==', 'pending')],
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize,
    after,
  })
}

/**
 * Firestore rules enforce: customerId == caller, moderationStatus ==
 * 'pending', isVerifiedPurchase == false, rating in [1,5], and that the
 * referenced order belongs to the caller and is delivered/received. The
 * `onReviewCreated` Cloud Function trigger then flips isVerifiedPurchase to
 * true if it re-confirms the same condition server-side.
 */
export async function createReview(
  input: Pick<ReviewDoc, 'productId' | 'orderId' | 'customerId' | 'rating' | 'text' | 'photos'>,
): Promise<string> {
  const ref = doc(typedCollection<ReviewDoc>('reviews'))
  await setDoc(ref, {
    ...input,
    isVerifiedPurchase: false,
    moderationStatus: 'pending',
    moderatedBy: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  } as never)
  return ref.id
}
