import { Outlet, Link } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'
import { useAuth } from '@/hooks/useAuth'
import { SellerSidebar } from '@/components/layout/SellerSidebar'
import { SellerMobileNav } from '@/components/layout/SellerMobileNav'

export function SellerLayout() {
  const { theme, toggleTheme } = useTheme()
  const { role } = useAuth()

  return (
    <div className="flex min-h-svh bg-background">
      <SellerSidebar />
      <div className="flex min-h-svh flex-1 flex-col">
        <header className="glass-panel sticky top-0 z-30 flex items-center justify-between border-b px-4 py-3 lg:px-8">
          <Link to="/seller" className="text-sm font-semibold lg:hidden">
            Shree Creation
          </Link>
          <div className="hidden text-sm text-muted-foreground lg:block">Seller workspace</div>
          <div className="flex items-center gap-3">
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
          </div>
        </header>
        <main className="flex-1 px-4 py-6 pb-24 lg:px-8 lg:pb-8">
          <Outlet />
        </main>
      </div>
      <SellerMobileNav />
    </div>
  )
}
