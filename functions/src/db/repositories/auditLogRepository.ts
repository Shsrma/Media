import type { Db } from 'mongodb'

export const AUDIT_LOGS_COLLECTION = 'auditLogs'

/**
 * Append-only, written only from trusted backend code — mirrors the
 * existing Firestore `auditLogs` design (docs/DATABASE_SCHEMA.md) for the
 * new Mongo-authoritative role/staff/bootstrap actions. No update/delete
 * helper exists in this module deliberately.
 */
export interface MongoAuditLogDoc {
  actorFirebaseUid: string
  actorRole: string
  action: string
  targetType: string
  targetId: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  createdAt: Date
}

export async function ensureAuditLogIndexes(db: Db): Promise<void> {
  const logs = db.collection<MongoAuditLogDoc>(AUDIT_LOGS_COLLECTION)
  await logs.createIndex({ actorFirebaseUid: 1, createdAt: -1 }, { name: 'actor_time' })
  await logs.createIndex({ targetType: 1, targetId: 1, createdAt: -1 }, { name: 'target_time' })
}

export async function writeAuditLog(
  db: Db,
  entry: Omit<MongoAuditLogDoc, 'createdAt'>,
): Promise<void> {
  await db.collection<MongoAuditLogDoc>(AUDIT_LOGS_COLLECTION).insertOne({ ...entry, createdAt: new Date() } as never)
}
