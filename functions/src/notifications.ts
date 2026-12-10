import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from './admin'

export interface CreateNotificationInput {
  userId: string
  channel: 'in_app' | 'push' | 'email'
  type: string
  title: string
  body: string
  data?: Record<string, unknown>
}

/**
 * Notifications are always server-generated — Firestore rules deny clients
 * from creating them directly (clients may only flip their own `readAt`).
 * Not a callable itself; other Functions in this phase call this directly
 * after the business action that should notify someone.
 */
export async function createNotification(input: CreateNotificationInput): Promise<void> {
  await adminDb.collection('notifications').add({
    userId: input.userId,
    channel: input.channel,
    type: input.type,
    title: input.title,
    body: input.body,
    data: input.data ?? {},
    readAt: null,
    createdAt: FieldValue.serverTimestamp(),
  })
}
