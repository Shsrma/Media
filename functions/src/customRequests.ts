import { FieldValue } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { adminDb } from './admin'
import { writeAuditLog } from './auditLog'
import { requireRole } from './authHelpers'
import { createNotification } from './notifications'
import { requireNonEmptyString } from './validation'

/**
 * Statuses a seller may move a custom request into through this callable.
 * 'quoted' is set only by createQuotation (it always comes with a
 * quotationId) and 'converted' is set only when the resulting quotation's
 * order is created — neither is a free-standing status change, so neither
 * is reachable here.
 */
const SELLER_SETTABLE_STATUSES = ['under_review', 'rejected'] as const
type SellerSettableStatus = (typeof SELLER_SETTABLE_STATUSES)[number]

function isSellerSettableStatus(value: unknown): value is SellerSettableStatus {
  return typeof value === 'string' && (SELLER_SETTABLE_STATUSES as readonly string[]).includes(value)
}

/**
 * The only authorized way a seller/admin changes a custom request's status.
 * Firestore rules still permit a direct seller write as a defense-in-depth
 * fallback (consistent with categories/materials/products), but the client
 * application only ever calls this Function, so every status change here is
 * audit-logged and notifies the customer — a direct rules-level write from
 * outside this app would not get either.
 */
export const updateCustomRequestStatus = onCall({ region: 'asia-south1' }, async (request) => {
  const sellerId = await requireRole(request, ['seller', 'superAdmin'])
  const data = request.data ?? {}

  const requestId = requireNonEmptyString(data.requestId, 'requestId')
  const newStatus = data.newStatus
  if (!isSellerSettableStatus(newStatus)) {
    throw new HttpsError('invalid-argument', `newStatus must be one of: ${SELLER_SETTABLE_STATUSES.join(', ')}.`)
  }
  const note = typeof data.note === 'string' ? data.note.trim().slice(0, 1000) : null

  const requestRef = adminDb.collection('customRequests').doc(requestId)
  const snap = await requestRef.get()
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Custom request does not exist.')
  }
  const before = snap.data()!
  const previousStatus = before.status as string

  await requestRef.update({ status: newStatus, updatedAt: FieldValue.serverTimestamp() })

  await writeAuditLog({
    actorId: sellerId,
    actorRole: 'seller',
    action: 'custom_request_status_changed',
    targetType: 'customRequest',
    targetId: requestId,
    before: { status: previousStatus },
    after: { status: newStatus, note },
  })

  await createNotification({
    userId: before.customerId as string,
    channel: 'in_app',
    type: 'custom_request_status_changed',
    title: 'Your custom request was updated',
    body: `Your request "${before.title as string}" is now ${newStatus.replace(/_/g, ' ')}.`,
    data: { requestId },
  })

  return { ok: true, previousStatus, newStatus }
})
