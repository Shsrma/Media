import { doc, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { typedCollection } from '@/lib/firebase-firestore'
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
