import { doc, getCountFromServer, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { runFirestoreOp, typedCollection } from '@/lib/firebase-firestore'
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

/**
 * Same as createProduct but at a caller-chosen id — used by ProductForm,
 * which needs a stable productId to build catalogue image Storage paths
 * (storagePaths.catalogueImage) before the Firestore document exists, so
 * images can be uploaded while the seller is still filling out the form.
 */
export async function createProductWithId(
  id: string,
  product: Omit<ProductDoc, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  await setDoc(doc(typedCollection<ProductDoc>('products'), id), {
    ...product,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  } as never)
}

export async function updateProduct(id: string, patch: Partial<Omit<ProductDoc, 'createdAt' | 'updatedAt'>>): Promise<void> {
  return productsRepository.update(id, patch as Partial<ProductDoc>)
}

export async function archiveProduct(id: string): Promise<void> {
  return productsRepository.update(id, { isActive: false } as Partial<ProductDoc>)
}

export async function restoreProduct(id: string): Promise<void> {
  return productsRepository.update(id, { isActive: true } as Partial<ProductDoc>)
}

/**
 * Seller/admin product management surface — sellers are allowed to read
 * every product (active or archived) per firestore.rules, so this fetches
 * a single large page rather than cursor-paging, and search/filter/pagination
 * for the management table happen client-side over that page. Appropriate
 * for a small-business catalogue (tens to low hundreds of products); should
 * the catalogue grow much larger, this should move to server-side query
 * pagination per filter combination instead.
 */
export async function listAllProductsForSeller(maxItems = 500) {
  const result = await productsRepository.list({
    orderByField: 'createdAt',
    direction: 'desc',
    pageSize: maxItems,
  })
  return result.docs.map((d) => ({ ...d.data(), id: d.id }))
}

export async function listActiveProductsForStorefront(maxItems = 200) {
  const result = await listActiveProductsPage(maxItems)
  return result.docs.map((d) => ({ ...d.data(), id: d.id }))
}

export async function getActiveProductBySlug(slug: string): Promise<(ProductDoc & { id: string }) | null> {
  return runFirestoreOp(async () => {
    const q = query(
      typedCollection<ProductDoc>('products'),
      where('slug', '==', slug),
      where('isActive', '==', true),
      limit(1),
    )
    const snap = await getDocs(q)
    if (!snap.empty) {
      const first = snap.docs[0]
      return { ...first.data(), id: first.id }
    }
    const byId = await productsRepository.get(slug)
    return byId && byId.isActive ? byId : null
  })
}

export async function countActiveProducts(): Promise<number> {
  return runFirestoreOp(async () => {
    const snap = await getCountFromServer(query(typedCollection<ProductDoc>('products'), where('isActive', '==', true)))
    return snap.data().count
  })
}

export async function countAllProducts(): Promise<number> {
  return runFirestoreOp(async () => {
    const snap = await getCountFromServer(typedCollection<ProductDoc>('products'))
    return snap.data().count
  })
}

export async function countProductsInCategory(categoryId: string): Promise<number> {
  return runFirestoreOp(async () => {
    const snap = await getCountFromServer(
      query(typedCollection<ProductDoc>('products'), where('categoryId', '==', categoryId)),
    )
    return snap.data().count
  })
}
