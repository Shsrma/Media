import { Moon, Sparkles, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTheme } from '@/hooks/useTheme'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'

export function Home() {
  const { theme, toggleTheme } = useTheme()
  const { user, role } = useAuth()
  const isSeller = role === 'seller' || role === 'superAdmin'

  return (
    <main className="min-h-svh flex flex-col items-center justify-center gap-6 px-4 text-center">
      <div className={cn('glass-panel rounded-lg px-8 py-10 max-w-md w-full shadow-xl')}>
        <Sparkles className="mx-auto mb-4 h-8 w-8 text-primary" />
        <h1 className="text-2xl font-semibold mb-1">Shree Creation</h1>
        <p className="text-sm text-muted-foreground mb-6">श्री क्रिएशन — Local development &amp; seller catalogue workspace</p>
        <p className="text-sm text-muted-foreground mb-6">
          Laser &amp; acrylic cutting · nameplates · neon signs · custom décor — Jaipur
        </p>

        <div className="mb-6 flex items-center justify-center gap-3">
          {user ? (
            <>
              <Link
                to="/account"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              >
                My account
              </Link>
              {isSeller && (
                <Link
                  to="/seller"
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
                >
                  Seller area
                </Link>
              )}
            </>
          ) : (
            <>
              <Link to="/login" className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted">
                Sign in
              </Link>
              <Link to="/register" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
                Register
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          Switch to {theme === 'dark' ? 'light' : 'dark'} theme
        </button>
      </div>
    </main>
  )
}
