import { doc, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { typedCollection } from '@/lib/firebase-firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { CategoryDoc } from '@/types/firestore'

export const categoriesRepository = createRepository<CategoryDoc>('categories')

export function listActiveCategoriesPage(pageSize: number, after?: Parameters<typeof categoriesRepository.list>[0]['after']) {
  return categoriesRepository.list({
    constraints: [where('isActive', '==', true)],
    orderByField: 'sortOrder',
    direction: 'asc',
    pageSize,
    after,
  })
}

export async function listActiveCategoriesForStorefront(maxItems = 100) {
  const result = await listActiveCategoriesPage(maxItems)
  return result.docs.map((d) => ({ ...d.data(), id: d.id }))
}

/** Seller/admin management view — includes archived categories, ordered for display. */
export async function listAllCategoriesForSeller(maxItems = 200) {
  const result = await categoriesRepository.list({
    orderByField: 'sortOrder',
    direction: 'asc',
    pageSize: maxItems,
  })
  return result.docs.map((d) => ({ ...d.data(), id: d.id }))
}

export async function createCategory(category: Omit<CategoryDoc, 'createdAt' | 'updatedAt'>): Promise<string> {
  const ref = doc(typedCollection<CategoryDoc>('categories'))
  await setDoc(ref, { ...category, createdAt: serverTimestamp(), updatedAt: serverTimestamp() } as never)
  return ref.id
}

export async function createCategoryWithId(
  id: string,
  category: Omit<CategoryDoc, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  await setDoc(doc(typedCollection<CategoryDoc>('categories'), id), {
    ...category,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  } as never)
}

export async function updateCategory(id: string, patch: Partial<Omit<CategoryDoc, 'createdAt' | 'updatedAt'>>): Promise<void> {
  return categoriesRepository.update(id, patch as Partial<CategoryDoc>)
}

export async function archiveCategory(id: string): Promise<void> {
  return categoriesRepository.update(id, { isActive: false } as Partial<CategoryDoc>)
}

export async function restoreCategory(id: string): Promise<void> {
  return categoriesRepository.update(id, { isActive: true } as Partial<CategoryDoc>)
}
