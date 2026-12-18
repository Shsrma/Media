import { httpsCallable } from 'firebase/functions'
import { functions } from '@/lib/firebase'
import type { QuotationCostBreakdown } from '@/types/firestore'
import type { OrderStatus } from '@/types/orderStatus'

/**
 * Typed wrappers around the server-trusted Cloud Functions callables —
 * every sensitive business action (quotation math, order creation, status
 * transitions, payment recording, review moderation) is computed and
 * authorized server-side; the client only ever supplies raw inputs, never
 * the resulting totals/state (see docs/SECURITY_PLAN.md).
 */

export interface CreateQuotationInput {
  customerId: string
  customRequestId?: string | null
  materialCostPaise: number
  cuttingCostPaise: number
  designCostPaise: number
  ledElectricalCostPaise: number
  finishingCostPaise: number
  installationCostPaise: number
  packagingCostPaise: number
  deliveryCostPaise: number
  discountPaise?: number
  taxRatePercent: number
  estimatedProductionDays: number
  validityDays?: number
  lineItems?: unknown[]
  revisionOf?: string | null
  revisionNote?: string | null
}

export interface CreateQuotationResult {
  ok: true
  quotationId: string
  totalPaise: number
}

export const createQuotationFn = httpsCallable<CreateQuotationInput, CreateQuotationResult>(
  functions,
  'createQuotation',
)

export interface AcceptQuotationInput {
  quotationId: string
  shippingAddress: {
    line1: string
    line2?: string
    city: string
    state: string
    pincode: string
    country: string
  }
}

export const acceptQuotationFn = httpsCallable<AcceptQuotationInput, { ok: true; orderId: string }>(
  functions,
  'acceptQuotation',
)

export interface PlaceCatalogueOrderItemInput {
  productId: string
  quantity: number
  selectedMaterial?: string | null
  selectedThickness?: string | null
  selectedVariants?: Record<string, string> | null
  customizationNote?: string | null
}

export interface PlaceCatalogueOrderInput {
  items: PlaceCatalogueOrderItemInput[]
  shippingAddress: AcceptQuotationInput['shippingAddress']
  paymentMethod: 'cash' | 'upi' | 'bank_transfer'
}

export const placeCatalogueOrderFn = httpsCallable<
  PlaceCatalogueOrderInput,
  { ok: true; orderId: string; totalPaise: number }
>(functions, 'placeCatalogueOrder')

export interface UpdateOrderStatusInput {
  orderId: string
  newStatus: OrderStatus
  note?: string
}

export const updateOrderStatusFn = httpsCallable<
  UpdateOrderStatusInput,
  { ok: true; previousStatus: OrderStatus; newStatus: OrderStatus }
>(functions, 'updateOrderStatus')

export interface RecordPaymentInput {
  orderId: string
  method: 'cash' | 'upi' | 'bank_transfer'
  amountPaise: number
  referenceNote?: string
}

export const recordPaymentFn = httpsCallable<
  RecordPaymentInput,
  { ok: true; paymentId: string; paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded' }
>(functions, 'recordPayment')

export interface ModerateReviewInput {
  reviewId: string
  decision: 'approved' | 'rejected'
}

export const moderateReviewFn = httpsCallable<ModerateReviewInput, { ok: true; decision: string }>(
  functions,
  'moderateReview',
)

export interface BootstrapInitialAdminInput {
  secret: string
}

export const bootstrapInitialAdminFn = httpsCallable<BootstrapInitialAdminInput, { ok: true }>(
  functions,
  'bootstrapInitialAdmin',
)

export interface UpdateUserRoleInput {
  targetUid: string
  newRole: 'customer' | 'seller' | 'superAdmin'
}

export const updateUserRoleFn = httpsCallable<
  UpdateUserRoleInput,
  { ok: true; previousRole: string; newRole: string }
>(functions, 'updateUserRole')

export interface UpdateCustomRequestStatusInput {
  requestId: string
  newStatus: 'under_review' | 'rejected'
  note?: string
}

export const updateCustomRequestStatusFn = httpsCallable<
  UpdateCustomRequestStatusInput,
  { ok: true; previousStatus: string; newStatus: string }
>(functions, 'updateCustomRequestStatus')

export type MongoRole = 'godAdmin' | 'superAdmin' | 'staff' | 'customer'

export interface MongoUserProfile {
  firebaseUid: string
  email: string
  name: string
  role: MongoRole
  permissions: string[]
  isActive: boolean
}

export const bootstrapGodAdminFn = httpsCallable<{ secret: string }, { ok: true }>(functions, 'bootstrapGodAdmin')

export const createStaffAccountFn = httpsCallable<
  { email: string; permissions: string[] },
  { ok: true; firebaseUid: string }
>(functions, 'createStaffAccount')

export const updateStaffPermissionsFn = httpsCallable<
  { targetFirebaseUid: string; permissions: string[] },
  { ok: true }
>(functions, 'updateStaffPermissions')

export const deactivateStaffAccountFn = httpsCallable<
  { targetFirebaseUid: string },
  { ok: true }
>(functions, 'deactivateStaffAccount')

export const getMyProfileFn = httpsCallable<
  void,
  { ok: true; profile: MongoUserProfile }
>(functions, 'getMyProfile')

export type { QuotationCostBreakdown }
