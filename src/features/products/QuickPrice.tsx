import { useState, type FormEvent } from 'react'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/useToast'
import { formatPrice, parseRupees, validatePriceRange } from '@/lib/pricing'
import { updateProduct } from '@/lib/repositories/products'
import type { ProductDoc } from '@/types/firestore'

/** Shows the price and lets the seller change it without opening the full product form. */
export function QuickPrice({ product, onSaved }: { product: ProductDoc & { id: string }; onSaved: () => void }) {
  const { showToast } = useToast()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (!open) {
    return (
      <button
        type="button"
        className="inline-flex min-h-10 items-center gap-1.5 text-left font-medium hover:text-primary"
        aria-label={`Change price of ${product.title}, now ${formatPrice(product)}`}
        onClick={() => {
          setFrom(String(product.basePricePaise / 100))
          setTo(product.maxPricePaise ? String(product.maxPricePaise / 100) : '')
          setError(null)
          setOpen(true)
        }}
      >
        {formatPrice(product)} <Pencil className="h-3.5 w-3.5 shrink-0" />
      </button>
    )
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const basePricePaise = parseRupees(from)
    const maxPricePaise = parseRupees(to)
    const problem = validatePriceRange(basePricePaise, maxPricePaise)
    setError(problem)
    if (problem || basePricePaise === null) return
    setSaving(true)
    try {
      await updateProduct(product.id, { basePricePaise, maxPricePaise })
      showToast({ variant: 'success', title: 'Price updated.' })
      setOpen(false)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the price.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="w-56 space-y-2">
      <div className="flex items-center gap-2">
        <Input aria-label="Price from (₹)" inputMode="decimal" placeholder="From" value={from} onChange={(e) => setFrom(e.target.value)} autoFocus />
        <span>to</span>
        <Input aria-label="Price up to (₹), optional" inputMode="decimal" placeholder="Optional" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={saving}>Save price</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  )
}
