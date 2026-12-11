import { doc, getCountFromServer, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { runFirestoreOp, typedCollection } from '@/lib/firebase-firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { CustomRequestDoc } from '@/types/firestore'

export const customRequestsRepository = createRepository<CustomRequestDoc>('customRequests')

export function listMyCustomRequestsPage(
  customerId: string,
  pageSize: number,
  after?: Parameters<typeof customRequestsRepository.list>[0]['after'],
) {
  return customRequestsRepository.list({
    constraints: [where('customerId', '==', customerId)],
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize,
    after,
  })
}

export function listIncomingCustomRequestsPage(
  status: CustomRequestDoc['status'],
  pageSize: number,
  after?: Parameters<typeof customRequestsRepository.list>[0]['after'],
) {
  return customRequestsRepository.list({
    constraints: [where('status', '==', status)],
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize,
    after,
  })
}

/**
 * Seller/admin queue view — the whole collection is readable by sellers, so
 * (same tradeoff as products/categories) this fetches a single bounded page
 * and lets the UI search/filter client-side rather than query per status.
 */
export async function listAllCustomRequestsForSeller(maxItems = 300) {
  const result = await customRequestsRepository.list({
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize: maxItems,
  })
  return result.docs.map((d) => ({ ...d.data(), id: d.id }))
}

export async function countCustomRequestsByStatus(status: CustomRequestDoc['status']): Promise<number> {
  return runFirestoreOp(async () => {
    const snap = await getCountFromServer(
      query(typedCollection<CustomRequestDoc>('customRequests'), where('status', '==', status)),
    )
    return snap.data().count
  })
}

/** Rules require customerId == caller uid and status == 'submitted' on create. */
export async function createCustomRequest(
  input: Omit<CustomRequestDoc, 'createdAt' | 'updatedAt' | 'status' | 'quotationId'>,
): Promise<string> {
  const ref = doc(typedCollection<CustomRequestDoc>('customRequests'))
  await setDoc(ref, {
    ...input,
    status: 'submitted',
    quotationId: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  } as never)
  return ref.id
}
