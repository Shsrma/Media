import { normalizePhone } from '@/lib/whatsapp'

/** Public contact details, stored in Firestore at settings/store and edited by the shop. */
export interface StoreSettings {
  whatsapp: string
  phone: string
  email: string
  address: string
  mapUrl: string
  hours: string
}

export const EMPTY_STORE_SETTINGS: StoreSettings = { whatsapp: '', phone: '', email: '', address: '', mapUrl: '', hours: '' }

export function readStoreSettings(data: Record<string, unknown> | null): StoreSettings {
  const result = { ...EMPTY_STORE_SETTINGS }
  for (const key of Object.keys(result) as (keyof StoreSettings)[]) {
    const value = data?.[key]
    if (typeof value === 'string') result[key] = value
  }
  return result
}

export function isGoogleMapsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return false
    if (url.hostname === 'maps.app.goo.gl') return true
    if (url.hostname === 'goo.gl') return url.pathname.startsWith('/maps')
    if (/^maps\.google\.(com|co\.in)$/.test(url.hostname)) return true
    return /^(www\.)?google\.(com|co\.in)$/.test(url.hostname) && url.pathname.startsWith('/maps')
  } catch {
    return false
  }
}

export type StoreSettingsErrors = Partial<Record<keyof StoreSettings, string>>

export function validateStoreSettings(s: StoreSettings): StoreSettingsErrors {
  const errors: StoreSettingsErrors = {}
  if (!normalizePhone(s.whatsapp)) errors.whatsapp = 'Enter the WhatsApp number, for example 98765 43210.'
  if (s.phone.trim() && !normalizePhone(s.phone)) errors.phone = 'Enter a valid phone number, or leave it empty.'
  if (s.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email.trim())) errors.email = 'Enter a valid email, or leave it empty.'
  if (!s.address.trim()) errors.address = 'Enter the shop address so customers can find you.'
  if (s.mapUrl.trim() && !isGoogleMapsUrl(s.mapUrl.trim())) errors.mapUrl = 'Paste a Google Maps link, or leave it empty.'
  return errors
}

export function directionsUrl(s: StoreSettings): string | null {
  if (isGoogleMapsUrl(s.mapUrl)) return s.mapUrl
  return s.address.trim()
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Shree Creation, ${s.address.trim()}`)}`
    : null
}
