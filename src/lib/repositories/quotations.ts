import { getCountFromServer, query, where } from 'firebase/firestore'
import { runFirestoreOp, typedCollection } from '@/lib/firebase-firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { QuotationDoc } from '@/types/firestore'

export const quotationsRepository = createRepository<QuotationDoc>('quotations')

export async function countQuotationsByStatus(status: QuotationDoc['status']): Promise<number> {
  return runFirestoreOp(async () => {
    const snap = await getCountFromServer(
      query(typedCollection<QuotationDoc>('quotations'), where('status', '==', status)),
    )
    return snap.data().count
  })
}

export function listMyQuotationsPage(
  customerId: string,
  pageSize: number,
  after?: Parameters<typeof quotationsRepository.list>[0]['after'],
) {
  return quotationsRepository.list({
    constraints: [where('customerId', '==', customerId)],
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize,
    after,
  })
}

/**
 * Rejecting a quotation needs no order to be created, so it's a direct,
 * rules-permitted Firestore write (customer flipping their own 'sent'
 * quotation to 'rejected', nothing else). Accepting is different — it must
 * create an order with a frozen snapshot, which a client write can never
 * be trusted to do correctly, so acceptance goes through the
 * `acceptQuotation` Cloud Function in `@/lib/functions-api` instead, not
 * this direct update.
 */
export async function rejectQuotation(quotationId: string): Promise<void> {
  await quotationsRepository.update(quotationId, { status: 'rejected' } as Partial<QuotationDoc>)
}
