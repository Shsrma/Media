/** Selling prices are stored in paise. `maxPricePaise` is only set when the price is a range. */
export interface PriceFields {
  basePricePaise: number
  maxPricePaise?: number | null
}

export function hasPriceRange(p: PriceFields): boolean {
  return typeof p.maxPricePaise === 'number' && p.maxPricePaise > p.basePricePaise
}

export function formatRupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatPrice(p: PriceFields): string {
  return hasPriceRange(p)
    ? `${formatRupees(p.basePricePaise)} – ${formatRupees(p.maxPricePaise as number)}`
    : formatRupees(p.basePricePaise)
}

/** Turns what someone typed into paise. Empty means "not set"; anything invalid is NaN. */
export function parseRupees(input: string): number | null {
  const text = input.replace(/[₹,\s]/g, '')
  if (!text) return null
  return /^\d+(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : Number.NaN
}

export function validatePriceRange(from: number | null, to: number | null): string | null {
  if (from === null || !Number.isSafeInteger(from) || from <= 0) return 'Enter a price above ₹0.'
  if (to === null) return null
  if (!Number.isSafeInteger(to)) return 'Enter a valid highest price, or leave it empty.'
  if (to <= from) return 'The highest price must be more than the starting price.'
  return null
}
