import type { HTMLAttributes } from 'react'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

export type AlertVariant = 'info' | 'error' | 'success'

const iconMap = { info: Info, error: AlertTriangle, success: CheckCircle2 }
const classMap: Record<AlertVariant, string> = {
  info: 'border-primary/30 bg-primary/10 text-primary',
  error: 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400',
  success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
}

interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant
}

export function Alert({ className, variant = 'info', children, ...props }: AlertProps) {
  const Icon = iconMap[variant]
  return (
    <div
      className={cn('flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm', classMap[variant], className)}
      role={variant === 'error' ? 'alert' : undefined}
      {...props}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{children}</div>
    </div>
  )
}
