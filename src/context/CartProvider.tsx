import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CartContext, type AddCartItemInput, type CartItem } from '@/context/cart-context'

const STORAGE_KEY = 'shree_creation_cart_v1'

function makeCartKey(input: AddCartItemInput): string {
  const variants = input.selectedVariants
    ? Object.entries(input.selectedVariants)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('&')
    : ''
  return [
    input.productId,
    input.selectedThickness ?? '',
    variants,
    (input.customizationNote ?? '').trim(),
  ].join('|')
}

function readInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is CartItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.key === 'string' &&
        typeof item.productId === 'string' &&
        typeof item.title === 'string' &&
        typeof item.unitPricePaise === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0,
    )
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(readInitialCart)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Ignore storage quota errors in restricted browser modes.
    }
  }, [items])

  const addItem = useCallback((input: AddCartItemInput) => {
    const key = makeCartKey(input)
    const addQty = Math.max(1, Math.min(100, Math.floor(input.quantity)))
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key)
      if (existing) {
        const maxQty = input.stockQty !== null ? Math.min(100, input.stockQty) : 100
        const nextQty = Math.min(maxQty, existing.quantity + addQty)
        return prev.map((i) => (i.key === key ? { ...i, quantity: nextQty } : i))
      }
      return [
        ...prev,
        {
          key,
          productId: input.productId,
          slug: input.slug,
          title: input.title,
          imagePath: input.imagePath,
          unitPricePaise: input.unitPricePaise,
          quantity: input.stockQty !== null ? Math.min(addQty, input.stockQty) : addQty,
          stockQty: input.stockQty,
          availabilityStatus: input.availabilityStatus,
          selectedThickness: input.selectedThickness ?? null,
          selectedVariants: input.selectedVariants ?? null,
          customizationNote: input.customizationNote?.trim() || null,
        },
      ]
    })
  }, [])

  const updateQuantity = useCallback((key: string, quantity: number) => {
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.key !== key))
      return
    }
    const clamped = Math.min(100, Math.floor(quantity))
    setItems((prev) =>
      prev.map((i) => {
        if (i.key !== key) return i
        const maxQty = i.stockQty !== null ? Math.min(100, i.stockQty) : 100
        return { ...i, quantity: Math.max(1, Math.min(maxQty, clamped)) }
      }),
    )
  }, [])

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key))
  }, [])

  const clearCart = useCallback(() => {
    setItems([])
  }, [])

  const totalItems = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items])
  const subtotalPaise = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0),
    [items],
  )

  return (
    <CartContext.Provider
      value={{ items, totalItems, subtotalPaise, addItem, updateQuantity, removeItem, clearCart }}
    >
      {children}
    </CartContext.Provider>
  )
}
