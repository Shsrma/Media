import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Package, Search, ShoppingCart, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Alert } from '@/components/ui/alert'
import { ProductImage } from '@/components/store/ProductImage'
import { formatPrice } from '@/lib/pricing'
import { ONLINE_CHECKOUT } from '@/lib/features'
import { useCart } from '@/hooks/useCart'
import { useToast } from '@/hooks/useToast'
import { listActiveCategoriesForStorefront } from '@/lib/repositories/categories'
import { listActiveProductsForStorefront } from '@/lib/repositories/products'
import type { CategoryDoc, ProductDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; products: (ProductDoc & { id: string })[]; categories: (CategoryDoc & { id: string })[] }

export function ProductsRoute() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [search, setSearch] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | ProductDoc['availabilityStatus']>('all')
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured')
  const [reloadToken, setReloadToken] = useState(0)
  const { addItem } = useCart()
  const { showToast } = useToast()

  const categoryFilter = searchParams.get('category') ?? ''

  useEffect(() => {
    let active = true
    Promise.all([listActiveProductsForStorefront(200), listActiveCategoriesForStorefront(100)])
      .then(([products, categories]) => {
        if (active) setState({ status: 'ready', products, categories })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load catalogue.' })
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  function reload() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  const filtered = useMemo(() => {
    if (state.status !== 'ready') return []
    const items = state.products.filter((p) => {
      if (categoryFilter && p.categoryId !== categoryFilter) return false
      if (availabilityFilter !== 'all' && p.availabilityStatus !== availabilityFilter) return false
      if (search) {
        const needle = search.toLowerCase()
        if (!p.title.toLowerCase().includes(needle) && !p.description.toLowerCase().includes(needle)) return false
      }
      return true
    })

    return [...items].sort((a, b) => {
      if (sortBy === 'price_asc') return a.basePricePaise - b.basePricePaise
      if (sortBy === 'price_desc') return b.basePricePaise - a.basePricePaise
      return Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured))
    })
  }, [state, categoryFilter, availabilityFilter, search, sortBy])

  const categoryName = (id: string) => (state.status === 'ready' ? state.categories.find((c) => c.id === id)?.name : null)

  function handleQuickAdd(product: ProductDoc & { id: string }) {
    const defaultVariants: Record<string, string> = {}
    for (const v of product.variantOptions ?? []) {
      if (v.name && v.values.length > 0) defaultVariants[v.name] = v.values[0]
    }
    addItem({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      imagePath: product.images[0] ?? null,
      unitPricePaise: product.basePricePaise,
      quantity: 1,
      stockQty: product.stockQty,
      availabilityStatus: product.availabilityStatus,
      selectedThickness: product.thicknessOptions?.[0] ?? null,
      selectedVariants: Object.keys(defaultVariants).length > 0 ? defaultVariants : null,
    })
    showToast({ variant: 'success', title: `Added "${product.title}" to cart` })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Product catalogue</h1>
        <p className="text-sm text-muted-foreground">Browse acrylic, MDF, sunboard, nameplates, and LED signage.</p>
      </div>

      {state.status === 'ready' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search products"
              placeholder="Search products…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              const next = new URLSearchParams(searchParams)
              if (e.target.value) next.set('category', e.target.value)
              else next.delete('category')
              setSearchParams(next)
            }}
          >
            <option value="">All categories</option>
            {state.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by availability"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value as typeof availabilityFilter)}
          >
            <option value="all">All availability</option>
            <option value="in_stock">In stock</option>
            <option value="made_to_order">Made to order</option>
            <option value="out_of_stock">Out of stock</option>
          </Select>
          <Select aria-label="Sort products" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="featured">Featured first</option>
            <option value="price_asc">Price: Low to high</option>
            <option value="price_desc">Price: High to low</option>
          </Select>
        </div>
      )}

      {state.status === 'loading' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-80 rounded-xl" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <Alert variant="error">
          {state.message}
          <div className="mt-2">
            <Button type="button" size="sm" variant="outline" onClick={reload}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {state.status === 'ready' && filtered.length === 0 && (
        <EmptyState
          icon={Package}
          title="No matching products"
          description="Try clearing your search or selecting another category."
          action={
            (search || categoryFilter || availabilityFilter !== 'all') && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('')
                  setAvailabilityFilter('all')
                  setSearchParams({})
                }}
              >
                Reset filters
              </Button>
            )
          }
        />
      )}

      {state.status === 'ready' && filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => {
            const outOfStock = product.availabilityStatus === 'out_of_stock' || product.stockQty === 0
            return (
              <Card key={product.id} className="flex flex-col overflow-hidden">
                <Link to={`/products/${product.slug || product.id}`} className="block aspect-[4/3] overflow-hidden bg-muted">
                  <ProductImage path={product.images[0]} alt={product.title} />
                </Link>
                <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/products/${product.slug || product.id}`}
                        className="font-semibold leading-snug hover:text-primary"
                      >
                        {product.title}
                      </Link>
                      {product.isFeatured && <Star aria-label="Featured" className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />}
                    </div>
                    <p className="text-xs text-muted-foreground">{categoryName(product.categoryId) ?? 'Catalogue'}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{product.description}</p>
                  </div>

                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-primary">{formatPrice(product)}</span>
                      <Badge variant={outOfStock ? 'danger' : 'success'}>
                        {outOfStock
                          ? 'Out of stock'
                          : product.availabilityStatus === 'made_to_order'
                            ? 'Made to order'
                            : `${product.stockQty ?? 'In'} stock`}
                      </Badge>
                    </div>
                    <div className="flex gap-2">
                      <Link to={`/products/${product.slug || product.id}`} className="flex-1">
                        <Button type="button" variant="outline" className="w-full">
                          {ONLINE_CHECKOUT ? 'View details' : 'View and order'}
                        </Button>
                      </Link>
                      {ONLINE_CHECKOUT && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={outOfStock}
                        onClick={() => handleQuickAdd(product)}
                        className="flex-1"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        Add to cart
                      </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
