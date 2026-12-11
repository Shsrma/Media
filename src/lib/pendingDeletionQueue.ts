/**
 * Tracks Storage paths a seller removed from a form (e.g. a product image)
 * during editing, WITHOUT deleting them yet — see FUNC-05 in
 * docs/GEMINI_REVIEW_PHASE_4.md. The caller (ProductForm) only calls
 * `flush()` after the surrounding save operation has actually succeeded,
 * so an abandoned edit or a failed save never deletes a Storage object
 * the live, saved document still points at.
 */
export interface PendingDeletionQueue {
  queue(path: string): void
  peek(): readonly string[]
  /** Deletes every queued path (via `deleteFn`) and clears the queue. Individual failures don't block the others or throw — a failed delete leaves a harmless orphan, not a user-facing error. */
  flush(deleteFn: (path: string) => Promise<void>): Promise<void>
}

export function createPendingDeletionQueue(): PendingDeletionQueue {
  let pending: string[] = []

  return {
    queue(path: string) {
      pending.push(path)
    },
    peek() {
      return pending
    },
    async flush(deleteFn: (path: string) => Promise<void>) {
      const toDelete = pending
      pending = []
      await Promise.allSettled(toDelete.map((path) => deleteFn(path)))
    },
  }
}
