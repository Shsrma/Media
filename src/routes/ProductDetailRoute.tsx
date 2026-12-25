import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Minus, Plus, ShoppingCart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import { ProductImage } from '@/components/store/ProductImage'
import { WhatsAppButton } from '@/components/store/WhatsAppButton'
import { formatPrice, hasPriceRange } from '@/lib/pricing'
import { ONLINE_CHECKOUT } from '@/lib/features'
import { productMessage } from '@/lib/whatsapp'
import { useCart } from '@/hooks/useCart'
import { useToast } from '@/hooks/useToast'
import { getActiveProductBySlug } from '@/lib/repositories/products'
import { categoriesRepository } from '@/lib/repositories/categories'
import type { ProductDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; product: ProductDoc & { id: string }; categoryName: string | null }

function ProductDetailInner({ slug }: { slug: string }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [activeImageIdx, setActiveImageIdx] = useState(0)
  const [selectedThickness, setSelectedThickness] = useState<string | null>(null)
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({})
  const [customizationNote, setCustomizationNote] = useState('')
  const [quantity, setQuantity] = useState(1)
  const { addItem } = useCart()
  const { showToast } = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    getActiveProductBySlug(slug)
      .then(async (product) => {
        if (!active) return
        if (!product) {
          setState({ status: 'not-found' })
          return
        }
        const defaults: Record<string, string> = {}
        for (const v of product.variantOptions ?? []) {
          if (v.name && v.values.length > 0) defaults[v.name] = v.values[0]
        }
        setSelectedThickness(product.thicknessOptions?.[0] ?? null)
        setSelectedVariants(defaults)

        let categoryName: string | null = null
        if (product.categoryId) {
          try {
            const cat = await categoriesRepository.get(product.categoryId)
            categoryName = cat?.name ?? null
          } catch {
            categoryName = null
          }
        }
        if (active) setState({ status: 'ready', product, categoryName })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load product.' })
      })
    return () => {
      active = false
    }
  }, [slug])

  if (state.status === 'loading') {
    return (
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <Skeleton className="aspect-square rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    )
  }

  if (state.status === 'not-found') {
    return (
      <div className="space-y-4">
        <Alert variant="error">This product could not be found or is no longer available.</Alert>
        <Link to="/products" className="text-sm text-primary hover:underline">
          ← Back to catalogue
        </Link>
      </div>
    )
  }

  if (state.status === 'error') {
    return <Alert variant="error">{state.message}</Alert>
  }

  const { product, categoryName } = state
  const outOfStock = product.availabilityStatus === 'out_of_stock' || product.stockQty === 0
  const maxQty = product.stockQty !== null ? Math.min(100, product.stockQty) : 100

  function addCurrentToCart() {
    addItem({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      imagePath: product.images[0] ?? null,
      unitPricePaise: product.basePricePaise,
      quantity,
      stockQty: product.stockQty,
      availabilityStatus: product.availabilityStatus,
      selectedThickness,
      selectedVariants: Object.keys(selectedVariants).length > 0 ? selectedVariants : null,
      customizationNote: customizationNote.trim() || null,
    })
  }

  return (
    <div className="space-y-6">
      <Link to="/products" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to catalogue
      </Link>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <div className="glass-panel aspect-square overflow-hidden rounded-2xl">
            <ProductImage path={product.images[activeImageIdx]} alt={product.title} />
          </div>
          {product.images.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {product.images.map((path, idx) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${
                    idx === activeImageIdx ? 'border-primary' : 'border-border'
                  }`}
                >
                  <ProductImage path={path} alt={`${product.title} thumbnail ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="space-y-2">
              {categoryName && <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{categoryName}</p>}
              <h1 className="text-2xl font-bold">{product.title}</h1>
              <div className="flex items-center gap-3">
                <span className="text-2xl font-bold text-primary">{formatPrice(product)}</span>
                <Badge variant={outOfStock ? 'danger' : 'success'}>
                  {outOfStock
                    ? 'Out of stock'
                    : product.availabilityStatus === 'made_to_order'
                      ? 'Made to order'
                      : `${product.stockQty ?? ''} In stock`}
                </Badge>
              </div>
            </div>

            {hasPriceRange(product) && (
              <p className="text-sm text-muted-foreground">
                The price depends on size, material and design. We confirm it before you pay.
              </p>
            )}

            <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">{product.description}</p>

            {product.dimensions &&
              (product.dimensions.widthCm || product.dimensions.heightCm || product.dimensions.depthCm || product.dimensions.notes) && (
                <div className="rounded-lg border border-border/70 bg-muted/40 p-3 text-xs space-y-1">
                  <p className="font-medium text-foreground">Dimensions</p>
                  <p className="text-muted-foreground">
                    {[
                      product.dimensions.widthCm ? `W: ${product.dimensions.widthCm} cm` : null,
                      product.dimensions.heightCm ? `H: ${product.dimensions.heightCm} cm` : null,
                      product.dimensions.depthCm ? `D: ${product.dimensions.depthCm} cm` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Standard'}
                  </p>
                  {product.dimensions.notes && <p className="text-muted-foreground">{product.dimensions.notes}</p>}
                </div>
              )}

            {product.thicknessOptions?.length > 0 && (
              <div className="space-y-2">
                <Label>Thickness</Label>
                <div className="flex flex-wrap gap-2">
                  {product.thicknessOptions.map((thickness) => (
                    <button
                      key={thickness}
                      type="button"
                      onClick={() => setSelectedThickness(thickness)}
                      className={`inline-flex items-center gap-1 min-h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors ${
                        selectedThickness === thickness
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border hover:bg-muted'
                      }`}
                    >
                      {selectedThickness === thickness && <Check className="h-3 w-3" />}
                      {thickness}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(product.variantOptions ?? []).map((variant) => (
              <div key={variant.name} className="space-y-2">
                <Label>{variant.name}</Label>
                <div className="flex flex-wrap gap-2">
                  {variant.values.map((val) => {
                    const active = selectedVariants[variant.name] === val
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSelectedVariants((prev) => ({ ...prev, [variant.name]: val }))}
                        className={`inline-flex items-center gap-1 min-h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors ${
                          active ? 'border-primary bg-primary/15 text-primary' : 'border-border hover:bg-muted'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {val}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}

            {product.customizable && (
              <div>
                <Label htmlFor="customization-note">Customization text / instructions (optional)</Label>
                <Textarea
                  id="customization-note"
                  maxLength={500}
                  placeholder="Enter name, house number, font preference, or engraving details…"
                  value={customizationNote}
                  onChange={(e) => setCustomizationNote(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-3 pt-2">
              <div className="flex items-center gap-3">
                <Label className="mb-0">Quantity</Label>
                <div className="inline-flex items-center rounded-lg border border-border">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1 || outOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-3.5 text-muted-foreground hover:text-foreground disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-10 text-center text-sm font-medium">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxQty || outOfStock}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    className="p-3.5 text-muted-foreground hover:text-foreground disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {!ONLINE_CHECKOUT && (
                <WhatsAppButton
                  className="w-full"
                  label={outOfStock ? 'Ask when it is available' : 'Order on WhatsApp'}
                  message={productMessage({
                    title: product.title,
                    price: formatPrice(product),
                    quantity,
                    thickness: selectedThickness,
                    variants: selectedVariants,
                    note: customizationNote,
                    url: window.location.href,
                  })}
                />
              )}
              {ONLINE_CHECKOUT && <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    addCurrentToCart()
                    showToast({ variant: 'success', title: `Added ${quantity} × "${product.title}" to cart` })
                  }}
                  className="flex-1"
                >
                  <ShoppingCart className="h-4 w-4" /> Add to cart
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={outOfStock}
                  onClick={() => {
                    addCurrentToCart()
                    navigate('/checkout')
                  }}
                  className="flex-1"
                >
                  Order now
                </Button>
              </div>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export function ProductDetailRoute() {
  const { slug } = useParams<{ slug: string }>()
  if (!slug) return <Alert variant="error">Product not found.</Alert>
  return <ProductDetailInner key={slug} slug={slug} />
}
