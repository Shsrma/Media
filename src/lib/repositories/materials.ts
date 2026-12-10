import { createRepository } from '@/lib/repositories/createRepository'
import type { MaterialDoc } from '@/types/firestore'

/** Seller/admin-only collection — rules deny all customer reads. */
export const materialsRepository = createRepository<MaterialDoc>('materials')
