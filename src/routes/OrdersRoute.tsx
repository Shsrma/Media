import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PackageCheck, ShoppingBag } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Alert } from '@/components/ui/alert'
import { useAuth } from '@/hooks/useAuth'
import { listMyOrdersPage } from '@/lib/repositories/orders'
import type { OrderDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; orders: (OrderDoc & { id: string })[] }

const PAYMENT_BADGE: Record<OrderDoc['paymentStatus'], 'warning' | 'default' | 'success' | 'muted'> = {
  unpaid: 'warning',
  partial: 'default',
  paid: 'success',
  refunded: 'muted',
}

export function OrdersRoute() {
  const { user } = useAuth()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!user) return
    let active = true
    listMyOrdersPage(user.uid, 25)
      .then((page) => {
        if (active) setState({ status: 'ready', orders: page.docs.map((d) => ({ ...d.data(), id: d.id })) })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load orders.' })
      })
    return () => {
      active = false
    }
  }, [user, reloadToken])

  function reload() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My orders</h1>
          <p className="text-sm text-muted-foreground">Track your catalogue and custom-cut orders.</p>
        </div>
        <Link to="/products">
          <Button type="button" variant="outline" size="sm">
            <ShoppingBag className="h-4 w-4" /> Continue shopping
          </Button>
        </Link>
      </div>

      {state.status === 'loading' && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <Alert variant="error">
          {state.message}
          <div className="mt-2">
            <Button type="button" size="sm" variant="outline" onClick={reload}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {state.status === 'ready' && state.orders.length === 0 && (
        <EmptyState
          icon={PackageCheck}
          title="No orders yet"
          description="Place an order from our catalogue to track it here."
          action={
            <Link to="/products">
              <Button type="button" size="sm">Browse catalogue</Button>
            </Link>
          }
        />
      )}

      {state.status === 'ready' && state.orders.length > 0 && (
        <div className="space-y-3">
          {state.orders.map((order) => (
            <Link key={order.id} to={`/orders/${order.id}`} className="block">
              <Card className="transition-colors hover:border-primary/50">
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">Order #{order.id.slice(0, 8)}</span>
                      <Badge variant="default">{order.status.replace(/_/g, ' ')}</Badge>
                      <Badge variant={PAYMENT_BADGE[order.paymentStatus]}>{order.paymentStatus}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {order.itemsSnapshot?.length ?? 0} item(s) ·{' '}
                      {order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString() : 'Just now'}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <span className="text-base font-bold text-primary">₹{(order.totalPaise / 100).toFixed(2)}</span>
                    <span className="text-xs font-medium text-primary">View details →</span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
