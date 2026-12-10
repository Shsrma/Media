/**
 * Canonical order status lifecycle. Machine-readable snake_case values are
 * the source of truth stored in Firestore; `ORDER_STATUS_LABELS` maps them
 * to the human-readable names from docs/IMPLEMENTATION_PLAN.md /
 * the Phase 3 brief, for display only.
 *
 * Mirrored in functions/src/orderStatus.ts (the Cloud Functions project is
 * a separate TypeScript program with its own build, so this is duplicated
 * rather than shared via a package — keep both lists in sync by hand).
 */
export const ORDER_STATUSES = [
  'new',
  'under_review',
  'quotation_sent',
  'revision_requested',
  'approved',
  'confirmed',
  'awaiting_material',
  'design_pending',
  'awaiting_design_approval',
  'in_production',
  'quality_check',
  'ready_to_ship',
  'shipped',
  'out_for_delivery',
  'delivered',
  'received',
  'return_requested',
  'return_approved',
  'return_in_transit',
  'returned',
  'cancelled',
  'on_hold',
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export function isValidOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value)
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'New',
  under_review: 'Under review',
  quotation_sent: 'Quotation sent',
  revision_requested: 'Revision requested',
  approved: 'Approved',
  confirmed: 'Confirmed',
  awaiting_material: 'Awaiting material',
  design_pending: 'Design pending',
  awaiting_design_approval: 'Awaiting design approval',
  in_production: 'In production',
  quality_check: 'Quality check',
  ready_to_ship: 'Ready to ship',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  received: 'Received',
  return_requested: 'Return requested',
  return_approved: 'Return approved',
  return_in_transit: 'Return in transit',
  returned: 'Returned',
  cancelled: 'Cancelled',
  on_hold: 'On hold',
}

/** Terminal states a seller cannot move an order out of via updateOrderStatus. */
export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = ['returned', 'cancelled']

/** Statuses a review may be written against — order must have reached one of these. */
export const REVIEWABLE_ORDER_STATUSES: readonly OrderStatus[] = ['delivered', 'received']
