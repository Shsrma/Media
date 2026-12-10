import { doc, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { typedCollection } from '@/lib/firebase-firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { ProductDoc } from '@/types/firestore'

export const productsRepository = createRepository<ProductDoc>('products')

/** Public catalogue browse — rules only allow reading isActive == true products anyway. */
export function listActiveProductsPage(pageSize: number, after?: Parameters<typeof productsRepository.list>[0]['after']) {
  return productsRepository.list({
    constraints: [where('isActive', '==', true)],
    orderByField: 'ratingAvg',
    direction: 'desc',
    pageSize,
    after,
  })
}

export function listProductsByCategoryPage(
  categoryId: string,
  pageSize: number,
  after?: Parameters<typeof productsRepository.list>[0]['after'],
) {
  return productsRepository.list({
    constraints: [where('categoryId', '==', categoryId), where('isActive', '==', true)],
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize,
    after,
  })
}

/** Seller/admin catalogue management — Firestore rules enforce the role check. */
export async function createProduct(product: Omit<ProductDoc, 'createdAt' | 'updatedAt'>): Promise<string> {
  const ref = doc(typedCollection<ProductDoc>('products'))
  await setDoc(ref, { ...product, createdAt: serverTimestamp(), updatedAt: serverTimestamp() } as never)
  return ref.id
}
