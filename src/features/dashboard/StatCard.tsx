import type { LucideIcon } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: number
  icon: LucideIcon
  tone?: 'primary' | 'secondary' | 'accent' | 'accent-2' | 'emerald'
}

const toneClasses: Record<Required<StatCardProps>['tone'], string> = {
  primary: 'bg-primary/15 text-primary',
  secondary: 'bg-secondary/15 text-secondary',
  accent: 'bg-accent/15 text-accent',
  'accent-2': 'bg-accent-2/15 text-accent-2',
  emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
}

export function StatCard({ label, value, icon: Icon, tone = 'primary' }: StatCardProps) {
  return (
    <Card className="p-5">
      <CardContent className="flex items-center gap-4 p-0">
        <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', toneClasses[tone])}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-2xl font-semibold leading-none">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}
