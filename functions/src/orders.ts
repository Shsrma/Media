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
import { optionalString, requireNonEmptyString, requirePositiveInt, requireShippingAddress } from './validation'

const CATALOGUE_PAYMENT_METHODS = ['cash', 'upi', 'bank_transfer'] as const
type CataloguePaymentMethod = (typeof CATALOGUE_PAYMENT_METHODS)[number]

function isValidPaymentMethod(value: unknown): value is CataloguePaymentMethod {
  return typeof value === 'string' && (CATALOGUE_PAYMENT_METHODS as readonly string[]).includes(value)
}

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

interface NormalizedOrderItemInput {
  productId: string
  quantity: number
  selectedMaterial: string | null
  selectedThickness: string | null
  selectedVariants: Record<string, string> | null
  customizationNote: string | null
}

function parseOrderItems(raw: unknown): NormalizedOrderItemInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new HttpsError('invalid-argument', 'items must be a non-empty array.')
  }
  if (raw.length > 50) {
    throw new HttpsError('invalid-argument', 'An order cannot contain more than 50 line items.')
  }

  return raw.map((entry, idx) => {
    if (typeof entry !== 'object' || entry === null) {
      throw new HttpsError('invalid-argument', `items[${idx}] must be an object.`)
    }
    const item = entry as Record<string, unknown>
    const productId = requireNonEmptyString(item.productId, `items[${idx}].productId`).trim()
    if (productId.includes('/')) {
      throw new HttpsError('invalid-argument', `items[${idx}].productId is invalid.`)
    }
    const quantity = requirePositiveInt(item.quantity, `items[${idx}].quantity`)
    if (quantity > 100) {
      throw new HttpsError('invalid-argument', `items[${idx}].quantity cannot exceed 100.`)
    }

    let selectedVariants: Record<string, string> | null = null
    if (item.selectedVariants && typeof item.selectedVariants === 'object' && !Array.isArray(item.selectedVariants)) {
      const cleaned: Record<string, string> = {}
      for (const [k, v] of Object.entries(item.selectedVariants as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim()) {
          cleaned[k.trim().slice(0, 80)] = v.trim().slice(0, 120)
        }
      }
      if (Object.keys(cleaned).length > 0) selectedVariants = cleaned
    }

    const rawNote = optionalString(item.customizationNote)
    return {
      productId,
      quantity,
      selectedMaterial: optionalString(item.selectedMaterial)?.trim().slice(0, 120) ?? null,
      selectedThickness: optionalString(item.selectedThickness)?.trim().slice(0, 80) ?? null,
      selectedVariants,
      customizationNote: rawNote ? rawNote.trim().slice(0, 500) : null,
    }
  })
}

/**
 * Customer-facing catalogue checkout. Always computes line totals, subtotal,
 * and final total server-side from live `products` documents in one Firestore
 * transaction, validates availability/stock, decrements `stockQty` atomically
 * when tracked, and freezes `itemsSnapshot` on the new order.
 */
