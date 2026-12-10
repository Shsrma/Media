import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { adminDb } from './admin'
import { writeAuditLog } from './auditLog'
import { requireRole, requireUid } from './authHelpers'
import { createNotification } from './notifications'
import {
  isValidOrderStatus,
  TERMINAL_ORDER_STATUSES,
  type OrderStatus,
} from './orderStatus'
import { requireNonEmptyString, requireShippingAddress } from './validation'

/**
 * Converts an accepted quotation into an order inside one transaction, with
 * a frozen snapshot of the quotation at acceptance time — later edits to
 * the quotation (there shouldn't be any once accepted, but this is the
 * guarantee regardless) or to any referenced product can never retroactively
 * change what the customer agreed to pay. This is the ONLY way an `orders`
 * document is ever created; Firestore rules deny all direct client writes
 * to `orders`.
 */
export const acceptQuotation = onCall({ region: 'asia-south1' }, async (request) => {
  const uid = requireUid(request)
  const data = request.data ?? {}
  const quotationId = requireNonEmptyString(data.quotationId, 'quotationId')
  const shippingAddress = requireShippingAddress(data.shippingAddress)

  const quotationRef = adminDb.collection('quotations').doc(quotationId)
  const orderRef = adminDb.collection('orders').doc()

  const result = await adminDb.runTransaction(async (tx) => {
    const quotationSnap = await tx.get(quotationRef)
    if (!quotationSnap.exists) {
      throw new HttpsError('not-found', 'Quotation not found.')
    }
    const quotation = quotationSnap.data()!

    if (quotation.customerId !== uid) {
      throw new HttpsError('permission-denied', 'This quotation does not belong to you.')
    }
    if (quotation.status !== 'sent') {
      throw new HttpsError('failed-precondition', `Quotation is not in a sendable state (status: ${quotation.status}).`)
    }
    if (quotation.validUntil?.toMillis?.() < Date.now()) {
      throw new HttpsError('failed-precondition', 'This quotation has expired.')
    }

    tx.update(quotationRef, {
      status: 'accepted',
      orderId: orderRef.id,
      updatedAt: FieldValue.serverTimestamp(),
    })

    tx.set(orderRef, {
      customerId: uid,
      sellerId: quotation.sellerId ?? null,
      source: quotation.customRequestId ? 'custom' : 'catalogue',
      quotationSnapshot: quotation,
      itemsSnapshot: quotation.lineItems ?? [],
      shippingAddress,
      subtotalPaise: quotation.subtotalPaise,
      shippingPaise: quotation.costBreakdown?.deliveryPaise ?? 0,
      taxPaise: quotation.taxPaise,
      discountPaise: quotation.costBreakdown?.discountPaise ?? 0,
      totalPaise: quotation.totalPaise,
      couponCode: null,
      status: 'new' satisfies OrderStatus,
      paymentStatus: 'unpaid',
      designApproval: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    })

    tx.set(orderRef.collection('orderEvents').doc(), {
      type: 'status_change',
      actorId: uid,
      fromStatus: null,
      toStatus: 'new',
      note: 'Order created from accepted quotation.',
      attachments: null,
      createdAt: FieldValue.serverTimestamp(),
    })

    return { sellerId: quotation.sellerId as string | null, totalPaise: quotation.totalPaise as number }
  })

  await writeAuditLog({
    actorId: uid,
    actorRole: 'customer',
    action: 'quotation_accepted',
    targetType: 'order',
    targetId: orderRef.id,
    after: { quotationId, totalPaise: result.totalPaise },
  })

  if (result.sellerId) {
    await createNotification({
      userId: result.sellerId,
      channel: 'in_app',
      type: 'quotation_accepted',
      title: 'Quotation accepted',
      body: 'A customer accepted a quotation — a new order has been created.',
      data: { orderId: orderRef.id },
    })
  }

  return { ok: true, orderId: orderRef.id }
})

/**
 * The only way an order's status changes. Seller/admin only. Writes an
 * immutable orderEvents entry (Firestore rules forbid update/delete on
 * orderEvents) so the status history can never be edited after the fact.
 *
 * Transition validation here is deliberately simple — any status to any
 * different status, except out of the two terminal states (`returned`,
 * `cancelled`). A full state-machine graph (e.g. disallowing `shipped` ->
 * `new`) is a reasonable future refinement, not implemented in this phase.
 */
export const updateOrderStatus = onCall({ region: 'asia-south1' }, async (request) => {
  const uid = await requireRole(request, ['seller', 'superAdmin'])
  const data = request.data ?? {}
  const orderId = requireNonEmptyString(data.orderId, 'orderId')
  const newStatus = data.newStatus

  if (!isValidOrderStatus(newStatus)) {
    throw new HttpsError('invalid-argument', 'newStatus is not a recognized order status.')
  }
  const note = typeof data.note === 'string' ? data.note : null

  const orderRef = adminDb.collection('orders').doc(orderId)

  const previousStatus = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef)
    if (!snap.exists) {
      throw new HttpsError('not-found', 'Order not found.')
    }
    const order = snap.data()!
    const fromStatus = order.status as OrderStatus

    if (fromStatus === newStatus) {
      throw new HttpsError('failed-precondition', 'Order is already in that status.')
    }
    if (TERMINAL_ORDER_STATUSES.includes(fromStatus)) {
      throw new HttpsError('failed-precondition', `Order is in a terminal status (${fromStatus}) and cannot be moved.`)
    }

    tx.update(orderRef, { status: newStatus, updatedAt: FieldValue.serverTimestamp() })
    tx.set(orderRef.collection('orderEvents').doc(), {
      type: 'status_change',
      actorId: uid,
      fromStatus,
      toStatus: newStatus,
      note,
      attachments: null,
      createdAt: FieldValue.serverTimestamp(),
    })

    return fromStatus
  })

  const orderSnap = await orderRef.get()
  const customerId = orderSnap.data()?.customerId as string | undefined

  await writeAuditLog({
    actorId: uid,
    actorRole: 'seller',
    action: 'order_status_changed',
    targetType: 'order',
    targetId: orderId,
    before: { status: previousStatus },
    after: { status: newStatus },
  })

  if (customerId) {
    await createNotification({
      userId: customerId,
      channel: 'in_app',
      type: 'order_status_changed',
      title: 'Order status updated',
      body: `Your order is now: ${newStatus}.`,
      data: { orderId, status: newStatus },
    })
  }

  return { ok: true, previousStatus, newStatus }
})
