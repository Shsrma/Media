import { collection, getCountFromServer, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { runFirestoreOp, typedCollection } from '@/lib/firebase-firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { OrderDoc, OrderEventDoc } from '@/types/firestore'
import type { OrderStatus } from '@/types/orderStatus'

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

export async function countOrdersByStatusIn(statuses: readonly OrderStatus[]): Promise<number> {
  if (statuses.length === 0) return 0
  return runFirestoreOp(async () => {
    const snap = await getCountFromServer(
      query(typedCollection<OrderDoc>('orders'), where('status', 'in', statuses.slice(0, 30))),
    )
    return snap.data().count
  })
}

export async function countOrdersByPaymentStatusIn(
  statuses: readonly OrderDoc['paymentStatus'][],
): Promise<number> {
  if (statuses.length === 0) return 0
  return runFirestoreOp(async () => {
    const snap = await getCountFromServer(
      query(typedCollection<OrderDoc>('orders'), where('paymentStatus', 'in', statuses)),
    )
    return snap.data().count
  })
}

/**
 * Same as `countOrdersByPaymentStatusIn`, but excludes orders whose
 * lifecycle has already ended (`cancelled`/`returned`) — a cancelled or
 * returned order sitting at `paymentStatus: 'unpaid'` is not a real
 * "payment pending" item for the dashboard, it is closed business.
 * Firestore forbids combining two separate `in`/`not-in` clauses in one
 * query, so the exclusion can't be expressed as a single query; instead
 * this subtracts the (small, fixed) terminal-status counts from the total,
 * each as its own single-`in` + single-`==` query (allowed together).
 */
export async function countPendingPaymentOrdersExcludingTerminal(
  paymentStatuses: readonly OrderDoc['paymentStatus'][],
): Promise<number> {
  if (paymentStatuses.length === 0) return 0
  return runFirestoreOp(async () => {
    const [totalSnap, cancelledSnap, returnedSnap] = await Promise.all([
      getCountFromServer(query(typedCollection<OrderDoc>('orders'), where('paymentStatus', 'in', paymentStatuses))),
      getCountFromServer(
        query(typedCollection<OrderDoc>('orders'), where('paymentStatus', 'in', paymentStatuses), where('status', '==', 'cancelled')),
      ),
      getCountFromServer(
        query(typedCollection<OrderDoc>('orders'), where('paymentStatus', 'in', paymentStatuses), where('status', '==', 'returned')),
      ),
    ])
    return totalSnap.data().count - cancelledSnap.data().count - returnedSnap.data().count
  })
}
