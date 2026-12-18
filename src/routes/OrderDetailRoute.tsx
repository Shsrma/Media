import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Clock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { listenToOrderEvents, ordersRepository } from '@/lib/repositories/orders'
import type { OrderDoc, OrderEventDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; order: OrderDoc & { id: string } }

function OrderDetailInner({ id }: { id: string }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [events, setEvents] = useState<(OrderEventDoc & { id: string })[]>([])

  useEffect(() => {
    let active = true
    ordersRepository
      .get(id)
      .then((order) => {
        if (active) setState(order ? { status: 'ready', order } : { status: 'not-found' })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load order.' })
      })
    const unsubscribe = listenToOrderEvents(id, (nextEvents) => {
      if (active) setEvents(nextEvents)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [id])

  if (state.status === 'loading') {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (state.status === 'not-found') {
    return <Alert variant="error">Order not found.</Alert>
  }

  if (state.status === 'error') {
    return <Alert variant="error">{state.message}</Alert>
  }

  const { order } = state
  const addr = order.shippingAddress as Record<string, string | undefined>

  return (
    <div className="space-y-6">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to my orders
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Order #{order.id.slice(0, 8)}</h1>
          <p className="text-xs text-muted-foreground">
            Placed {order.createdAt?.toDate ? order.createdAt.toDate().toLocaleString() : 'just now'}
          </p>
        </div>
        <div className="flex gap-2">
          <Badge variant="default">{order.status.replace(/_/g, ' ')}</Badge>
          <Badge variant={order.paymentStatus === 'paid' ? 'success' : 'warning'}>{order.paymentStatus}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border/60">
              {(order.itemsSnapshot ?? []).map((rawItem, idx) => {
                const item = rawItem as Record<string, unknown>
                const unitPrice = typeof item.unitPricePaise === 'number' ? item.unitPricePaise : 0
                const qty = typeof item.quantity === 'number' ? item.quantity : 1
                const lineTotal = typeof item.lineTotalPaise === 'number' ? item.lineTotalPaise : unitPrice * qty
                const variants =
                  item.selectedVariants && typeof item.selectedVariants === 'object'
                    ? (item.selectedVariants as Record<string, string>)
                    : null
                return (
                  <div key={idx} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                    <div className="space-y-1 text-sm">
                      <p className="font-medium">{String(item.title ?? item.description ?? 'Item')}</p>
                      <p className="text-xs text-muted-foreground">
                        Qty: {qty} × ₹{(unitPrice / 100).toFixed(2)}
                        {item.selectedThickness ? ` · Thickness: ${String(item.selectedThickness)}` : ''}
                      </p>
                      {variants && (
                        <p className="text-xs text-muted-foreground">
                          {Object.entries(variants)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' · ')}
                        </p>
                      )}
                      {typeof item.customizationNote === 'string' && item.customizationNote && (
                        <p className="text-xs text-muted-foreground">Note: {item.customizationNote}</p>
                      )}
                    </div>
                    <span className="text-sm font-semibold">₹{(lineTotal / 100).toFixed(2)}</span>
                  </div>
                )
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Order timeline</CardTitle>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p className="text-sm text-muted-foreground">No status updates yet.</p>
              ) : (
                <ol className="space-y-3">
                  {events.map((ev) => (
                    <li key={ev.id} className="flex items-start gap-3 text-sm">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <div>
                        <p className="font-medium">
                          {ev.toStatus ? ev.toStatus.replace(/_/g, ' ') : ev.type.replace(/_/g, ' ')}
                        </p>
                        {ev.note && <p className="text-xs text-muted-foreground">{ev.note}</p>}
                        <p className="text-[11px] text-muted-foreground">
                          {ev.createdAt?.toDate ? ev.createdAt.toDate().toLocaleString() : 'Just now'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Payment &amp; total</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>₹{(order.subtotalPaise / 100).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Shipping</span>
                <span>₹{(order.shippingPaise / 100).toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-bold">
                <span>Total</span>
                <span className="text-primary">₹{(order.totalPaise / 100).toFixed(2)}</span>
              </div>
              {order.preferredPaymentMethod && (
                <p className="pt-1 text-xs text-muted-foreground">
                  Preferred method: {order.preferredPaymentMethod.replace(/_/g, ' ').toUpperCase()}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery address</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              <p className="text-foreground">{addr?.line1}</p>
              {addr?.line2 && <p>{addr.line2}</p>}
              <p>
                {addr?.city}, {addr?.state} {addr?.pincode}
              </p>
              <p>{addr?.country}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

export function OrderDetailRoute() {
  const { id } = useParams<{ id: string }>()
  if (!id) return <Alert variant="error">Order not found.</Alert>
  return <OrderDetailInner key={id} id={id} />
}
