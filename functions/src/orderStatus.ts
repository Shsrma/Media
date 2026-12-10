/**
 * Mirrors src/types/orderStatus.ts for the Cloud Functions project (a
 * separate TypeScript program — kept in sync by hand, not shared via a
 * package, same tradeoff already accepted for roles.ts/Role).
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

export const TERMINAL_ORDER_STATUSES: readonly OrderStatus[] = ['returned', 'cancelled']

export const REVIEWABLE_ORDER_STATUSES: readonly OrderStatus[] = ['delivered', 'received']
