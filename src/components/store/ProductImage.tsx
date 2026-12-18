import { useEffect, useState } from 'react'
import { Package } from 'lucide-react'
import { getPublicFileUrl } from '@/lib/firebase-storage'
import { cn } from '@/lib/utils'

interface ProductImageProps {
  path?: string | null
  alt: string
  className?: string
}

export function ProductImage({ path, alt, className }: ProductImageProps) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!path) return
    let active = true
    getPublicFileUrl(path)
      .then((resolved) => {
        if (active) {
          setUrl(resolved)
          setFailed(false)
        }
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [path])

  if (!path || failed || !url) {
    return (
      <div className={cn('flex h-full w-full flex-col items-center justify-center gap-1 bg-muted text-muted-foreground', className)}>
        <Package className="h-8 w-8 opacity-60" />
        <span className="text-[11px]">Shree Creation</span>
      </div>
    )
  }

  return <img src={url} alt={alt} className={cn('h-full w-full object-cover', className)} />
}
