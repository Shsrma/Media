import type { Timestamp } from 'firebase/firestore'
import type { Role } from '@/types/auth'
import type { OrderStatus } from '@/types/orderStatus'

/**
 * Lightweight TypeScript mirrors of docs/DATABASE_SCHEMA.md. Only the shapes
 * needed by Phase 1 (users, settings, auditLogs) are wired to real service
 * functions right now — the rest are declared here so later phases build
 * against a single source of truth instead of ad hoc inline types.
 */

export interface WithTimestamps {
  createdAt: Timestamp
  updatedAt: Timestamp
}

export interface AuditLogDoc {
  actorId: string
  actorRole: Role | 'system'
  action: string
  targetType: string
  targetId: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  createdAt: Timestamp
}

export interface BootstrapSettingsDoc {
  completed: boolean
  bootstrappedUid?: string
  bootstrappedAt?: Timestamp
}

export interface CategoryDoc extends WithTimestamps {
  name: string
  slug: string
  description: string
  imageUrl: string
  parentId: string | null
  sortOrder: number
  isActive: boolean
}

export interface MaterialDoc extends WithTimestamps {
  name: string
  description: string
  unit: 'sheet' | 'sqft' | 'piece'
  costPerUnitPaise: number
  /** e.g. ['3mm', '5mm', '6mm'] — free-form so the seller can add new materials/thicknesses without a code change. */
  thicknesses: string[]
  isActive: boolean
  /** Seller-only context, never shown to customers. */
  internalNotes: string
}

export interface ProductDoc extends WithTimestamps {
  title: string
  slug: string
  description: string
  categoryId: string
  images: string[]
  basePricePaise: number
  /** Set only when the price is a range ("from – to"). Missing on older products. Never store cost price here: products are public. */
  maxPricePaise?: number | null
  type: 'catalogue' | 'custom_template'
  materialsAvailable: string[]
  /** Free-form thickness labels (e.g. ['3mm', '5mm']) independent of the materials collection — a product may offer a subset. */
  thicknessOptions: string[]
  dimensions: { widthCm: number | null; heightCm: number | null; depthCm: number | null; notes: string } | null
  customizable: boolean
  variantOptions: { name: string; values: string[] }[] | null
  stockQty: number | null
  availabilityStatus: 'in_stock' | 'made_to_order' | 'out_of_stock'
  isFeatured: boolean
  ratingAvg: number
  ratingCount: number
  isActive: boolean
}

export interface CustomRequestDoc extends WithTimestamps {
  customerId: string
  title: string
  description: string
  dimensions: { widthCm: number; heightCm: number; depthCm: number; notes: string }
  categoryId: string | null
  /** Free-text material preference (e.g. "Acrylic 5mm") — not a hard ref, the customer may not know the exact catalogue material. */
  materialPreference: string | null
  attachments: {
    storagePath: string
    fileName: string
    contentType: string
    sizeBytes: number
    uploadedAt: Timestamp
  }[]
  status: 'submitted' | 'under_review' | 'quoted' | 'converted' | 'rejected'
  quotationId: string | null
}

export interface QuotationLineItem {
  description: string
  materialId: string | null
  qty: number
  unitPricePaise: number
  totalPaise: number
}

/** Server-computed cost breakdown — see functions/src/quotations.ts createQuotation. */
export interface QuotationCostBreakdown {
  materialPaise: number
  cuttingPaise: number
  designPaise: number
  ledElectricalPaise: number
  finishingPaise: number
  installationPaise: number
  packagingPaise: number
  deliveryPaise: number
  discountPaise: number
  taxPaise: number
}

export interface QuotationDoc extends WithTimestamps {
  customRequestId: string | null
  customerId: string
  sellerId: string
  lineItems: QuotationLineItem[]
  costBreakdown: QuotationCostBreakdown
  subtotalPaise: number
  taxPaise: number
  totalPaise: number
  estimatedProductionDays: number
  dispatchEstimateAt: Timestamp
  validUntil: Timestamp
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'revised'
  revisionOf: string | null
  revisionNote: string | null
  orderId: string | null
}

export interface OrderDoc extends WithTimestamps {
  customerId: string
  sellerId: string | null
  source: 'catalogue' | 'custom'
  quotationSnapshot: Record<string, unknown> | null
  itemsSnapshot: Record<string, unknown>[]
  shippingAddress: Record<string, unknown>
  subtotalPaise: number
  shippingPaise: number
  taxPaise: number
  discountPaise: number
  totalPaise: number
  couponCode: string | null
  preferredPaymentMethod?: 'cash' | 'upi' | 'bank_transfer'
  status: OrderStatus
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded'
  designApproval: { status: 'pending' | 'approved' | 'changes_requested'; approvedAt: Timestamp | null; note: string } | null
}

export interface OrderEventDoc {
  type:
    | 'status_change'
    | 'note'
    | 'proof_uploaded'
    | 'revision_uploaded'
    | 'progress_photo'
    | 'qc_photo'
    | 'packaging_photo'
    | 'payment_recorded'
    | 'shipment_update'
  actorId: string
  fromStatus: OrderStatus | null
  toStatus: OrderStatus | null
  note: string | null
  attachments: Record<string, unknown>[] | null
  createdAt: Timestamp
}

export interface PaymentDoc {
  orderId: string
  method: 'cash' | 'upi' | 'bank_transfer'
  amountPaise: number
  referenceNote: string | null
  recordedBy: string
  recordedAt: Timestamp
}

export interface ShipmentDoc {
  orderId: string
  carrier: string | null
  trackingNumber: string | null
  status: 'pending' | 'dispatched' | 'in_transit' | 'delivered' | 'failed'
  statusHistory: { status: string; note: string; at: Timestamp }[]
  shippedAt: Timestamp | null
  deliveredAt: Timestamp | null
}

export interface ReviewPhoto {
  storagePath: string
  publicUrl: string | null
  status: 'pending' | 'approved' | 'rejected'
}

export interface ReviewDoc extends WithTimestamps {
  productId: string
  orderId: string
  customerId: string
  rating: number
  text: string
  photos: ReviewPhoto[]
  isVerifiedPurchase: boolean
  moderationStatus: 'pending' | 'approved' | 'rejected'
  moderatedBy: string | null
}

export interface NotificationDoc {
  userId: string
  channel: 'in_app' | 'push' | 'email'
  type: string
  title: string
  body: string
  data: Record<string, unknown>
  readAt: Timestamp | null
  createdAt: Timestamp
}

export interface CouponDoc {
  code: string
  discountType: 'flat' | 'percent'
  discountValue: number
  minOrderPaise: number | null
  validFrom: Timestamp
  validUntil: Timestamp
  usageLimit: number | null
  usedCount: number
  isActive: boolean
}
