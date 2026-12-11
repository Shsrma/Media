import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { sellerNavItems } from '@/components/layout/sellerNavItems'

export function SellerMobileNav() {
  return (
    <nav className="glass-panel fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t px-2 py-2 lg:hidden">
      {sellerNavItems.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'flex flex-1 flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition-colors',
              isActive ? 'text-primary' : 'text-muted-foreground',
            )
          }
        >
          <Icon className="h-5 w-5" />
          <span className="truncate">{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
