import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { adminDb } from './admin'
import { writeAuditLog } from './auditLog'
import { requireRole } from './authHelpers'
import { createNotification } from './notifications'
import { optionalString, requireNonEmptyString, requirePaise, requirePositiveInt } from './validation'

const MS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Computes the full quotation cost breakdown server-side — every line item
 * is a trusted paise amount re-validated here, never taken on faith from
 * the client payload beyond basic shape. Tax is computed from a rate
 * percentage, not accepted as a pre-computed amount, so a client can't
 * simply hand-pick an arbitrary tax figure.
 */
export const createQuotation = onCall({ region: 'asia-south1' }, async (request) => {
  const sellerId = await requireRole(request, ['seller', 'superAdmin'])
  const data = request.data ?? {}

  const customerId = requireNonEmptyString(data.customerId, 'customerId')
  const customRequestId = optionalString(data.customRequestId)

  const materialPaise = requirePaise(data.materialCostPaise, 'materialCostPaise')
  const cuttingPaise = requirePaise(data.cuttingCostPaise, 'cuttingCostPaise')
  const designPaise = requirePaise(data.designCostPaise, 'designCostPaise')
  const ledElectricalPaise = requirePaise(data.ledElectricalCostPaise, 'ledElectricalCostPaise')
  const finishingPaise = requirePaise(data.finishingCostPaise, 'finishingCostPaise')
  const installationPaise = requirePaise(data.installationCostPaise, 'installationCostPaise')
  const packagingPaise = requirePaise(data.packagingCostPaise, 'packagingCostPaise')
  const deliveryPaise = requirePaise(data.deliveryCostPaise, 'deliveryCostPaise')
  const discountPaise = requirePaise(data.discountPaise ?? 0, 'discountPaise')

  const taxRatePercent = data.taxRatePercent
  if (typeof taxRatePercent !== 'number' || !Number.isFinite(taxRatePercent) || taxRatePercent < 0 || taxRatePercent > 100) {
    throw new HttpsError('invalid-argument', 'taxRatePercent must be a number between 0 and 100.')
  }

  const estimatedProductionDays = requirePositiveInt(data.estimatedProductionDays, 'estimatedProductionDays')
  const validityDays = requirePositiveInt(data.validityDays ?? 7, 'validityDays')

  const subtotalPaise =
    materialPaise +
    cuttingPaise +
    designPaise +
    ledElectricalPaise +
    finishingPaise +
    installationPaise +
    packagingPaise +
    deliveryPaise

  if (discountPaise > subtotalPaise) {
    throw new HttpsError('invalid-argument', 'discountPaise cannot exceed the subtotal.')
  }

  const taxableAmount = subtotalPaise - discountPaise
  const taxPaise = Math.round((taxableAmount * taxRatePercent) / 100)
  const totalPaise = taxableAmount + taxPaise

  const now = Date.now()
  const validUntil = Timestamp.fromMillis(now + validityDays * MS_PER_DAY)
  const dispatchEstimateAt = Timestamp.fromMillis(now + estimatedProductionDays * MS_PER_DAY)

  const quotationRef = adminDb.collection('quotations').doc()
  await quotationRef.set({
    customRequestId,
    customerId,
    sellerId,
    lineItems: Array.isArray(data.lineItems) ? data.lineItems : [],
    costBreakdown: {
      materialPaise,
      cuttingPaise,
      designPaise,
      ledElectricalPaise,
      finishingPaise,
      installationPaise,
      packagingPaise,
      deliveryPaise,
      discountPaise,
      taxPaise,
    },
    subtotalPaise,
    taxPaise,
    totalPaise,
    estimatedProductionDays,
    dispatchEstimateAt,
    validUntil,
    status: 'sent',
    revisionOf: optionalString(data.revisionOf),
    revisionNote: optionalString(data.revisionNote),
    orderId: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  })

  if (customRequestId) {
    await adminDb
      .collection('customRequests')
      .doc(customRequestId)
      .set({ status: 'quoted', quotationId: quotationRef.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true })
  }

  await writeAuditLog({
    actorId: sellerId,
    actorRole: 'seller',
    action: 'quotation_created',
    targetType: 'quotation',
    targetId: quotationRef.id,
    after: { customerId, totalPaise, status: 'sent' },
  })

  await createNotification({
    userId: customerId,
    channel: 'in_app',
    type: 'quotation_received',
    title: 'New quotation received',
    body: `You have a new quotation totalling ₹${(totalPaise / 100).toFixed(2)}.`,
    data: { quotationId: quotationRef.id },
  })

  return { ok: true, quotationId: quotationRef.id, totalPaise }
})
