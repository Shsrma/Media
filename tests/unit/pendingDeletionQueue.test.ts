import { describe, expect, it, vi } from 'vitest'
import { createPendingDeletionQueue } from '@/lib/pendingDeletionQueue'

describe('createPendingDeletionQueue — FUNC-05: deferred Storage deletion', () => {
  it('queuing a path does not call the delete function', async () => {
    const queue = createPendingDeletionQueue()
    const deleteFn = vi.fn().mockResolvedValue(undefined)

    queue.queue('catalogue/p1/removed.png')

    expect(deleteFn).not.toHaveBeenCalled()
    expect(queue.peek()).toEqual(['catalogue/p1/removed.png'])
  })

  it('flush deletes every queued path exactly once (successful save path)', async () => {
    const queue = createPendingDeletionQueue()
    const deleteFn = vi.fn().mockResolvedValue(undefined)

    queue.queue('catalogue/p1/a.png')
    queue.queue('catalogue/p1/b.png')
    await queue.flush(deleteFn)

    expect(deleteFn).toHaveBeenCalledTimes(2)
    expect(deleteFn).toHaveBeenCalledWith('catalogue/p1/a.png')
    expect(deleteFn).toHaveBeenCalledWith('catalogue/p1/b.png')
  })

  it('flush clears the queue, so a second flush deletes nothing new', async () => {
    const queue = createPendingDeletionQueue()
    const deleteFn = vi.fn().mockResolvedValue(undefined)

    queue.queue('catalogue/p1/a.png')
    await queue.flush(deleteFn)
    await queue.flush(deleteFn)

    expect(deleteFn).toHaveBeenCalledTimes(1)
    expect(queue.peek()).toEqual([])
  })

  it('never flushing (simulating a failed save / abandoned edit) means nothing is ever deleted', async () => {
    const queue = createPendingDeletionQueue()
    const deleteFn = vi.fn().mockResolvedValue(undefined)

    queue.queue('catalogue/p1/a.png')
    // Simulated failed save: the caller never calls flush().

    expect(deleteFn).not.toHaveBeenCalled()
    expect(queue.peek()).toEqual(['catalogue/p1/a.png'])
  })

  it('a single failing delete does not throw and does not block the others', async () => {
    const queue = createPendingDeletionQueue()
    const deleteFn = vi
      .fn()
      .mockImplementationOnce(() => Promise.reject(new Error('object-not-found')))
      .mockImplementationOnce(() => Promise.resolve())

    queue.queue('catalogue/p1/already-gone.png')
    queue.queue('catalogue/p1/b.png')

    await expect(queue.flush(deleteFn)).resolves.toBeUndefined()
    expect(deleteFn).toHaveBeenCalledTimes(2)
  })
})
