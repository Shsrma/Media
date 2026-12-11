import { LayoutDashboard, Package, FolderTree, Layers, Inbox } from 'lucide-react'

export const sellerNavItems = [
  { to: '/seller', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/seller/products', label: 'Products', icon: Package, end: false },
  { to: '/seller/categories', label: 'Categories', icon: FolderTree, end: false },
  { to: '/seller/materials', label: 'Materials', icon: Layers, end: false },
  { to: '/seller/custom-requests', label: 'Custom requests', icon: Inbox, end: false },
] as const
