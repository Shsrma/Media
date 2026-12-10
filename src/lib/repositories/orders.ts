import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { createRepository } from '@/lib/repositories/createRepository'
import type { OrderDoc, OrderEventDoc } from '@/types/firestore'

/**
 * Orders are read-only from the client (Firestore rules deny all client
 * writes — see firestore.rules). Every mutation goes through a Cloud
 * Function in `@/lib/functions-api` instead.
 */
export const ordersRepository = createRepository<OrderDoc>('orders')

export function listMyOrdersPage(customerId: string, pageSize: number, after?: Parameters<typeof ordersRepository.list>[0]['after']) {
  return ordersRepository.list({
    constraints: [where('customerId', '==', customerId)],
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize,
    after,
  })
}

/**
 * Append-only, immutable status/production timeline for one order — rules
 * allow seller/admin create, never update/delete, and customer read-only
 * on their own order. Returned in natural chronological order.
 */
export function listenToOrderEvents(orderId: string, callback: (events: (OrderEventDoc & { id: string })[]) => void) {
  const q = query(collection(db, 'orders', orderId, 'orderEvents'), orderBy('createdAt', 'asc'))
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ ...(d.data() as OrderEventDoc), id: d.id })))
  })
}
