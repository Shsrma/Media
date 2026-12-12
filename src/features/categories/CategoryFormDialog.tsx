import { useEffect, useRef, useState } from 'react'
import { doc } from 'firebase/firestore'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/useToast'
import { typedCollection } from '@/lib/firebase-firestore'
import {
  deleteFile,
  getPublicFileUrl,
  storagePaths,
  uploadFile,
  validateImageFile,
  type UploadHandle,
} from '@/lib/firebase-storage'
import { createPendingDeletionQueue } from '@/lib/pendingDeletionQueue'
import { createCategoryWithId, updateCategory } from '@/lib/repositories/categories'
import { slugify } from '@/lib/validation/productValidation'
import { validateCategoryForm, type CategoryFormErrors } from '@/lib/validation/categoryValidation'
import type { CategoryDoc } from '@/types/firestore'

interface CategoryFormDialogProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  category?: CategoryDoc & { id: string }
  nextSortOrder: number
}

/**
 * Outer wrapper only toggles the Dialog shell. The form itself lives in
 * CategoryFormFields, mounted fresh each time the dialog opens (keyed by
 * category id) so its state initializes directly from props — no
 * reset-on-prop-change effect needed.
 */
export function CategoryFormDialog({ open, onClose, onSaved, category, nextSortOrder }: CategoryFormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={category ? 'Edit category' : 'New category'}>
      {open && (
        <CategoryFormFields
          key={category?.id ?? 'new'}
          category={category}
          nextSortOrder={nextSortOrder}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </Dialog>
  )
}

function CategoryFormFields({
  category,
  nextSortOrder,
  onClose,
  onSaved,
}: {
  category?: CategoryDoc & { id: string }
  nextSortOrder: number
  onClose: () => void
  onSaved: () => void
}) {
  const [categoryId] = useState(() => category?.id ?? doc(typedCollection<CategoryDoc>('categories')).id)
  const [name, setName] = useState(category?.name ?? '')
  const [slug, setSlug] = useState(category?.slug ?? '')
  const [slugTouched, setSlugTouched] = useState(Boolean(category))
  const [description, setDescription] = useState(category?.description ?? '')
  const [sortOrderInput, setSortOrderInput] = useState(String(category?.sortOrder ?? nextSortOrder))
  const [imageUrl, setImageUrl] = useState(category?.imageUrl ?? '')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [uploadPercent, setUploadPercent] = useState<number | null>(null)
  const [errors, setErrors] = useState<CategoryFormErrors>({})
  const [saving, setSaving] = useState(false)
  const [pendingDeletions] = useState(() => createPendingDeletionQueue())
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadHandleRef = useRef<UploadHandle | null>(null)
  const mountedRef = useRef(true)
  const { showToast } = useToast()

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      uploadHandleRef.current?.cancel()
    }
  }, [])

  useEffect(() => {
    if (!imageUrl) return
    let active = true
    getPublicFileUrl(imageUrl)
      .then((url) => {
        if (active) setPreviewUrl(url)
      })
      .catch(() => {
        if (active) setPreviewUrl(null)
      })
    return () => {
      active = false
    }
  }, [imageUrl])

  const displayedPreviewUrl = imageUrl ? previewUrl : null

  function handleImageSelect(fileList: FileList | null) {
    const file = fileList?.[0]
    if (!file) return
    const check = validateImageFile(file)
    if (!check.valid) {
      showToast({ variant: 'error', title: 'Image rejected', description: check.reason })
      return
    }

    const previousPath = imageUrl
    const path = storagePaths.categoryImage(categoryId, `${crypto.randomUUID()}-${file.name}`)
    setUploadPercent(0)
    const handle = uploadFile(path, file, (percent) => {
      if (mountedRef.current) setUploadPercent(percent)
    })
    uploadHandleRef.current = handle

    handle.promise
      .then(() => {
        if (!mountedRef.current) return
        if (previousPath) pendingDeletions.queue(previousPath)
        setImageUrl(path)
      })
      .catch((error: unknown) => {
        if (!mountedRef.current) return
        showToast({
          variant: 'error',
          title: 'Image upload failed',
          description: error instanceof Error ? error.message : 'Could not upload category image.',
        })
      })
      .finally(() => {
        uploadHandleRef.current = null
        if (mountedRef.current) setUploadPercent(null)
      })
  }

  function handleRemoveImage() {
    if (imageUrl) {
      pendingDeletions.queue(imageUrl)
      setImageUrl('')
      setPreviewUrl(null)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const parsedSortOrder = sortOrderInput.trim() === '' ? null : Number(sortOrderInput)
    const validation = validateCategoryForm({ name, slug, sortOrder: parsedSortOrder })
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    const sortOrder = parsedSortOrder ?? 0
    setSaving(true)
    try {
      if (category) {
        await updateCategory(category.id, { name, slug, description, sortOrder, imageUrl })
      } else {
        await createCategoryWithId(categoryId, {
          name,
          slug,
          description,
          imageUrl,
          parentId: null,
          sortOrder,
          isActive: true,
        })
      }
      await pendingDeletions.flush(deleteFile)
      showToast({ variant: 'success', title: category ? 'Category updated.' : 'Category created.' })
      onSaved()
      onClose()
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not save category',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="cat-name">Name</Label>
        <Input
          id="cat-name"
          value={name}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'cat-name-error' : undefined}
          onChange={(e) => {
            setName(e.target.value)
            if (!slugTouched) setSlug(slugify(e.target.value))
          }}
        />
        {errors.name && (
          <p id="cat-name-error" className="mt-1 text-xs text-red-500">
            {errors.name}
          </p>
        )}
      </div>
      <div>
        <Label htmlFor="cat-slug">Slug</Label>
        <Input
          id="cat-slug"
          value={slug}
          aria-invalid={Boolean(errors.slug)}
          aria-describedby={errors.slug ? 'cat-slug-error' : undefined}
          onChange={(e) => {
            setSlugTouched(true)
            setSlug(e.target.value)
          }}
        />
        {errors.slug && (
          <p id="cat-slug-error" className="mt-1 text-xs text-red-500">
            {errors.slug}
          </p>
        )}
      </div>
      <div>
        <Label htmlFor="cat-desc">Description</Label>
        <Textarea id="cat-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="cat-sort">Display order</Label>
        <Input
          id="cat-sort"
          type="number"
          min="0"
          step="1"
          value={sortOrderInput}
          aria-invalid={Boolean(errors.sortOrder)}
          aria-describedby={errors.sortOrder ? 'cat-sort-error' : undefined}
          onChange={(e) => setSortOrderInput(e.target.value)}
        />
        {errors.sortOrder && (
          <p id="cat-sort-error" className="mt-1 text-xs text-red-500">
            {errors.sortOrder}
          </p>
        )}
      </div>
      <div>
        <Label>Category image (optional)</Label>
        <div className="flex items-center gap-3">
          {imageUrl ? (
            <div className="relative h-20 w-20 overflow-hidden rounded-lg border border-border bg-muted">
              {displayedPreviewUrl ? (
                <img src={displayedPreviewUrl} alt={name || 'Category image'} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              )}
              <button
                type="button"
                onClick={handleRemoveImage}
                aria-label="Remove category image"
                className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={uploadPercent !== null}
              onClick={() => fileInputRef.current?.click()}
              className="flex h-20 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border text-muted-foreground hover:bg-muted disabled:opacity-50"
            >
              {uploadPercent !== null ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span className="text-[10px]">{Math.round(uploadPercent)}%</span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4" />
                  <span className="text-[10px]">Upload image</span>
                </>
              )}
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              handleImageSelect(e.target.files)
              e.target.value = ''
            }}
          />
          <p className="text-xs text-muted-foreground">Stored at categories/{categoryId}/… (JPEG/PNG/WEBP/GIF, up to 10MB).</p>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={saving} disabled={uploadPercent !== null}>
          {category ? 'Save changes' : 'Create category'}
        </Button>
      </div>
    </form>
  )
}
