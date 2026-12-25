import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, ArchiveRestore, Package, Plus, Search, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Alert } from '@/components/ui/alert'
import { QuickPrice } from '@/features/products/QuickPrice'
import { useToast } from '@/hooks/useToast'
import { archiveProduct, listAllProductsForSeller, restoreProduct } from '@/lib/repositories/products'
import { listAllCategoriesForSeller } from '@/lib/repositories/categories'
import type { CategoryDoc, ProductDoc } from '@/types/firestore'

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; products: (ProductDoc & { id: string })[]; categories: (CategoryDoc & { id: string })[] }

const PAGE_SIZE = 10

export function ProductList() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all')
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'in_stock' | 'made_to_order' | 'out_of_stock'>('all')
  const [page, setPage] = useState(0)
  const [reloadToken, setReloadToken] = useState(0)
  const { showToast } = useToast()

  useEffect(() => {
    let active = true
    Promise.all([listAllProductsForSeller(), listAllCategoriesForSeller()])
      .then(([products, categories]) => {
        if (active) setState({ status: 'ready', products, categories })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load products.' })
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  function load() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  const filtered = useMemo(() => {
    if (state.status !== 'ready') return []
    return state.products.filter((p) => {
      if (search && !p.title.toLowerCase().includes(search.toLowerCase()) && !p.slug.toLowerCase().includes(search.toLowerCase())) {
        return false
      }
      if (categoryFilter && p.categoryId !== categoryFilter) return false
      if (statusFilter === 'active' && !p.isActive) return false
      if (statusFilter === 'archived' && p.isActive) return false
      if (availabilityFilter !== 'all' && (p.availabilityStatus ?? 'in_stock') !== availabilityFilter) return false
      return true
    })
  }, [state, search, categoryFilter, statusFilter, availabilityFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pageItems = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)

  async function handleArchiveToggle(product: ProductDoc & { id: string }) {
    try {
      if (product.isActive) {
        await archiveProduct(product.id)
        showToast({ variant: 'success', title: `${product.title} archived.` })
      } else {
        await restoreProduct(product.id)
        showToast({ variant: 'success', title: `${product.title} restored.` })
      }
      load()
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not update product',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    }
  }

  const categoryName = (id: string) => (state.status === 'ready' ? state.categories.find((c) => c.id === id)?.name : null)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Products</h1>
          <p className="text-sm text-muted-foreground">Manage your catalogue — create, edit, and archive products.</p>
        </div>
        <Link to="/seller/products/new">
          <Button type="button">
            <Plus className="h-4 w-4" /> Add product
          </Button>
        </Link>
      </div>

      {state.status === 'ready' && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name or slug…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              className="pl-9"
            />
          </div>
          <Select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value)
              setPage(0)
            }}
            className="sm:w-56"
          >
            <option value="">All categories</option>
            {state.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by publish status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter)
              setPage(0)
            }}
            className="sm:w-40"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </Select>
          <Select
            aria-label="Filter by availability"
            value={availabilityFilter}
            onChange={(e) => {
              setAvailabilityFilter(e.target.value as typeof availabilityFilter)
              setPage(0)
            }}
            className="sm:w-44"
          >
            <option value="all">All availability</option>
            <option value="in_stock">In stock</option>
            <option value="made_to_order">Made to order</option>
            <option value="out_of_stock">Out of stock</option>
          </Select>
        </div>
      )}

      {state.status === 'loading' && (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <Alert variant="error">
          {state.message}
          <div className="mt-2">
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {state.status === 'ready' && state.products.length === 0 && (
        <EmptyState
          icon={Package}
          title="No products yet"
          description="Add your first product to start building your catalogue."
          action={
            <Link to="/seller/products/new">
              <Button type="button" size="sm">
                <Plus className="h-4 w-4" /> Add product
              </Button>
            </Link>
          }
        />
      )}

      {state.status === 'ready' && state.products.length > 0 && filtered.length === 0 && (
        <EmptyState icon={Search} title="No products match your filters" description="Try a different search term or clear the filters." />
      )}

      {state.status === 'ready' && filtered.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border md:hidden">
          {pageItems.map((p) => (
            <li key={p.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <Link to={`/seller/products/${p.id}/edit`} className="font-medium hover:text-primary">
                  {p.title}
                </Link>
                <Badge variant={p.isActive ? 'success' : 'muted'}>{p.isActive ? 'Active' : 'Archived'}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{categoryName(p.categoryId) ?? 'No category'}</p>
              <QuickPrice product={p} onSaved={load} />
              <div className="flex gap-2">
                <Link
                  to={`/seller/products/${p.id}/edit`}
                  className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted"
                >
                  Edit
                </Link>
                <Button type="button" variant="ghost" onClick={() => handleArchiveToggle(p)}>
                  {p.isActive ? 'Archive' : 'Restore'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {state.status === 'ready' && filtered.length > 0 && (
        <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((p) => (
                <tr key={p.id} className="border-t border-border/60">
                  <td className="px-4 py-3">
                    <Link to={`/seller/products/${p.id}/edit`} className="font-medium hover:text-primary">
                      {p.title}
                    </Link>
                    {p.isFeatured && (
                      <span title="Featured product">
                        <Star aria-label="Featured product" className="ml-1.5 inline h-3.5 w-3.5 text-amber-500" />
                      </span>
                    )}
                    <div className="text-xs text-muted-foreground">{p.slug}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{categoryName(p.categoryId) ?? '—'}</td>
                  <td className="px-4 py-3"><QuickPrice product={p} onSaved={load} /></td>
                  <td className="px-4 py-3">
                    <Badge variant={p.isActive ? 'success' : 'muted'}>{p.isActive ? 'Active' : 'Archived'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Link to={`/seller/products/${p.id}/edit`}>
                        <Button type="button" size="sm" variant="outline">
                          Edit
                        </Button>
                      </Link>
                      <Button type="button" size="sm" variant="ghost" onClick={() => handleArchiveToggle(p)}>
                        {p.isActive ? <Archive className="h-3.5 w-3.5" /> : <ArchiveRestore className="h-3.5 w-3.5" />}
                        {p.isActive ? 'Archive' : 'Restore'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {state.status === 'ready' && filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {safePage + 1} of {pageCount}
          </span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" disabled={safePage === 0} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
