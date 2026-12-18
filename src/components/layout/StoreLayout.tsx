import { Link, NavLink, Outlet } from 'react-router-dom'
import { Moon, PackageCheck, ShoppingBag, ShoppingCart, Sparkles, Sun, User } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'
import { useAuth } from '@/hooks/useAuth'
import { useCart } from '@/hooks/useCart'
import { cn } from '@/lib/utils'

export function StoreLayout() {
  const { theme, toggleTheme } = useTheme()
  const { user, role } = useAuth()
  const { totalItems } = useCart()
  const isSeller = role === 'seller' || role === 'superAdmin'

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <a
        href="#store-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="glass-panel sticky top-0 z-30 border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link to="/" className="flex items-center gap-2 font-semibold">
              <Sparkles className="h-5 w-5 text-primary" />
              <span>Shree Creation</span>
            </Link>
            <nav aria-label="Storefront navigation" className="hidden items-center gap-1 sm:flex">
              <NavLink
                to="/products"
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                Catalogue
              </NavLink>
              {user && (
                <NavLink
                  to="/orders"
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      isActive ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  My orders
                </NavLink>
              )}
              {isSeller && (
                <NavLink
                  to="/seller"
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                      isActive ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  Seller workspace
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/cart"
              aria-label={`Shopping cart (${totalItems} items)`}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted"
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="hidden sm:inline">Cart</span>
              {totalItems > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
                  {totalItems}
                </span>
              )}
            </Link>

            {user ? (
              <Link
                to="/account"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted"
              >
                <User className="h-4 w-4" />
                <span className="hidden sm:inline">Account</span>
              </Link>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:brightness-110"
              >
                Sign in
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-lg border border-border p-2 hover:bg-muted"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile quick links */}
        <nav aria-label="Mobile storefront navigation" className="flex items-center gap-2 border-t border-border/60 px-4 py-2 text-xs sm:hidden">
          <Link to="/products" className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-muted-foreground hover:bg-muted">
            <ShoppingBag className="h-3.5 w-3.5" /> Catalogue
          </Link>
          {user && (
            <Link to="/orders" className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-muted-foreground hover:bg-muted">
              <PackageCheck className="h-3.5 w-3.5" /> My orders
            </Link>
          )}
          {isSeller && (
            <Link to="/seller" className="rounded-md px-2 py-1 font-medium text-primary hover:bg-muted">
              Seller
            </Link>
          )}
        </nav>
      </header>

      <main id="store-main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-border/60 py-6 text-center text-xs text-muted-foreground">
        Shree Creation (श्री क्रिएशन) · Laser &amp; acrylic cutting, nameplates, LED boards &amp; custom décor · Jaipur, Rajasthan
      </footer>
    </div>
  )
}
