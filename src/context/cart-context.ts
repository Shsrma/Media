import { createContext } from 'react'
import type { ProductDoc } from '@/types/firestore'

export interface CartItem {
  key: string
  productId: string
  slug: string
  title: string
  imagePath: string | null
  unitPricePaise: number
  quantity: number
  stockQty: number | null
  availabilityStatus: ProductDoc['availabilityStatus']
  selectedThickness: string | null
  selectedVariants: Record<string, string> | null
  customizationNote: string | null
}

export interface AddCartItemInput {
  productId: string
  slug: string
  title: string
  imagePath: string | null
  unitPricePaise: number
  quantity: number
  stockQty: number | null
  availabilityStatus: ProductDoc['availabilityStatus']
  selectedThickness?: string | null
  selectedVariants?: Record<string, string> | null
  customizationNote?: string | null
}

export interface CartContextValue {
  items: CartItem[]
  totalItems: number
  subtotalPaise: number
  addItem: (input: AddCartItemInput) => void
  updateQuantity: (key: string, quantity: number) => void
  removeItem: (key: string) => void
  clearCart: () => void
}

export const CartContext = createContext<CartContextValue | null>(null)
