import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ProductForm } from '@/features/products/ProductForm'
import { productsRepository } from '@/lib/repositories/products'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert } from '@/components/ui/alert'
import type { ProductDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'not-found' }
  | { status: 'ready'; product: ProductDoc & { id: string } }

/**
 * Keyed by `id` from the outer wrapper below, so navigating from one
 * product's edit page to another's remounts this component from scratch
 * (fresh `useState('loading')`) instead of reusing one with the previous
 * product's state — calling `setState` synchronously inside the effect to
 * force the same reset is both an anti-pattern (cascading renders) and was
 * the original bug (`ProductForm` briefly rendered the old product before
 * the new fetch resolved).
 */
function ProductEditRouteForId({ id }: { id: string }) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let active = true
    productsRepository
      .get(id)
      .then((product) => {
        if (active) setState(product ? { status: 'ready', product } : { status: 'not-found' })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load product.' })
      })
    return () => {
      active = false
    }
  }, [id])

  if (state.status === 'loading') {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    )
  }

  if (state.status === 'error') {
    return <Alert variant="error">{state.message}</Alert>
  }

  if (state.status === 'not-found') {
    return <Alert variant="error">That product could not be found.</Alert>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Edit product</h1>
        <p className="text-sm text-muted-foreground">{state.product.title}</p>
      </div>
      <ProductForm mode="edit" initialProduct={state.product} />
    </div>
  )
}

export function ProductEditRoute() {
  const { id } = useParams<{ id: string }>()
  if (!id) return <Alert variant="error">That product could not be found.</Alert>
  return <ProductEditRouteForId key={id} id={id} />
}
