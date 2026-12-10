import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '@/lib/firebase'

/**
 * Store-wide config (delivery areas, tax rate, etc.) — public read except
 * for the internal `bootstrap` doc, which rules deny to every client.
 * Writable only by super_admin, not exposed here since no settings-editing
 * UI exists yet.
 */
export function listenToSettingsDoc<T>(settingId: string, callback: (data: T | null) => void) {
  return onSnapshot(doc(db, 'settings', settingId), (snap) => {
    callback(snap.exists() ? (snap.data() as T) : null)
  })
}
