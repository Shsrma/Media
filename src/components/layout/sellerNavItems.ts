import { LayoutDashboard, Package, FolderTree, Layers, Send, Store } from 'lucide-react'

export const sellerNavItems = [
  { to: '/seller', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/seller/products', label: 'Products', icon: Package, end: false },
  { to: '/seller/categories', label: 'Categories', icon: FolderTree, end: false },
  { to: '/seller/materials', label: 'Materials', icon: Layers, end: false },
  { to: '/seller/send-draft', label: 'Send draft', icon: Send, end: false },
  { to: '/seller/shop', label: 'Shop details', icon: Store, end: false },
] as const
