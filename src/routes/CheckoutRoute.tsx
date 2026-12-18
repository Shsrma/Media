import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert } from '@/components/ui/alert'
import { EmptyState } from '@/components/ui/empty-state'
import { useCart } from '@/hooks/useCart'
import { useToast } from '@/hooks/useToast'
import { placeCatalogueOrderFn } from '@/lib/functions-api'

type PaymentMethod = 'cash' | 'upi' | 'bank_transfer'

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: 'upi', label: 'UPI', hint: 'Pay via UPI after workshop confirmation' },
  { value: 'cash', label: 'Cash (Delivery / Jaipur pickup)', hint: 'Pay cash on delivery or at the Jaipur workshop' },
  { value: 'bank_transfer', label: 'Bank transfer (NEFT / IMPS)', hint: 'Direct bank transfer against your order reference' },
]

export function CheckoutRoute() {
  const { items, subtotalPaise, totalItems, clearCart } = useCart()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [line1, setLine1] = useState('')
  const [line2, setLine2] = useState('')
  const [city, setCity] = useState('Jaipur')
  const [stateName, setStateName] = useState('Rajasthan')
  const [pincode, setPincode] = useState('')
  const [country, setCountry] = useState('India')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (items.length === 0) {
    return (
      <EmptyState
        title="No items in cart"
        description="Add products from the catalogue before checking out."
        action={
          <Link to="/products">
            <Button type="button">Browse catalogue</Button>
          </Link>
        }
      />
    )
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!line1.trim() || !city.trim() || !stateName.trim() || !pincode.trim() || !country.trim()) {
      setError('Please complete all required shipping address fields.')
      return
    }

    setSubmitting(true)
    try {
      const result = await placeCatalogueOrderFn({
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          selectedThickness: item.selectedThickness,
          selectedVariants: item.selectedVariants,
          customizationNote: item.customizationNote,
        })),
        shippingAddress: {
          line1: line1.trim(),
          line2: line2.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pincode: pincode.trim(),
          country: country.trim(),
        },
        paymentMethod,
      })

      clearCart()
      showToast({ variant: 'success', title: 'Order placed successfully!' })
      navigate(`/orders/${result.data.orderId}`, { replace: true })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not place order.'
      setError(message)
      showToast({ variant: 'error', title: 'Order failed', description: message })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/cart" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to cart
      </Link>

      <div>
        <h1 className="text-2xl font-bold">Checkout</h1>
        <p className="text-sm text-muted-foreground">Enter your delivery details and preferred manual payment method.</p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Delivery address</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="addr-line1">Address line 1</Label>
                <Input
                  id="addr-line1"
                  required
                  placeholder="House / shop no., street, landmark"
                  value={line1}
                  onChange={(e) => setLine1(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="addr-line2">Address line 2 (optional)</Label>
                <Input id="addr-line2" placeholder="Area, colony, floor" value={line2} onChange={(e) => setLine2(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="addr-city">City</Label>
                <Input id="addr-city" required value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="addr-state">State</Label>
                <Input id="addr-state" required value={stateName} onChange={(e) => setStateName(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="addr-pin">PIN code</Label>
                <Input id="addr-pin" required placeholder="302012" value={pincode} onChange={(e) => setPincode(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="addr-country">Country</Label>
                <Input id="addr-country" required value={country} onChange={(e) => setCountry(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Manual payment method</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {PAYMENT_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    paymentMethod === opt.value ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={opt.value}
                    checked={paymentMethod === opt.value}
                    onChange={() => setPaymentMethod(opt.value)}
                    className="mt-1"
                  />
                  <div>
                    <p className="text-sm font-medium">{opt.label}</p>
                    <p className="text-xs text-muted-foreground">{opt.hint}</p>
                  </div>
                </label>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Summary ({totalItems} items)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2 text-sm">
              {items.map((item) => (
                <li key={item.key} className="flex justify-between gap-2">
                  <span className="text-muted-foreground">
                    {item.title} × {item.quantity}
                  </span>
                  <span className="font-medium shrink-0">
                    ₹{((item.unitPricePaise * item.quantity) / 100).toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t border-border pt-3 flex justify-between text-base font-bold">
              <span>Total</span>
              <span className="text-primary">₹{(subtotalPaise / 100).toFixed(2)}</span>
            </div>
            {error && <Alert variant="error">{error}</Alert>}
            <Button type="submit" size="lg" className="w-full" loading={submitting}>
              <CheckCircle2 className="h-4 w-4" /> Place order
            </Button>
          </CardContent>
        </Card>
      </form>
    </div>
  )
}
