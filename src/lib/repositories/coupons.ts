import { where } from 'firebase/firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { CouponDoc } from '@/types/firestore'

export const couponsRepository = createRepository<CouponDoc>('coupons')

export function listActiveCouponsPage(pageSize: number, after?: Parameters<typeof couponsRepository.list>[0]['after']) {
  return couponsRepository.list({
    constraints: [where('isActive', '==', true)],
    orderByField: 'validUntil',
    direction: 'asc',
    pageSize,
    after,
  })
}
