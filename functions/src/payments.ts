import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { adminDb } from './admin'
import { writeAuditLog } from './auditLog'
import { requireRole } from './authHelpers'
import { createNotification } from './notifications'
import { requireNonEmptyString, requirePaise } from './validation'

const PAYMENT_METHODS = ['cash', 'upi', 'bank_transfer'] as const
type PaymentMethod = (typeof PAYMENT_METHODS)[number]

function isValidMethod(value: unknown): value is PaymentMethod {
  return typeof value === 'string' && (PAYMENT_METHODS as readonly string[]).includes(value)
}

/**
 * Manual-payment recording only (cash/UPI/bank transfer) — no online
 * payment gateway in this phase. Seller/admin only. Recomputes
 * `orders.paymentStatus` server-side from the actual sum of recorded
 * payments, rather than trusting any client-provided status.
 */
export const recordPayment = onCall({ region: 'asia-south1' }, async (request) => {
  const uid = await requireRole(request, ['seller', 'superAdmin'])
  const data = request.data ?? {}

  const orderId = requireNonEmptyString(data.orderId, 'orderId')
  const method = data.method
  if (!isValidMethod(method)) {
    throw new HttpsError('invalid-argument', 'method must be one of cash, upi, bank_transfer.')
  }
  const amountPaise = requirePaise(data.amountPaise, 'amountPaise')
  if (amountPaise === 0) {
    throw new HttpsError('invalid-argument', 'amountPaise must be greater than zero.')
  }
  const referenceNote = typeof data.referenceNote === 'string' ? data.referenceNote : null

  const orderRef = adminDb.collection('orders').doc(orderId)
  const orderSnap = await orderRef.get()
  if (!orderSnap.exists) {
    throw new HttpsError('not-found', 'Order not found.')
  }
  const order = orderSnap.data()!

  const paymentRef = adminDb.collection('payments').doc()
  await paymentRef.set({
    orderId,
    method,
    amountPaise,
    referenceNote,
    recordedBy: uid,
    recordedAt: FieldValue.serverTimestamp(),
  })

  const existingPayments = await adminDb.collection('payments').where('orderId', '==', orderId).get()
  const totalPaid = existingPayments.docs.reduce((sum, d) => sum + (d.data().amountPaise as number), 0)
  const totalPaise = order.totalPaise as number
  const paymentStatus = totalPaid <= 0 ? 'unpaid' : totalPaid >= totalPaise ? 'paid' : 'partial'

  await orderRef.update({ paymentStatus, updatedAt: FieldValue.serverTimestamp() })
  await orderRef.collection('orderEvents').add({
    type: 'payment_recorded',
    actorId: uid,
    fromStatus: null,
    toStatus: null,
    note: `${method} payment of ₹${(amountPaise / 100).toFixed(2)} recorded.`,
    attachments: null,
    createdAt: FieldValue.serverTimestamp(),
  })

  await writeAuditLog({
    actorId: uid,
    actorRole: 'seller',
    action: 'payment_recorded',
    targetType: 'order',
    targetId: orderId,
    after: { paymentId: paymentRef.id, amountPaise, method, paymentStatus },
  })

  await createNotification({
    userId: order.customerId as string,
    channel: 'in_app',
    type: 'payment_recorded',
    title: 'Payment recorded',
    body: `A ${method} payment of ₹${(amountPaise / 100).toFixed(2)} was recorded against your order.`,
    data: { orderId, paymentId: paymentRef.id },
  })

  return { ok: true, paymentId: paymentRef.id, paymentStatus }
})
