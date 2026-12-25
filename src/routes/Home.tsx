import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Layers, Sparkles, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ProductImage } from '@/components/store/ProductImage'
import { listActiveCategoriesForStorefront } from '@/lib/repositories/categories'
import { listActiveProductsForStorefront } from '@/lib/repositories/products'
import { formatPrice } from '@/lib/pricing'
import { ONLINE_CHECKOUT } from '@/lib/features'
import { useAuth } from '@/hooks/useAuth'
import type { CategoryDoc, ProductDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; products: (ProductDoc & { id: string })[]; categories: (CategoryDoc & { id: string })[] }

export function Home() {
  const { role } = useAuth()
  const isSeller = role === 'seller' || role === 'superAdmin'
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let active = true
    Promise.all([listActiveProductsForStorefront(12), listActiveCategoriesForStorefront(12)])
      .then(([products, categories]) => {
        if (active) setState({ status: 'ready', products, categories })
      })
      .catch(() => {
        if (active) setState({ status: 'error' })
      })
    return () => {
      active = false
    }
  }, [])

  const featuredProducts =
    state.status === 'ready'
      ? (state.products.filter((p) => p.isFeatured).length > 0
          ? state.products.filter((p) => p.isFeatured)
          : state.products
        ).slice(0, 4)
      : []

  return (
    <div className="space-y-10">
      <section className="glass-panel rounded-2xl p-6 shadow-xl sm:p-10">
        <div className="max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Shree Creation · Jaipur, Rajasthan
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Precision laser-cut nameplates, LED signage &amp; custom décor
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Explore ready-to-order acrylic, MDF, and sunboard creations crafted in Jaipur—or send us your own design and see a draft before we cut.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/products">
              <Button type="button" size="lg">
                Browse catalogue <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to={ONLINE_CHECKOUT ? '/cart' : '/custom-order'}>
              <Button type="button" size="lg" variant="outline">
                {ONLINE_CHECKOUT ? 'View cart' : 'Custom design'}
              </Button>
            </Link>
            {isSeller && (
              <Link to="/seller">
                <Button type="button" size="lg" variant="secondary">
                  Seller workspace
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      {state.status === 'ready' && state.categories.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Layers className="h-4 w-4 text-primary" /> Categories
            </h2>
            <Link to="/products" className="text-xs font-medium text-primary hover:underline">
              All products
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {state.categories.map((c) => (
              <Link
                key={c.id}
                to={`/products?category=${encodeURIComponent(c.id)}`}
                className="glass-panel rounded-xl px-4 py-2 text-sm font-medium transition-colors hover:border-primary/60 hover:text-primary"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Featured creations</h2>
          <Link to="/products" className="text-xs font-medium text-primary hover:underline">
            View full catalogue →
          </Link>
        </div>

        {state.status === 'loading' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-xl" />
            ))}
          </div>
        )}

        {state.status === 'ready' && featuredProducts.length === 0 && (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            No active catalogue products yet. Check back soon or browse the catalogue.
          </Card>
        )}

        {state.status === 'ready' && featuredProducts.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featuredProducts.map((p) => (
              <Link key={p.id} to={`/products/${p.slug || p.id}`} className="group block">
                <Card className="h-full overflow-hidden transition-transform duration-150 group-hover:-translate-y-0.5">
                  <div className="aspect-[4/3] overflow-hidden bg-muted">
                    <ProductImage path={p.images[0]} alt={p.title} />
                  </div>
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-2 text-sm font-semibold group-hover:text-primary">{p.title}</h3>
                      {p.isFeatured && <Star aria-label="Featured" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />}
                    </div>
                    <p className="line-clamp-2 text-xs text-muted-foreground">{p.description}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-base font-bold text-primary">{formatPrice(p)}</span>
                      <Badge variant={p.availabilityStatus === 'out_of_stock' ? 'danger' : 'success'}>
                        {p.availabilityStatus === 'in_stock'
                          ? 'In stock'
                          : p.availabilityStatus === 'made_to_order'
                            ? 'Made to order'
                            : 'Out of stock'}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="border-t-2 border-primary pt-6">
        <h2 className="text-xl font-semibold">Festive and bulk orders</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Key holders, wall décor and rangolis in quantity for Diwali, weddings and shops. Tell us how many you need and by
          when, so we can plan the cutting.
        </p>
        <Link
          to="/custom-order?type=bulk"
          className="mt-4 inline-flex min-h-11 items-center gap-2 font-medium text-primary hover:underline"
        >
          Ask about a bulk order <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    </div>
  )
}
