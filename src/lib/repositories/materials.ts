import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { typedCollection } from '@/lib/firebase-firestore'
import { createRepository } from '@/lib/repositories/createRepository'
import type { MaterialDoc } from '@/types/firestore'

/** Seller/admin-only collection — rules deny all customer reads. */
export const materialsRepository = createRepository<MaterialDoc>('materials')

export async function listAllMaterials(maxItems = 200) {
  const result = await materialsRepository.list({
    orderByField: 'name',
    direction: 'asc',
    pageSize: maxItems,
  })
  return result.docs.map((d) => ({ ...d.data(), id: d.id }))
}

export async function createMaterial(material: Omit<MaterialDoc, 'createdAt' | 'updatedAt'>): Promise<string> {
  const ref = doc(typedCollection<MaterialDoc>('materials'))
  await setDoc(ref, { ...material, createdAt: serverTimestamp(), updatedAt: serverTimestamp() } as never)
  return ref.id
}

export async function updateMaterial(id: string, patch: Partial<Omit<MaterialDoc, 'createdAt' | 'updatedAt'>>): Promise<void> {
  return materialsRepository.update(id, patch as Partial<MaterialDoc>)
}

export async function archiveMaterial(id: string): Promise<void> {
  return materialsRepository.update(id, { isActive: false } as Partial<MaterialDoc>)
}

export async function restoreMaterial(id: string): Promise<void> {
  return materialsRepository.update(id, { isActive: true } as Partial<MaterialDoc>)
}
