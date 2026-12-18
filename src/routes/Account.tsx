import { Link } from 'react-router-dom'
import { logout } from '@/lib/firebase-auth'
import { useAuth } from '@/hooks/useAuth'

export function Account() {
  const { user, role } = useAuth()
  const isSeller = role === 'seller' || role === 'superAdmin'

  return (
    <main className="min-h-svh flex items-center justify-center px-4">
      <div className="glass-panel w-full max-w-sm rounded-lg p-8 shadow-xl">
        <h1 className="mb-1 text-xl font-semibold">My account</h1>
        <p className="mb-6 text-sm text-muted-foreground">Signed-in account details.</p>

        <dl className="mb-6 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Email</dt>
            <dd>{user?.email}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Email verified</dt>
            <dd>{user?.emailVerified ? 'Yes' : 'No'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Role</dt>
            <dd>{role ?? 'unknown'}</dd>
          </div>
        </dl>

        <div className="mb-4 flex flex-col gap-2">
          <Link
            to="/products"
            className="w-full rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground"
          >
            Browse products
          </Link>
          <Link
            to="/orders"
            className="w-full rounded-lg border border-border px-4 py-2 text-center text-sm font-medium hover:bg-muted"
          >
            My orders
          </Link>
          {isSeller && (
            <Link
              to="/seller"
              className="w-full rounded-lg border border-border px-4 py-2 text-center text-sm font-medium hover:bg-muted"
            >
              Seller workspace
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          Sign out
        </button>
      </div>
    </main>
  )
}
