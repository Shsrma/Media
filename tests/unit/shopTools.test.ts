import { describe, expect, it } from 'vitest'
import { formatPrice, parseRupees, validatePriceRange } from '@/lib/pricing'
import { directionsUrl, EMPTY_STORE_SETTINGS, isGoogleMapsUrl, validateStoreSettings } from '@/lib/storeSettings'
import { customOrderMessage, draftMessage, normalizePhone, productMessage, whatsappLink } from '@/lib/whatsapp'

describe('prices', () => {
  it('shows a single price or a range', () => {
    expect(formatPrice({ basePricePaise: 129900 })).toBe('₹1,299')
    expect(formatPrice({ basePricePaise: 50000, maxPricePaise: 150050 })).toBe('₹500 – ₹1,500.50')
    expect(formatPrice({ basePricePaise: 50000, maxPricePaise: null })).toBe('₹500')
  })
  it('reads typed amounts', () => {
    expect(parseRupees(' ₹1,299.50 ')).toBe(129950)
    expect(parseRupees('')).toBeNull()
    expect(parseRupees('12abc')).toBeNaN()
    expect(parseRupees('-5')).toBeNaN()
  })
  it('rejects a bad range', () => {
    expect(validatePriceRange(100, null)).toBeNull()
    expect(validatePriceRange(100, 200)).toBeNull()
    expect(validatePriceRange(200, 200)).not.toBeNull()
    expect(validatePriceRange(100, Number.NaN)).not.toBeNull()
    expect(validatePriceRange(0, 200)).not.toBeNull()
  })
})

describe('WhatsApp', () => {
  it('accepts the usual ways of writing an Indian number', () => {
    for (const n of ['98765 43210', '09876543210', '+91 98765-43210', '0091 9876543210']) {
      expect(normalizePhone(n)).toBe('919876543210')
    }
    expect(normalizePhone('12345')).toBeNull()
    expect(normalizePhone('98765 4321x')).toBeNull()
  })
  it('keeps special characters and Hindi intact in the link', () => {
    const text = 'श्री & Sons #1?\nLine 2'
    const link = whatsappLink('9876543210', text)!
    expect(new URL(link).searchParams.get('text')).toBe(text)
  })
  it('leaves out empty details', () => {
    const message = productMessage({ title: 'Clock', price: '₹899', quantity: 2, thickness: null, note: ' ', url: 'https://x.test' })
    expect(message).toContain('Quantity: 2')
    expect(message).not.toContain('Thickness')
    expect(message).not.toContain('Details')
  })
  it('asks for a draft and explains AI pictures', () => {
    const message = customOrderMessage({ name: 'A', item: 'Rangoli', quantity: 50, size: '', material: '', occasion: 'Diwali', neededBy: '', details: 'Lotus', picture: 'ai' })
    expect(message).toContain('real product will look different')
    expect(message).toContain('send me a draft')
  })
  it('asks the customer to approve a draft', () => {
    const message = draftMessage({ customerName: '', item: 'Sign', size: '', material: '', quantity: 1, price: '₹900', readyBy: '', changes: '' })
    expect(message).toContain('Reply *APPROVED*')
    expect(message).not.toContain('Size:')
  })
})

describe('shop details', () => {
  it('only accepts real Google Maps links', () => {
    expect(isGoogleMapsUrl('https://maps.app.goo.gl/abc')).toBe(true)
    expect(isGoogleMapsUrl('https://www.google.com/maps/place/x')).toBe(true)
    expect(isGoogleMapsUrl('https://google.com.evil.test/maps')).toBe(false)
    expect(isGoogleMapsUrl('javascript:alert(1)')).toBe(false)
  })
  it('requires a WhatsApp number and address', () => {
    expect(Object.keys(validateStoreSettings(EMPTY_STORE_SETTINGS))).toEqual(['whatsapp', 'address'])
  })
  it('falls back to a map search for the address', () => {
    expect(directionsUrl(EMPTY_STORE_SETTINGS)).toBeNull()
    expect(directionsUrl({ ...EMPTY_STORE_SETTINGS, address: 'MI Road, Jaipur' })).toContain('MI%20Road')
  })
})
