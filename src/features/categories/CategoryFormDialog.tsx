import { useState } from 'react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/useToast'
import { createCategory, updateCategory } from '@/lib/repositories/categories'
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
 * reset-on-prop-change effect needed (see React docs: "resetting state when
 * a prop changes" is a key-based remount, not an effect).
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
  const [name, setName] = useState(category?.name ?? '')
  const [slug, setSlug] = useState(category?.slug ?? '')
  const [slugTouched, setSlugTouched] = useState(Boolean(category))
  const [description, setDescription] = useState(category?.description ?? '')
  const [sortOrder, setSortOrder] = useState(category?.sortOrder ?? nextSortOrder)
  const [errors, setErrors] = useState<CategoryFormErrors>({})
  const [saving, setSaving] = useState(false)
  const { showToast } = useToast()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const validation = validateCategoryForm({ name, slug })
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    setSaving(true)
    try {
      if (category) {
        await updateCategory(category.id, { name, slug, description, sortOrder })
      } else {
        await createCategory({
          name,
          slug,
          description,
          imageUrl: '',
          parentId: null,
          sortOrder,
          isActive: true,
        })
      }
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
          onChange={(e) => {
            setName(e.target.value)
            if (!slugTouched) setSlug(slugify(e.target.value))
          }}
        />
        {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name}</p>}
      </div>
      <div>
        <Label htmlFor="cat-slug">Slug</Label>
        <Input
          id="cat-slug"
          value={slug}
          onChange={(e) => {
            setSlugTouched(true)
            setSlug(e.target.value)
          }}
        />
        {errors.slug && <p className="mt-1 text-xs text-red-500">{errors.slug}</p>}
      </div>
      <div>
        <Label htmlFor="cat-desc">Description</Label>
        <Textarea id="cat-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="cat-sort">Display order</Label>
        <Input id="cat-sort" type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {category ? 'Save changes' : 'Create category'}
        </Button>
      </div>
    </form>
  )
}