export const placeCatalogueOrder = onCall({ region: 'asia-south1' }, async (request) => {
  const uid = requireUid(request)
  const data = request.data ?? {}
  const items = parseOrderItems(data.items)
  const shippingAddress = requireShippingAddress(data.shippingAddress)
  const paymentMethod = data.paymentMethod

  if (!isValidPaymentMethod(paymentMethod)) {
    throw new HttpsError('invalid-argument', 'paymentMethod must be one of cash, upi, bank_transfer.')
  }

  const orderRef = adminDb.collection('orders').doc()
  const uniqueProductIds = Array.from(new Set(items.map((item) => item.productId)))

  const { totalPaise, itemCount } = await adminDb.runTransaction(async (tx) => {
    // Firestore transactions require all reads before any writes.
    const productRefs = uniqueProductIds.map((id) => adminDb.collection('products').doc(id))
    const productSnaps = await Promise.all(productRefs.map((ref) => tx.get(ref)))
    const productMap = new Map<string, FirebaseFirestore.DocumentData>()

    for (let i = 0; i < uniqueProductIds.length; i += 1) {
      const snap = productSnaps[i]
      if (!snap.exists) {
        throw new HttpsError('not-found', `Product "${uniqueProductIds[i]}" was not found.`)
      }
      productMap.set(uniqueProductIds[i], snap.data()!)
    }

    // Aggregate quantities per productId so duplicate product rows with
    // different variant options are still checked against total stock.
    const requestedQtyByProduct = new Map<string, number>()
    for (const item of items) {
      requestedQtyByProduct.set(item.productId, (requestedQtyByProduct.get(item.productId) ?? 0) + item.quantity)
    }

    for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
      const product = productMap.get(productId)!
      if (product.isActive !== true) {
        throw new HttpsError('failed-precondition', `Product "${product.title ?? productId}" is not available.`)
      }
      if (product.availabilityStatus === 'out_of_stock') {
        throw new HttpsError('failed-precondition', `Product "${product.title ?? productId}" is out of stock.`)
      }
      // A price range has no single payable amount, so it needs a quote from the shop.
      if (typeof product.maxPricePaise === 'number' && product.maxPricePaise > product.basePricePaise) {
        throw new HttpsError('failed-precondition', `Please contact the shop for the final price of "${product.title ?? productId}".`)
      }
      if (typeof product.basePricePaise !== 'number' || !Number.isSafeInteger(product.basePricePaise) || product.basePricePaise <= 0) {
        throw new HttpsError('failed-precondition', `Product "${product.title ?? productId}" has invalid pricing.`)
      }
      if (product.stockQty !== null && product.stockQty !== undefined) {
        if (typeof product.stockQty !== 'number' || product.stockQty < totalQty) {
          throw new HttpsError(
            'failed-precondition',
            `Insufficient stock for "${product.title ?? productId}" (available: ${product.stockQty ?? 0}).`,
          )
        }
      }
    }

    let subtotalPaise = 0
    const itemsSnapshot = items.map((item) => {
      const product = productMap.get(item.productId)!
      const unitPricePaise = product.basePricePaise as number
      const lineTotalPaise = unitPricePaise * item.quantity
      subtotalPaise += lineTotalPaise
      const images = Array.isArray(product.images) ? product.images : []
      return {
        productId: item.productId,
        title: (product.title as string) ?? 'Product',
        slug: (product.slug as string) ?? '',
        imagePath: typeof images[0] === 'string' ? images[0] : null,
        unitPricePaise,
        quantity: item.quantity,
        lineTotalPaise,
        selectedMaterial: item.selectedMaterial,
        selectedThickness: item.selectedThickness,
        selectedVariants: item.selectedVariants,
        customizationNote: item.customizationNote,
      }
    })

    for (const [productId, totalQty] of requestedQtyByProduct.entries()) {
      const product = productMap.get(productId)!
      if (typeof product.stockQty === 'number') {
        const nextStock = product.stockQty - totalQty
        const updatePayload: Record<string, unknown> = {
          stockQty: nextStock,
          updatedAt: FieldValue.serverTimestamp(),
        }
        if (nextStock === 0 && product.availabilityStatus === 'in_stock') {
          updatePayload.availabilityStatus = 'out_of_stock'
        }
        tx.update(adminDb.collection('products').doc(productId), updatePayload)
      }
    }

    tx.set(orderRef, {
      customerId: uid,
      sellerId: null,
      source: 'catalogue',
      quotationSnapshot: null,
      itemsSnapshot,
      shippingAddress,
      preferredPaymentMethod: paymentMethod,
      subtotalPaise,
      shippingPaise: 0,
      taxPaise: 0,
      discountPaise: 0,
      totalPaise: subtotalPaise,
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
      note: `Order placed via catalogue checkout (preferred payment: ${paymentMethod.replace(/_/g, ' ')}).`,
      attachments: null,
      createdAt: FieldValue.serverTimestamp(),
    })

    return { totalPaise: subtotalPaise, itemCount: items.reduce((sum, it) => sum + it.quantity, 0) }
  })

  await writeAuditLog({
    actorId: uid,
    actorRole: 'customer',
    action: 'catalogue_order_placed',
    targetType: 'order',
    targetId: orderRef.id,
    after: { totalPaise, itemCount, paymentMethod },
  })

  await createNotification({
    userId: uid,
    channel: 'in_app',
    type: 'order_placed',
    title: 'Order placed',
    body: `Your order of ₹${(totalPaise / 100).toFixed(2)} has been received.`,
    data: { orderId: orderRef.id },
  })

  return { ok: true as const, orderId: orderRef.id, totalPaise }
})
