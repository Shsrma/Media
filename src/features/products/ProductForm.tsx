import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { doc } from 'firebase/firestore'
import { Eye, EyeOff, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { CommaListInput } from '@/components/ui/comma-list-input'
import { ProductImageUploader } from '@/features/products/ProductImageUploader'
import { useToast } from '@/hooks/useToast'
import { deleteFile, getPublicFileUrl } from '@/lib/firebase-storage'
import { typedCollection } from '@/lib/firebase-firestore'
import { createPendingDeletionQueue } from '@/lib/pendingDeletionQueue'
import { createProductWithId, updateProduct } from '@/lib/repositories/products'
import { listAllCategoriesForSeller } from '@/lib/repositories/categories'
import { listAllMaterials } from '@/lib/repositories/materials'
import { getProductCost, saveProductCost } from '@/lib/repositories/productCosts'
import { formatPrice, formatRupees, parseRupees } from '@/lib/pricing'
import { slugify, validateProductForm, type ProductFormErrors } from '@/lib/validation/productValidation'
import type { CategoryDoc, MaterialDoc, ProductDoc } from '@/types/firestore'

export interface ProductFormProps {
  mode: 'create' | 'edit'
  initialProduct?: ProductDoc & { id: string }
}

type FormState = Omit<ProductDoc, 'createdAt' | 'updatedAt' | 'ratingAvg' | 'ratingCount'>

function emptyForm(): FormState {
  return {
    title: '',
    slug: '',
    description: '',
    categoryId: '',
    images: [],
    basePricePaise: 0,
    maxPricePaise: null,
    type: 'catalogue',
    materialsAvailable: [],
    thicknessOptions: [],
    dimensions: null,
    customizable: false,
    variantOptions: null,
    stockQty: null,
    availabilityStatus: 'in_stock',
    isFeatured: false,
    isActive: false,
  }
}

export function ProductForm({ mode, initialProduct }: ProductFormProps) {
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [form, setForm] = useState<FormState>(() =>
    initialProduct
      ? {
          title: initialProduct.title,
          slug: initialProduct.slug,
          description: initialProduct.description,
          categoryId: initialProduct.categoryId,
          images: initialProduct.images,
          basePricePaise: initialProduct.basePricePaise,
          maxPricePaise: initialProduct.maxPricePaise ?? null,
          type: initialProduct.type,
          materialsAvailable: initialProduct.materialsAvailable,
          thicknessOptions: initialProduct.thicknessOptions ?? [],
          dimensions: initialProduct.dimensions ?? null,
          customizable: initialProduct.customizable,
          variantOptions: initialProduct.variantOptions,
          stockQty: initialProduct.stockQty,
          availabilityStatus: initialProduct.availabilityStatus ?? 'in_stock',
          isFeatured: initialProduct.isFeatured ?? false,
          isActive: initialProduct.isActive,
        }
      : emptyForm(),
  )
  // Stable per-row identity for variant options, independent of array
  // position — using `idx` as the React key (the previous implementation)
  // made React reuse a removed row's `CommaListInput` instance for the row
  // that shifted into its slot, so the UI kept showing the deleted row's
  // comma-list text. `variantOptions` itself has no id field (and
  // shouldn't gain one just for this), so the id lives only in this local,
  // non-persisted state, kept in lockstep with every add/remove below.
  const nextVariantRowId = useRef(0)
  const [variantRowKeys, setVariantRowKeys] = useState<number[]>(() =>
    // Seeded with random, not the ref counter — reading a ref during the
    // initializer (render) is unsafe (e.g. under Strict Mode double-
    // invoking); the ref is only ever read/written from event handlers below.
    (initialProduct?.variantOptions ?? []).map(() => Math.random()),
  )
  const [slugTouched, setSlugTouched] = useState(mode === 'edit')
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [saving, setSaving] = useState(false)
  const [showPreview, setShowPreview] = useState(false)

  const [categories, setCategories] = useState<(CategoryDoc & { id: string })[] | null>(null)
  const [materials, setMaterials] = useState<(MaterialDoc & { id: string })[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [newProductId] = useState<string>(() => initialProduct?.id ?? doc(typedCollection<ProductDoc>('products')).id)

  // Images the seller removed from the list during this editing session.
  // The Storage object is deliberately NOT deleted at removal time (see
  // ProductImageUploader's onImageQueuedForRemoval) — only flushed here
  // once the product save that follows actually succeeds, so an abandoned
  // edit (navigate away, save fails) never deletes a file the live
  // product still points at.
  const [pendingDeletions] = useState(() => createPendingDeletionQueue())

  useEffect(() => {
    let active = true
    Promise.all([listAllCategoriesForSeller(), listAllMaterials()])
      .then(([cats, mats]) => {
        if (!active) return
        setCategories(cats)
        setMaterials(mats)
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadError(error instanceof Error ? error.message : 'Failed to load categories/materials.')
      })
    return () => {
      active = false
    }
  }, [])

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleTitleChange(value: string) {
    setField('title', value)
    if (!slugTouched) {
      setField('slug', slugify(value))
    }
  }

  function toggleMaterial(materialId: string) {
    setField(
      'materialsAvailable',
      form.materialsAvailable.includes(materialId)
        ? form.materialsAvailable.filter((id) => id !== materialId)
        : [...form.materialsAvailable, materialId],
    )
  }

  // Raw text for the price input, kept separate from the derived numeric
  // `basePricePaise` — deriving the input's string straight from the
  // number (`form.basePricePaise ? ... : ''`) reset the field to '' the
  // instant the user typed a leading `0`, making `0.50` impossible to type.
  const [priceRupeesInput, setPriceRupeesInput] = useState(() =>
    initialProduct?.basePricePaise ? (initialProduct.basePricePaise / 100).toString() : '',
  )
  const [maxPriceInput, setMaxPriceInput] = useState(() =>
    initialProduct?.maxPricePaise ? (initialProduct.maxPricePaise / 100).toString() : '',
  )

  // Cost price lives in its own seller-only collection, never on the public product.
  // `null` means it has not loaded, so saving must not overwrite it.
  const [costInput, setCostInput] = useState<string | null>(mode === 'create' ? '' : null)
  const [costLoadFailed, setCostLoadFailed] = useState(false)
  const costPaise = costInput === null ? null : parseRupees(costInput)
  const costInvalid = costPaise !== null && !Number.isSafeInteger(costPaise)
  const editProductId = mode === 'edit' ? initialProduct?.id : undefined
  useEffect(() => {
    if (!editProductId) return
    let active = true
    getProductCost(editProductId)
      .then((paise) => {
        if (active) setCostInput(paise === null ? '' : String(paise / 100))
      })
      .catch(() => {
        if (active) setCostLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [editProductId])

  /** The product is already saved when this runs, so a failure is reported on its own. */
  async function saveCost(productId: string) {
    if (costInput === null) return
    try {
      await saveProductCost(productId, costPaise)
    } catch {
      showToast({ variant: 'error', title: 'Product saved, but the private cost was not. Try saving again.' })
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const validation = validateProductForm({
      title: form.title,
      slug: form.slug,
      categoryId: form.categoryId,
      description: form.description,
      basePricePaise: form.basePricePaise,
      maxPricePaise: form.maxPricePaise,
      stockQty: form.stockQty,
      dimensions: form.dimensions,
      variantOptions: form.variantOptions,
    })
    setErrors(validation)
    if (Object.keys(validation).length > 0 || costInvalid) {
      showToast({ variant: 'error', title: 'Fix the highlighted fields before saving.' })
      return
    }

    setSaving(true)
    try {
      if (mode === 'create') {
        const id = newProductId
        await createProductWithId(id, { ...form, ratingAvg: 0, ratingCount: 0 })
        await saveCost(id)
        showToast({ variant: 'success', title: 'Product created.' })
        await flushPendingDeletions()
        navigate(`/seller/products/${id}/edit`)
      } else if (initialProduct) {
        await updateProduct(initialProduct.id, form)
        await saveCost(initialProduct.id)
        showToast({ variant: 'success', title: 'Product saved.' })
        await flushPendingDeletions()
      }
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not save product',
        description: error instanceof Error ? error.message : 'Unknown error. Your previous images were left untouched.',
      })
    } finally {
      setSaving(false)
    }
  }

  /**
   * Deletes every image the seller removed during this session — called
   * ONLY after createProductWithId/updateProduct above has already
   * succeeded. A failure to delete one of these (e.g. already gone) is a
   * harmless orphan, not a user-facing error — the product's own saved
   * `images` list is already correct regardless.
   */
  async function flushPendingDeletions() {
    await pendingDeletions.flush(deleteFile)
  }

  const selectedCategoryName = useMemo(
    () => categories?.find((c) => c.id === form.categoryId)?.name ?? '',
    [categories, form.categoryId],
  )

  if (loadError) {
    return <Alert variant="error">{loadError}</Alert>
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Basic details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="title">Product name</Label>
              <Input
                id="title"
                value={form.title}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? 'title-error' : undefined}
                onChange={(e) => handleTitleChange(e.target.value)}
              />
              {errors.title && (
                <p id="title-error" className="mt-1 text-xs text-red-500">
                  {errors.title}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="slug">Slug</Label>
              <Input
                id="slug"
                value={form.slug}
                aria-invalid={Boolean(errors.slug)}
                aria-describedby={errors.slug ? 'slug-error' : undefined}
                onChange={(e) => {
                  setSlugTouched(true)
                  setField('slug', e.target.value)
                }}
              />
              {errors.slug && (
                <p id="slug-error" className="mt-1 text-xs text-red-500">
                  {errors.slug}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="product-type">Product type</Label>
              <Select
                id="product-type"
                value={form.type}
                onChange={(e) => setField('type', e.target.value as FormState['type'])}
              >
                <option value="catalogue">Standard catalogue item</option>
                <option value="custom_template">Custom design template</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="category">Category</Label>
              {categories === null ? (
                <p className="text-sm text-muted-foreground">Loading categories…</p>
              ) : categories.length === 0 ? (
                <Alert variant="info">
                  No categories yet.{' '}
                  <Link to="/seller/categories" className="underline">
                    Create one first.
                  </Link>
                </Alert>
              ) : (
                <Select
                  id="category"
                  value={form.categoryId}
                  aria-invalid={Boolean(errors.categoryId)}
                  aria-describedby={errors.categoryId ? 'category-error' : undefined}
                  onChange={(e) => setField('categoryId', e.target.value)}
                >
                  <option value="">Select a category…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {!c.isActive ? ' (archived)' : ''}
                    </option>
                  ))}
                </Select>
              )}
              {errors.categoryId && (
                <p id="category-error" className="mt-1 text-xs text-red-500">
                  {errors.categoryId}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={form.description}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? 'description-error' : undefined}
                onChange={(e) => setField('description', e.target.value)}
              />
              {errors.description && (
                <p id="description-error" className="mt-1 text-xs text-red-500">
                  {errors.description}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pricing &amp; inventory</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="price">Selling price, from (₹)</Label>
              <Input
                id="price"
                type="number"
                min="0"
                step="0.01"
                value={priceRupeesInput}
                aria-invalid={Boolean(errors.basePricePaise)}
                aria-describedby={errors.basePricePaise ? 'price-error' : undefined}
                onChange={(e) => {
                  setPriceRupeesInput(e.target.value)
                  setField('basePricePaise', e.target.value ? Math.round(Number(e.target.value) * 100) : 0)
                }}
              />
              {errors.basePricePaise && (
                <p id="price-error" className="mt-1 text-xs text-red-500">
                  {errors.basePricePaise}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="price-max">Selling price, up to (₹, optional)</Label>
              <Input
                id="price-max"
                inputMode="decimal"
                placeholder="Leave blank for one fixed price"
                value={maxPriceInput}
                aria-invalid={Boolean(errors.maxPricePaise)}
                aria-describedby={errors.maxPricePaise ? 'price-max-error' : undefined}
                onChange={(e) => {
                  setMaxPriceInput(e.target.value)
                  setField('maxPricePaise', parseRupees(e.target.value))
                }}
              />
              {errors.maxPricePaise && (
                <p id="price-max-error" className="mt-1 text-xs text-red-500">
                  {errors.maxPricePaise}
                </p>
              )}
            </div>
            <div className="rounded-lg bg-muted/60 p-3 sm:col-span-2">
              <Label htmlFor="cost">What it costs you to make (₹, private)</Label>
              <Input
                id="cost"
                inputMode="decimal"
                disabled={costInput === null}
                value={costInput ?? ''}
                aria-invalid={costInvalid}
                aria-describedby="cost-help"
                onChange={(e) => setCostInput(e.target.value)}
              />
              <p id="cost-help" className={`mt-1 text-xs ${costInvalid || costLoadFailed ? 'text-red-500' : 'text-muted-foreground'}`}>
                {costLoadFailed
                  ? 'Could not load the saved cost. Refresh to edit it.'
                  : costInvalid
                    ? 'Enter a valid amount, or leave it empty.'
                    : costPaise !== null && form.basePricePaise > 0
                      ? costPaise > form.basePricePaise
                        ? `Selling at ${formatRupees(form.basePricePaise)} loses ${formatRupees(costPaise - form.basePricePaise)}.`
                        : `You keep ${formatRupees(form.basePricePaise - costPaise)} at the starting price. Customers never see this.`
                      : 'Customers never see this.'}
              </p>
            </div>
            <div>
              <Label htmlFor="stock">Inventory quantity</Label>
              <Input
                id="stock"
                type="number"
                min="0"
                placeholder="Leave blank for made-to-order"
                value={form.stockQty ?? ''}
                aria-invalid={Boolean(errors.stockQty)}
                aria-describedby={errors.stockQty ? 'stock-error' : undefined}
                onChange={(e) => setField('stockQty', e.target.value ? Number(e.target.value) : null)}
              />
              {errors.stockQty && (
                <p id="stock-error" className="mt-1 text-xs text-red-500">
                  {errors.stockQty}
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="availability">Availability status</Label>
              <Select
                id="availability"
                value={form.availabilityStatus}
                onChange={(e) => setField('availabilityStatus', e.target.value as FormState['availabilityStatus'])}
              >
                <option value="in_stock">In stock</option>
                <option value="made_to_order">Made to order</option>
                <option value="out_of_stock">Out of stock</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="thickness">Thickness options (comma separated)</Label>
              <CommaListInput
                id="thickness"
                placeholder="3mm, 5mm, 6mm"
                value={form.thicknessOptions}
                onChange={(values) => setField('thicknessOptions', values)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Materials</CardTitle>
          </CardHeader>
          <CardContent>
            {materials === null ? (
              <p className="text-sm text-muted-foreground">Loading materials…</p>
            ) : materials.length === 0 ? (
              <Alert variant="info">
                No materials yet.{' '}
                <Link to="/seller/materials" className="underline">
                  Add one first.
                </Link>
              </Alert>
            ) : (
              <div className="flex flex-wrap gap-3">
                {materials.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.materialsAvailable.includes(m.id)} onChange={() => toggleMaterial(m.id)} />
                    {m.name}
                    {!m.isActive && <span className="text-xs text-muted-foreground">(archived)</span>}
                  </label>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Dimensions</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(['widthCm', 'heightCm', 'depthCm'] as const).map((dim) => (
              <div key={dim}>
                <Label htmlFor={dim}>{dim.replace('Cm', '')} (cm)</Label>
                <Input
                  id={dim}
                  type="number"
                  min="0"
                  value={form.dimensions?.[dim] ?? ''}
                  onChange={(e) =>
                    setField('dimensions', {
                      widthCm: form.dimensions?.widthCm ?? null,
                      heightCm: form.dimensions?.heightCm ?? null,
                      depthCm: form.dimensions?.depthCm ?? null,
                      notes: form.dimensions?.notes ?? '',
                      [dim]: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
            ))}
            <div className="sm:col-span-3">
              <Label htmlFor="dim-notes">Dimension notes</Label>
              <Input
                id="dim-notes"
                value={form.dimensions?.notes ?? ''}
                onChange={(e) =>
                  setField('dimensions', {
                    widthCm: form.dimensions?.widthCm ?? null,
                    heightCm: form.dimensions?.heightCm ?? null,
                    depthCm: form.dimensions?.depthCm ?? null,
                    notes: e.target.value,
                  })
                }
              />
            </div>
            {errors.dimensions && <p className="sm:col-span-3 text-xs text-red-500">{errors.dimensions}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Variants</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.customizable} onChange={(e) => setField('customizable', e.target.checked)} />
              Customers can customize this product at order time
            </label>
            {(form.variantOptions ?? []).map((variant, idx) => (
              <div key={variantRowKeys[idx]} className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center">
                <Input
                  placeholder="Option name (e.g. Size)"
                  value={variant.name}
                  onChange={(e) => {
                    const next = [...(form.variantOptions ?? [])]
                    next[idx] = { ...next[idx], name: e.target.value }
                    setField('variantOptions', next)
                  }}
                  className="sm:w-48"
                />
                <CommaListInput
                  placeholder="Values, comma separated (e.g. 6in, 8in)"
                  value={variant.values}
                  onChange={(values) => {
                    const next = [...(form.variantOptions ?? [])]
                    next[idx] = { ...next[idx], values }
                    setField('variantOptions', next)
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const next = (form.variantOptions ?? []).filter((_, i) => i !== idx)
                    setField('variantOptions', next.length > 0 ? next : null)
                    setVariantRowKeys((keys) => keys.filter((_, i) => i !== idx))
                  }}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setField('variantOptions', [...(form.variantOptions ?? []), { name: '', values: [] }])
                setVariantRowKeys((keys) => [...keys, nextVariantRowId.current++])
              }}
            >
              Add variant option
            </Button>
            {errors.variantOptions && <p className="text-xs text-red-500">{errors.variantOptions}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Images</CardTitle>
          </CardHeader>
          <CardContent>
            <ProductImageUploader
              productId={newProductId}
              images={form.images}
              onChange={(update) => setForm((prev) => ({ ...prev, images: update(prev.images) }))}
              onImageQueuedForRemoval={(path) => pendingDeletions.queue(path)}
            />
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Publish</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.isActive} onChange={(e) => setField('isActive', e.target.checked)} />
              Visible to customers (published)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.isFeatured} onChange={(e) => setField('isFeatured', e.target.checked)} />
              Featured product
            </label>
            <Button type="button" variant="outline" className="w-full" onClick={() => setShowPreview((v) => !v)}>
              {showPreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showPreview ? 'Hide preview' : 'Preview'}
            </Button>
            <Button type="submit" className="w-full" loading={saving}>
              <Save className="h-4 w-4" />
              {mode === 'create' ? 'Create product' : 'Save changes'}
            </Button>
          </CardContent>
        </Card>

        {showPreview && (
          <Card>
            <CardHeader>
              <CardTitle>Customer preview</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="aspect-square overflow-hidden rounded-lg bg-muted">
                {form.images[0] ? (
                  <ProductPreviewImage path={form.images[0]} />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No image yet</div>
                )}
              </div>
              <p className="font-medium">{form.title || 'Untitled product'}</p>
              <p className="text-xs text-muted-foreground">{selectedCategoryName || 'No category'}</p>
              <p className="text-sm font-semibold text-primary">
                {formatPrice(form)}
              </p>
              <p className="line-clamp-3 text-xs text-muted-foreground">{form.description || 'No description yet.'}</p>
              {!form.isActive && <Alert variant="info">Draft — not visible to customers until published.</Alert>}
            </CardContent>
          </Card>
        )}
      </div>
    </form>
  )
}

function ProductPreviewImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    getPublicFileUrl(path)
      .then((resolved) => {
        if (active) setUrl(resolved)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [path])
  if (failed) {
    return <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Preview unavailable</div>
  }
  if (!url) return null
  return <img src={url} alt="Product preview" className="h-full w-full object-cover" />
}
