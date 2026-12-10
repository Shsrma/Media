import { useAuth } from '@/hooks/useAuth'

/**
 * Placeholder landing page for the seller/admin area — proves
 * role-protected routing end to end (ProtectedRoute roles=['seller',
 * 'superAdmin']). The actual seller dashboard (catalogue, quotations,
 * orders, production) is a later phase — see docs/IMPLEMENTATION_PLAN.md.
 */
export function SellerHome() {
  const { role } = useAuth()

  return (
    <main className="min-h-svh flex items-center justify-center px-4">
      <div className="glass-panel w-full max-w-sm rounded-lg p-8 text-center shadow-xl">
        <h1 className="mb-1 text-xl font-semibold">Seller area</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as <span className="font-medium">{role}</span>. The seller dashboard (catalogue, quotations,
          orders, production) is built in a later phase.
        </p>
      </div>
    </main>
  )
}
