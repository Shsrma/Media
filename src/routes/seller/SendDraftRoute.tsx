import { useState, type FormEvent } from 'react'
import { MessageCircle } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatRupees, parseRupees } from '@/lib/pricing'
import { draftMessage, whatsappLink } from '@/lib/whatsapp'

const EMPTY = { phone: '', customerName: '', item: '', size: '', material: '', quantity: '1', price: '', readyBy: '', changes: '' }
type Fields = typeof EMPTY

export function SendDraftRoute() {
  const [form, setForm] = useState<Fields>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)

  function field(key: keyof Fields, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) {
    return (
      <div>
        <Label htmlFor={`draft-${key}`}>{label}</Label>
        <Input
          id={`draft-${key}`}
          value={form[key]}
          onChange={(e) => {
            setForm({ ...form, [key]: e.target.value })
            setLink(null)
          }}
          {...props}
        />
      </div>
    )
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const price = parseRupees(form.price)
    const quantity = Number(form.quantity)
    if (!form.item.trim()) return setError('Enter the item.')
    if (!price || price <= 0) return setError('Enter the total price.')
    if (!Number.isSafeInteger(quantity) || quantity < 1) return setError('Quantity must be 1 or more.')
    const href = whatsappLink(form.phone, draftMessage({ ...form, quantity, price: formatRupees(price) }))
    if (!href) return setError('Enter a valid customer WhatsApp number.')
    setLink(href)
    window.open(href, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Send a draft</h1>
        <p className="text-sm text-muted-foreground">
          Save a picture of the design from your cutting software first. This writes the message, and you attach the picture in
          WhatsApp.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {field('phone', 'Customer WhatsApp number', { type: 'tel', required: true })}
          {field('customerName', 'Customer name (optional)')}
          {field('item', 'Item', { required: true, placeholder: 'Rangoli set' })}
          {field('quantity', 'Quantity', { type: 'number', min: 1, inputMode: 'numeric', required: true })}
          {field('size', 'Final size', { placeholder: '12 × 8 inches' })}
          {field('material', 'Material', { placeholder: 'Acrylic 5mm' })}
          {field('price', 'Total price (₹)', { inputMode: 'decimal', required: true })}
          {field('readyBy', 'Ready by (optional)', { type: 'date' })}
        </div>
        <div>
          <Label htmlFor="draft-changes">What is different from the customer's picture? (optional)</Label>
          <Textarea
            id="draft-changes"
            placeholder="Thin lines made thicker so they do not break"
            value={form.changes}
            onChange={(e) => {
              setForm({ ...form, changes: e.target.value })
              setLink(null)
            }}
          />
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        {link && (
          <Alert variant="info">
            Attach the draft picture in the WhatsApp chat and send both. If WhatsApp did not open,{' '}
            <a href={link} target="_blank" rel="noopener noreferrer" className="font-medium underline">
              open it here
            </a>
            . Wait for the customer to reply APPROVED before cutting.
          </Alert>
        )}
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          <MessageCircle className="h-5 w-5" /> Open in WhatsApp
        </Button>
      </form>
    </div>
  )
}
