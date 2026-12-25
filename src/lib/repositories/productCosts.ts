import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { runFirestoreOp } from '@/lib/firebase-firestore'

/**
 * What an item costs the shop to make. Kept out of `products` on purpose:
 * visitors can read every field of a published product. Only sellers can
 * read this collection (see firestore.rules).
 */
export function getProductCost(productId: string): Promise<number | null> {
  return runFirestoreOp(async () => {
    const value = (await getDoc(doc(db, 'productCosts', productId))).data()?.costPaise
    return typeof value === 'number' ? value : null
  })
}

export function saveProductCost(productId: string, costPaise: number | null): Promise<void> {
  return runFirestoreOp(() => setDoc(doc(db, 'productCosts', productId), { costPaise, updatedAt: serverTimestamp() }))
}
