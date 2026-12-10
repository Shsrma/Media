import {
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { getDocSafe, queryPage, runFirestoreOp, serverTimestamp, typedCollection, type PageResult } from '@/lib/firebase-firestore'

export interface Repository<T extends DocumentData> {
  collectionPath: string
  get(id: string): Promise<(T & { id: string }) | null>
  list(options: {
    constraints?: QueryConstraint[]
    orderByField: string
    direction?: 'asc' | 'desc'
    pageSize: number
    after?: QueryDocumentSnapshot<T> | null
  }): Promise<PageResult<T>>
  listen(id: string, callback: (doc: (T & { id: string }) | null) => void): () => void
  /** Client-permitted field update only — rules are still the real boundary. */
  update(id: string, patch: Partial<T>): Promise<void>
}

/**
 * Builds a typed, reusable read/listen/limited-update surface over one
 * Firestore collection. This is a convenience layer for the client only —
 * it does not and cannot grant any permission beyond what firestore.rules
 * already allows; every call here still goes through the normal SDK and is
 * rules-checked exactly the same as a hand-written query would be.
 */
export function createRepository<T extends DocumentData>(collectionPath: string): Repository<T> {
  const collectionRef = () => typedCollection<T>(collectionPath)

  return {
    collectionPath,

    async get(id) {
      const snap = await getDocSafe<T>(doc(db, collectionPath, id))
      return snap ? { ...(snap.data() as T), id: snap.id } : null
    },

    async list({ constraints = [], orderByField, direction, pageSize, after }) {
      const base = query(collectionRef(), ...constraints)
      return queryPage(base, { orderByField, direction, pageSize, after })
    },

    listen(id, callback) {
      return onSnapshot(doc(db, collectionPath, id), (snap) => {
        callback(snap.exists() ? { ...(snap.data() as T), id: snap.id } : null)
      })
    },

    async update(id, patch) {
      return runFirestoreOp(() =>
        updateDoc(doc(collectionRef(), id), { ...patch, updatedAt: serverTimestamp() } as never),
      )
    },
  }
}

export { where, setDoc, serverTimestamp }
