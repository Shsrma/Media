import { NavLink } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { sellerNavItems } from '@/components/layout/sellerNavItems'
import { cn } from '@/lib/utils'

export function SellerSidebar() {
  return (
    <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col overflow-y-auto border-r border-border/60 bg-surface/60 backdrop-blur-xl lg:flex">
      <div className="flex items-center gap-2 px-6 py-5">
        <Sparkles className="h-5 w-5 text-primary" />
        <span className="font-semibold">Shree Creation</span>
      </div>
      <nav aria-label="Seller desktop navigation" className="flex-1 space-y-1 px-3">
        {sellerNavItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-surface-foreground',
              )
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="px-6 py-4 text-xs text-muted-foreground">Seller workspace</div>
    </aside>
  )
}
