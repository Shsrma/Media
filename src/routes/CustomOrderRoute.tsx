import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useStoreSettings } from '@/hooks/useStoreSettings'
import { customOrderMessage, whatsappLink, type CustomEnquiry } from '@/lib/whatsapp'

const ITEMS = ['Nameplate', 'Key holder', 'Wall décor', 'Rangoli', 'LED or neon sign', 'Cutting only (my own design)', 'Something else']

const STEPS = [
  ['Send your idea', 'Tell us the size and quantity. A photo or sketch helps.'],
  ['See a draft', 'We prepare the design in our cutting software and send you a picture with the final price.'],
  ['Approve it', 'Ask for changes if you need them. We start cutting only after you approve.'],
]

export function CustomOrderRoute() {
  const [params] = useSearchParams()
  const bulk = params.get('type') === 'bulk'
  const { settings, status } = useStoreSettings()
  const [form, setForm] = useState<CustomEnquiry>({
    name: '',
    item: bulk ? 'Rangoli' : 'Nameplate',
    quantity: bulk ? 50 : 1,
    size: '',
    material: '',
    occasion: '',
    neededBy: '',
    details: '',
    picture: 'none',
  })
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)

  function set<K extends keyof CustomEnquiry>(key: K, value: CustomEnquiry[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setLink(null)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.name.trim() || !form.details.trim()) return setError('Enter your name and describe what you need.')
    if (!Number.isSafeInteger(form.quantity) || form.quantity < 1) return setError('Quantity must be 1 or more.')
    const href = whatsappLink(settings.whatsapp, customOrderMessage(form))
    if (!href) {
      return setError(status === 'loading' ? 'Still loading the shop number. Try again in a moment.' : 'The shop number is not available. Please use the contact page.')
    }
    setLink(href)
    window.open(href, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-bold">Custom and bulk orders</h1>
        <p className="mt-1 text-muted-foreground">
          Key holders, wall décor, rangolis, signs and more, for one piece or a festival batch. Custom work costs more than
          ready designs, and you see the final price before we start.
        </p>
      </div>

      <ol className="grid gap-5 sm:grid-cols-3">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="border-t-2 border-primary pt-3">
            <p className="font-semibold">
              {i + 1}. {title}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ol>

      <form onSubmit={handleSubmit} className="glass-panel max-w-3xl space-y-5 rounded-2xl p-5 sm:p-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="co-name">Your name</Label>
            <Input id="co-name" autoComplete="name" required value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div>
            <Label htmlFor="co-item">What do you need?</Label>
            <Select id="co-item" value={form.item} onChange={(e) => set('item', e.target.value)}>
              {ITEMS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="co-qty">Quantity</Label>
            <Input
              id="co-qty"
              type="number"
              inputMode="numeric"
              min="1"
              required
              value={form.quantity || ''}
              onChange={(e) => set('quantity', Number(e.target.value))}
            />
          </div>
          <div>
            <Label htmlFor="co-size">Size (optional)</Label>
            <Input id="co-size" placeholder="12 × 8 inches" value={form.size} onChange={(e) => set('size', e.target.value)} />
          </div>
          <div>
            <Label htmlFor="co-material">Material (optional)</Label>
            <Input id="co-material" placeholder="Acrylic, MDF or not sure" value={form.material} onChange={(e) => set('material', e.target.value)} />
          </div>
          <div>
            <Label htmlFor="co-date">Needed by (optional)</Label>
            <Input id="co-date" type="date" value={form.neededBy} onChange={(e) => set('neededBy', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="co-occasion">Festival or occasion (optional)</Label>
            <Input id="co-occasion" placeholder="Diwali, wedding, shop opening" value={form.occasion} onChange={(e) => set('occasion', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="co-details">Describe the design</Label>
            <Textarea
              id="co-details"
              required
              maxLength={800}
              placeholder="Names or text, colours, and where it will be used"
              value={form.details}
              onChange={(e) => set('details', e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="co-picture">Do you have a picture of the design?</Label>
            <Select id="co-picture" value={form.picture} onChange={(e) => set('picture', e.target.value as CustomEnquiry['picture'])}>
              <option value="none">No, please help me with the design</option>
              <option value="photo">Yes, a photo or sketch</option>
              <option value="ai">Yes, a picture made with AI</option>
              <option value="file">Yes, a design file (PDF, SVG, DXF or CDR)</option>
            </Select>
          </div>
        </div>

        {form.picture === 'ai' && (
          <Alert variant="info">
            AI pictures often show glow, depth and tiny details that cannot be cut from a real sheet, so the finished piece
            will look different. Go by the draft we send you, not the AI picture.
          </Alert>
        )}
        {error && (
          <Alert variant="error">
            {error}{' '}
            <Link to="/contact" className="underline">
              Contact page
            </Link>
          </Alert>
        )}
        {link && (
          <Alert variant="info">
            Press send in WhatsApp{form.picture !== 'none' ? ', then attach your picture or file in the same chat' : ''}. If
            WhatsApp did not open,{' '}
            <a href={link} target="_blank" rel="noopener noreferrer" className="font-medium underline">
              open it here
            </a>
            .
          </Alert>
        )}
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          <MessageCircle className="h-5 w-5" /> Continue on WhatsApp
        </Button>
      </form>
    </div>
  )
}
