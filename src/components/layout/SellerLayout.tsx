import { Outlet, Link } from 'react-router-dom'
import { LogOut, Moon, Sun } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'
import { useAuth } from '@/hooks/useAuth'
import { logout } from '@/lib/firebase-auth'
import { SellerSidebar } from '@/components/layout/SellerSidebar'
import { SellerMobileNav } from '@/components/layout/SellerMobileNav'

export function SellerLayout() {
  const { theme, toggleTheme } = useTheme()
  const { role } = useAuth()

  return (
    <div className="flex min-h-svh bg-background">
      <a
        href="#seller-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <SellerSidebar />
      <div className="flex min-h-svh min-w-0 flex-1 flex-col">
        <header className="glass-panel sticky top-0 z-30 flex items-center justify-between border-b px-4 py-3 lg:px-8">
          <Link to="/seller" className="text-sm font-semibold lg:hidden">
            Shree Creation
          </Link>
          <div className="hidden items-center gap-3 text-sm text-muted-foreground lg:flex">
            <span>Seller workspace</span>
            <Link to="/" className="text-xs text-primary hover:underline">
              Storefront home
            </Link>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline">
              {role}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-lg border border-border p-2 hover:bg-muted"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-muted"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>
        <main id="seller-main" className="flex-1 px-4 py-6 pb-24 lg:px-8 lg:pb-8">
          <Outlet />
        </main>
      </div>
      <SellerMobileNav />
    </div>
  )
}
