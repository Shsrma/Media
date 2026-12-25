/** Returns digits with a country code (91 is assumed for 10-digit numbers), or null if it is not a phone number. */
export function normalizePhone(input: string): string | null {
  if (/[^\d\s()+-]/.test(input)) return null
  let digits = input.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) digits = `91${digits}`
  return digits.length >= 11 && digits.length <= 15 && !digits.startsWith('0') ? digits : null
}

export function whatsappLink(phone: string, message: string): string | null {
  const digits = normalizePhone(phone)
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null
}

/** Joins only the lines that have a value, so messages never contain "Size: " with nothing after it. */
function lines(rows: (string | null | undefined | false)[]): string {
  return rows.filter(Boolean).join('\n')
}

export interface ProductEnquiry {
  title: string
  price: string
  quantity: number
  thickness?: string | null
  variants?: Record<string, string>
  note?: string
  url: string
}

export function productMessage(e: ProductEnquiry): string {
  return lines([
    'Hello Shree Creation, I would like to order:',
    `*${e.title}*`,
    `Quantity: ${e.quantity}`,
    e.thickness && `Thickness: ${e.thickness}`,
    ...Object.entries(e.variants ?? {}).map(([k, v]) => `${k}: ${v}`),
    e.note?.trim() && `Details: ${e.note.trim()}`,
    `Price on website: ${e.price}`,
    e.url,
  ])
}

export interface CustomEnquiry {
  name: string
  item: string
  quantity: number
  size: string
  material: string
  occasion: string
  neededBy: string
  details: string
  picture: 'none' | 'photo' | 'ai' | 'file'
}

const PICTURE_TEXT: Record<CustomEnquiry['picture'], string | null> = {
  none: null,
  photo: 'I will send a photo or sketch in this chat.',
  ai: 'I will send an AI-made picture in this chat. I understand the real product will look different.',
  file: 'I will send a design file in this chat.',
}

export function customOrderMessage(e: CustomEnquiry): string {
  return lines([
    'Hello Shree Creation, I need a custom order:',
    `Name: ${e.name.trim()}`,
    `Item: ${e.item}`,
    `Quantity: ${e.quantity}`,
    e.size.trim() && `Size: ${e.size.trim()}`,
    e.material.trim() && `Material: ${e.material.trim()}`,
    e.occasion.trim() && `Festival or occasion: ${e.occasion.trim()}`,
    e.neededBy && `Needed by: ${e.neededBy}`,
    e.details.trim() && `Details: ${e.details.trim()}`,
    PICTURE_TEXT[e.picture],
    'Please send me a draft and the final price before you start cutting.',
  ])
}

export interface DraftDetails {
  customerName: string
  item: string
  size: string
  material: string
  quantity: number
  price: string
  readyBy: string
  changes: string
}

export function draftMessage(d: DraftDetails): string {
  return lines([
    `Hello${d.customerName.trim() ? ` ${d.customerName.trim()}` : ''}, this is Shree Creation. Here is the draft of your design.`,
    `Item: ${d.item.trim()}`,
    `Quantity: ${d.quantity}`,
    d.size.trim() && `Size: ${d.size.trim()}`,
    d.material.trim() && `Material: ${d.material.trim()}`,
    `Total price: ${d.price}`,
    d.readyBy && `Ready by: ${d.readyBy}`,
    d.changes.trim() && `Different from your picture: ${d.changes.trim()}`,
    'The draft shows the shape and layout. Colour, shine and lighting can look a little different on the real product.',
    'Please check the spelling, size and design. Reply *APPROVED* to start cutting, or tell us what to change.',
  ])
}
