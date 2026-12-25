import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { runFirestoreOp } from '@/lib/firebase-firestore'
import { readStoreSettings, type StoreSettings } from '@/lib/storeSettings'

/** Store-wide config. Public read, except for the internal `bootstrap` doc. */
export function listenToSettingsDoc<T>(
  settingId: string,
  callback: (data: T | null) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    doc(db, 'settings', settingId),
    (snap) => callback(snap.exists() ? (snap.data() as T) : null),
    onError,
  )
}

export function listenToStoreSettings(callback: (settings: StoreSettings) => void, onError: (error: Error) => void) {
  return listenToSettingsDoc<Record<string, unknown>>('store', (data) => callback(readStoreSettings(data)), onError)
}

export function saveStoreSettings(settings: StoreSettings): Promise<void> {
  return runFirestoreOp(() => setDoc(doc(db, 'settings', 'store'), { ...settings, updatedAt: serverTimestamp() }))
}
