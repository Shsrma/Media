import { where } from 'firebase/firestore'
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
