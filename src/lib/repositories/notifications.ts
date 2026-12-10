import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { createRepository } from '@/lib/repositories/createRepository'
import type { NotificationDoc } from '@/types/firestore'

/**
 * Notifications are always server-created (Cloud Functions) — rules deny
 * client `create` outright. The owner may only flip their own `readAt`.
 */
export const notificationsRepository = createRepository<NotificationDoc>('notifications')

export function listenToMyNotifications(
  userId: string,
  pageSize: number,
  callback: (notifications: (NotificationDoc & { id: string })[]) => void,
) {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(pageSize),
  )
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ ...(d.data() as NotificationDoc), id: d.id })))
  })
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await updateDoc(doc(db, 'notifications', notificationId), { readAt: serverTimestamp() })
}
