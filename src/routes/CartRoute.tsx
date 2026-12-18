import { Link } from 'react-router-dom'
import { ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ProductImage } from '@/components/store/ProductImage'
import { useCart } from '@/hooks/useCart'
import { useAuth } from '@/hooks/useAuth'

export function CartRoute() {
  const { items, subtotalPaise, totalItems, updateQuantity, removeItem, clearCart } = useCart()
  const { user } = useAuth()

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingCart}
        title="Your cart is empty"
        description="Browse our laser-cut acrylic, MDF, and LED signage catalogue to add products."
        action={
          <Link to="/products">
            <Button type="button">Browse catalogue</Button>
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Shopping cart</h1>
          <p className="text-sm text-muted-foreground">{totalItems} item(s) ready for checkout</p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={clearCart}>
          Clear cart
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          {items.map((item) => {
            const maxQty = item.stockQty !== null ? Math.min(100, item.stockQty) : 100
            return (
              <Card key={item.key}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                  <Link
                    to={`/products/${item.slug || item.productId}`}
                    className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted"
                  >
                    <ProductImage path={item.imagePath} alt={item.title} />
                  </Link>
                  <div className="flex-1 space-y-1">
                    <Link to={`/products/${item.slug || item.productId}`} className="font-semibold hover:text-primary">
                      {item.title}
                    </Link>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {item.selectedThickness && <span>Thickness: {item.selectedThickness}</span>}
                      {item.selectedVariants &&
                        Object.entries(item.selectedVariants).map(([k, v]) => (
                          <span key={k}>
                            {k}: {v}
                          </span>
                        ))}
                    </div>
                    {item.customizationNote && (
                      <p className="text-xs text-muted-foreground">Note: {item.customizationNote}</p>
                    )}
                    <p className="text-sm font-medium text-primary">
                      ₹{(item.unitPricePaise / 100).toFixed(2)} each
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                    <div className="inline-flex items-center rounded-lg border border-border">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.title}`}
                        onClick={() => updateQuantity(item.key, item.quantity - 1)}
                        className="p-2 text-muted-foreground hover:text-foreground"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-8 text-center text-sm font-medium">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.title}`}
                        disabled={item.quantity >= maxQty}
                        onClick={() => updateQuantity(item.key, item.quantity + 1)}
                        className="p-2 text-muted-foreground hover:text-foreground disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold">
                        ₹{((item.unitPricePaise * item.quantity) / 100).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() => removeItem(item.key)}
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Order summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal ({totalItems} items)</span>
              <span className="font-semibold">₹{(subtotalPaise / 100).toFixed(2)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Final total and stock availability are verified by the server when placing your order.
            </p>
            <Link to="/checkout" className="block">
              <Button type="button" className="w-full" size="lg">
                {user ? 'Proceed to checkout' : 'Sign in & checkout'} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
