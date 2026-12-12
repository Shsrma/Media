import { useEffect, useState } from 'react'
import { countActiveProducts, countAllProducts } from '@/lib/repositories/products'
import { countCustomRequestsByStatus } from '@/lib/repositories/customRequests'
import { countQuotationsByStatus } from '@/lib/repositories/quotations'
import { countOrdersByStatusIn, countPendingPaymentOrdersExcludingTerminal } from '@/lib/repositories/orders'
import { ORDER_STATUSES, TERMINAL_ORDER_STATUSES } from '@/types/orderStatus'

export interface SellerDashboardStats {
  totalProducts: number
  activeProducts: number
  newCustomRequests: number
  pendingQuotations: number
  activeOrders: number
  ordersInProduction: number
  ordersAwaitingDispatch: number
  pendingPayments: number
}

const NON_ACTIVE_STATUSES = new Set([...TERMINAL_ORDER_STATUSES, 'delivered', 'received'])
const ACTIVE_ORDER_STATUSES = ORDER_STATUSES.filter((s) => !NON_ACTIVE_STATUSES.has(s))

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; data: SellerDashboardStats }

function fetchStats(): Promise<SellerDashboardStats> {
  return Promise.all([
    countAllProducts(),
    countActiveProducts(),
    countCustomRequestsByStatus('submitted'),
    countQuotationsByStatus('sent'),
    countOrdersByStatusIn(ACTIVE_ORDER_STATUSES),
    countOrdersByStatusIn(['in_production']),
    countOrdersByStatusIn(['ready_to_ship']),
    countPendingPaymentOrdersExcludingTerminal(['unpaid', 'partial']),
  ]).then(
    ([
      totalProducts,
      activeProducts,
      newCustomRequests,
      pendingQuotations,
      activeOrders,
      ordersInProduction,
      ordersAwaitingDispatch,
      pendingPayments,
    ]) => ({
      totalProducts,
      activeProducts,
      newCustomRequests,
      pendingQuotations,
      activeOrders,
      ordersInProduction,
      ordersAwaitingDispatch,
      pendingPayments,
    }),
  )
}

/**
 * Note on shape: the data-fetch here is intentionally inlined as a .then()/
 * .catch() chain directly in the effect body (not delegated to a separately
 * named async function called from the effect) — eslint-plugin-react-hooks'
 * set-state-in-effect rule treats a directly-invoked local function as
 * "setState synchronously reachable from an effect" even when every setState
 * inside it is itself inside a .then()/.catch(), but it does not flag
 * setState inside callbacks passed inline to a Promise right in the effect
 * body (the same shape the rule's own guidance recommends: "calling setState
 * in a callback function"). `reload` is a normal function because it is
 * only ever called from a button's onClick, never from an effect, so the
 * rule does not apply to it.
 */
export function useSellerDashboardStats() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let active = true
    fetchStats()
      .then((data) => {
        if (active) setState({ status: 'success', data })
      })
      .catch((error: unknown) => {
        if (active) {
          setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load dashboard stats.' })
        }
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  function reload() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  return { ...state, reload }
}
