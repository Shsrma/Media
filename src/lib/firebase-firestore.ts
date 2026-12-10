import {
  type CollectionReference,
  type DocumentData,
  type DocumentSnapshot,
  type FirestoreDataConverter,
  type Query,
  type QueryDocumentSnapshot,
  collection,
  doc,
  FirestoreError,
  getDoc,
  limit as fsLimit,
  orderBy,
  query,
  getDocs,
  serverTimestamp,
  startAfter,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import type { AuditLogDoc, BootstrapSettingsDoc } from '@/types/firestore'
import type { UserProfile } from '@/types/auth'

/** A typed, unwrapped error raised by every helper in this module. */
export class FirestoreOpError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'FirestoreOpError'
    this.code = code
  }
}

function toFirestoreOpError(error: unknown): FirestoreOpError {
  if (error instanceof FirestoreError) {
    return new FirestoreOpError(error.code, error.message)
  }
  if (error instanceof Error) {
    return new FirestoreOpError('unknown', error.message)
  }
  return new FirestoreOpError('unknown', 'An unknown Firestore error occurred.')
}

/** Runs a Firestore operation and normalizes any thrown error. */
export async function runFirestoreOp<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op()
  } catch (error) {
    throw toFirestoreOpError(error)
  }
}

/** A pass-through converter for plain-shaped documents (no custom class). */
function identityConverter<T extends DocumentData>(): FirestoreDataConverter<T> {
  return {
    toFirestore: (data) => data,
    fromFirestore: (snapshot: QueryDocumentSnapshot) => snapshot.data() as T,
  }
}

export function typedCollection<T extends DocumentData>(path: string): CollectionReference<T> {
  return collection(db, path).withConverter(identityConverter<T>())
}

export { serverTimestamp }

// ---- Phase 1 collections ----

export const auditLogsCollection = () => typedCollection<AuditLogDoc>('auditLogs')
export const settingsDoc = (id: string) => doc(db, 'settings', id).withConverter(identityConverter<BootstrapSettingsDoc>())

export const usersCollection = () => typedCollection<UserProfile>('users')
export const userDoc = (uid: string) => doc(db, 'users', uid).withConverter(identityConverter<UserProfile>())

export async function getDocSafe<T extends DocumentData>(
  ref: Parameters<typeof getDoc>[0],
): Promise<DocumentSnapshot<T> | null> {
  return runFirestoreOp(async () => {
    const snap = await getDoc(ref)
    return (snap.exists() ? snap : null) as DocumentSnapshot<T> | null
  })
}

export interface PageResult<T> {
  docs: QueryDocumentSnapshot<T>[]
  lastDoc: QueryDocumentSnapshot<T> | null
  hasMore: boolean
}

/**
 * Cursor-based pagination helper usable against any typed collection query.
 * Pass the previous page's `lastDoc` back in as `after` to fetch the next
 * page. Fetches one extra document to cheaply determine `hasMore` without a
 * separate count query.
 */
export async function queryPage<T extends DocumentData>(
  baseQuery: Query<T>,
  options: {
    orderByField: string
    direction?: 'asc' | 'desc'
    pageSize: number
    after?: QueryDocumentSnapshot<T> | null
  },
): Promise<PageResult<T>> {
  return runFirestoreOp(async () => {
    const { orderByField, direction = 'desc', pageSize, after } = options
    const constraints = [orderBy(orderByField, direction), fsLimit(pageSize + 1)]
    const q = after
      ? query(baseQuery, ...constraints, startAfter(after))
      : query(baseQuery, ...constraints)

    const snap = await getDocs(q)
    const docs = snap.docs.slice(0, pageSize)
    return {
      docs,
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore: snap.docs.length > pageSize,
    }
  })
}
