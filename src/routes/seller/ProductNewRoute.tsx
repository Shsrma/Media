import { ProductForm } from '@/features/products/ProductForm'

export function ProductNewRoute() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Add product</h1>
        <p className="text-sm text-muted-foreground">Fill in the details below. You can save as a draft and publish later.</p>
      </div>
      <ProductForm mode="create" />
    </div>
  )
}
