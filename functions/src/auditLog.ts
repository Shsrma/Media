import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from './admin'
import type { Role } from './roles'

export interface AuditLogEntry {
  actorId: string
  actorRole: Role | 'system'
  action: string
  targetType: string
  targetId: string
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
}

/**
 * The only place auditLogs is ever written from — Firestore rules deny all
 * client writes to this collection, so every entry is guaranteed to have
 * passed through server-side logic that produced it.
 */
export async function writeAuditLog(entry: AuditLogEntry): Promise<void> {
  await adminDb.collection('auditLogs').add({
    ...entry,
    before: entry.before ?? null,
    after: entry.after ?? null,
    createdAt: FieldValue.serverTimestamp(),
  })
}
