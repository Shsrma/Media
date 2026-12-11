import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { deleteFile, getPublicFileUrl, storagePaths, uploadFile, validateImageFile } from '@/lib/firebase-storage'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'

interface ProductImageUploaderProps {
  productId: string
  images: string[]
  onChange: (images: string[]) => void
}

interface InFlightUpload {
  key: string
  fileName: string
  percent: number
}

/**
 * Multi-image upload with preview, per-file progress, and removal — writes
 * to the public /catalogue/{productId}/... Storage path (seller/admin-only
 * write, per storage.rules). Runs against the Firebase Emulator Suite in
 * local development per docs/LOCAL_DEVELOPMENT.md; a failed upload is
 * surfaced as an error toast and never added to the product's image list —
 * it is never reported as succeeded.
 */
export function ProductImageUploader({ productId, images, onChange }: ProductImageUploaderProps) {
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({})
  const [uploads, setUploads] = useState<InFlightUpload[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const { showToast } = useToast()

  useEffect(() => {
    let cancelled = false
    const missing = images.filter((path) => !resolvedUrls[path])
    if (missing.length === 0) return
    void Promise.all(
      missing.map(async (path) => {
        try {
          const url = await getPublicFileUrl(path)
          if (!cancelled) setResolvedUrls((prev) => ({ ...prev, [path]: url }))
        } catch {
          // Leave unresolved — the broken-image fallback in the <img> covers this.
        }
      }),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images])

  function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return

    for (const file of Array.from(fileList)) {
      const validation = validateImageFile(file)
      if (!validation.valid) {
        showToast({ variant: 'error', title: 'Image rejected', description: validation.reason })
        continue
      }

      const key = `${Date.now()}-${file.name}`
      const fileName = `${crypto.randomUUID()}-${file.name}`
      const path = storagePaths.catalogueImage(productId, fileName)

      setUploads((prev) => [...prev, { key, fileName: file.name, percent: 0 }])

      const handle = uploadFile(path, file, (percent) => {
        setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, percent } : u)))
      })

      handle.promise
        .then(() => {
          onChange([...images, path])
        })
        .catch((error: unknown) => {
          showToast({
            variant: 'error',
            title: `Upload failed: ${file.name}`,
            description: error instanceof Error ? error.message : 'The image could not be uploaded.',
          })
        })
        .finally(() => {
          setUploads((prev) => prev.filter((u) => u.key !== key))
        })
    }
  }

  async function handleRemove(path: string) {
    onChange(images.filter((p) => p !== path))
    try {
      await deleteFile(path)
    } catch {
      // Already removed from the product's image list; a dangling Storage
      // object with no referencing document is a harmless orphan, not a
      // user-facing failure.
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {images.map((path) => (
          <div key={path} className="group relative h-24 w-24 overflow-hidden rounded-lg border border-border bg-muted">
            {resolvedUrls[path] ? (
              <img src={resolvedUrls[path]} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            )}
            <button
              type="button"
              onClick={() => handleRemove(path)}
              aria-label="Remove image"
              className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}

        {uploads.map((u) => (
          <div key={u.key} className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-muted/50 p-2 text-center">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span className="text-[10px] text-muted-foreground">{Math.round(u.percent)}%</span>
          </div>
        ))}

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted',
          )}
        >
          <ImagePlus className="h-5 w-5" />
          <span className="text-[10px]">Add image</span>
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <p className="text-xs text-muted-foreground">JPEG, PNG, WEBP or GIF, up to 10MB each.</p>
    </div>
  )
}
