import {
  Package,
  PackageCheck,
  Inbox,
  FileText,
  ShoppingCart,
  Hammer,
  Truck,
  Wallet,
} from 'lucide-react'
import { useSellerDashboardStats } from '@/features/dashboard/useSellerDashboardStats'
import { StatCard } from '@/features/dashboard/StatCard'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

/**
 * Seller dashboard overview — real Firestore aggregate counts via
 * getCountFromServer (see useSellerDashboardStats). Replaces the Phase 3
 * placeholder that only proved role-protected routing worked end to end.
 */
export function SellerHome() {
  const stats = useSellerDashboardStats()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Overview of your catalogue, requests, and orders.</p>
      </div>

      {stats.status === 'loading' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      )}

      {stats.status === 'error' && (
        <Alert variant="error">
          {stats.message}
          <div className="mt-2">
            <Button size="sm" variant="outline" onClick={() => stats.reload()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {stats.status === 'success' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total products" value={stats.data.totalProducts} icon={Package} tone="primary" />
          <StatCard label="Active products" value={stats.data.activeProducts} icon={PackageCheck} tone="emerald" />
          <StatCard label="New custom requests" value={stats.data.newCustomRequests} icon={Inbox} tone="accent" />
          <StatCard label="Pending quotations" value={stats.data.pendingQuotations} icon={FileText} tone="secondary" />
          <StatCard label="Active orders" value={stats.data.activeOrders} icon={ShoppingCart} tone="primary" />
          <StatCard label="Orders in production" value={stats.data.ordersInProduction} icon={Hammer} tone="accent-2" />
          <StatCard label="Awaiting dispatch" value={stats.data.ordersAwaitingDispatch} icon={Truck} tone="secondary" />
          <StatCard label="Pending payments" value={stats.data.pendingPayments} icon={Wallet} tone="emerald" />
        </div>
      )}

      {stats.status === 'success' &&
        Object.values(stats.data).every((v) => v === 0) && (
          <Alert variant="info">
            No activity yet — once you add products or receive custom requests and orders, this overview will fill in
            with live data.
          </Alert>
        )}
    </div>
  )
}
