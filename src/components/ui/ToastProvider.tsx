import { useCallback, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { ToastContext, type Toast } from '@/components/ui/toast-context'
import { cn } from '@/lib/utils'

const iconMap = { success: CheckCircle2, error: AlertTriangle, info: Info }
const classMap: Record<Toast['variant'], string> = {
  success: 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400',
  error: 'border-red-500/30 text-red-600 dark:text-red-400',
  info: 'border-primary/30 text-primary',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showToast = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = crypto.randomUUID()
      setToasts((prev) => [...prev, { ...toast, id }])
      setTimeout(() => dismissToast(id), 5000)
    },
    [dismissToast],
  )

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast }}>
      {children}
      {createPortal(
        <div className="fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2">
          <AnimatePresence>
            {toasts.map((toast) => {
              const Icon = iconMap[toast.variant]
              return (
                <motion.div
                  key={toast.id}
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className={cn('glass-panel flex items-start gap-2.5 rounded-lg border px-4 py-3 shadow-xl', classMap[toast.variant])}
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-surface-foreground">{toast.title}</p>
                    {toast.description && <p className="mt-0.5 text-xs text-muted-foreground">{toast.description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    aria-label="Dismiss notification"
                    className="text-muted-foreground hover:text-surface-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
