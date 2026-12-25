import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { useStoreSettings } from '@/hooks/useStoreSettings'
import { whatsappLink } from '@/lib/whatsapp'
import { cn } from '@/lib/utils'

/** Opens WhatsApp with the message filled in. The customer still presses send. */
export function WhatsAppButton({ message, label, className }: { message: string; label: string; className?: string }) {
  const { settings } = useStoreSettings()
  const href = whatsappLink(settings.whatsapp, message)
  const classes = cn(
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
    className,
  )
  if (!href) {
    return (
      <Link to="/contact" className={cn(classes, 'border border-border hover:bg-muted')}>
        Contact the shop
      </Link>
    )
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn(classes, 'bg-[#0b7a3e] text-white hover:bg-[#096734]')}>
      <MessageCircle className="h-5 w-5" /> {label}
    </a>
  )
}
