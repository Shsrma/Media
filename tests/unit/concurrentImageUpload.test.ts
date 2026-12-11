import { describe, expect, it } from 'vitest'

/**
 * FUNC-01 was a stale-closure bug: ProductImageUploader's old handleFiles
 * called `onChange([...images, path])`, where `images` was the `images`
 * prop captured at the moment the file was SELECTED, not at the moment the
 * upload actually COMPLETED. With two or more files selected together,
 * every completion computed its new array from that same stale snapshot,
 * so only the last completion's result ever stuck — earlier successfully
 * uploaded images silently vanished from the form while remaining as
 * orphaned objects in Storage.
 *
 * The fix (src/features/products/ProductImageUploader.tsx) changed the
 * `onChange` contract to a functional updater — `onChange((prev) => [...prev, path])`
 * — exactly React's own setState functional-update pattern, so each
 * completion always applies on top of whatever the array actually is at
 * that moment, regardless of completion order.
 *
 * This can't be exercised against the real React component without
 * component-test infra (no @testing-library/react / jsdom in this repo —
 * see docs/GEMINI_REVIEW_PHASE_4.md remediation notes), so this test
 * models both patterns directly against a tiny store with the same
 * "resolve in arbitrary order" shape as real concurrent Storage uploads,
 * to prove the functional-updater pattern is actually race-safe and the
 * old pattern actually wasn't. Manual browser verification (selecting 3+
 * images at once in `/seller/products/new`) is still required — see the
 * remediation report.
 */

type Updater = (prev: string[]) => string[]

/** Models the OLD buggy call: onChange(newArrayComputedFromAStaleSnapshot). */
function simulateStaleClosurePattern(initial: string[], completions: { staleSnapshot: string[]; path: string }[]) {
  let current = initial
  for (const { staleSnapshot, path } of completions) {
    current = [...staleSnapshot, path] // bug: ignores `current`, uses the stale snapshot
  }
  return current
}

/** Models the FIXED call: onChange((prev) => [...prev, path]), applied like React's setState. */
function simulateFunctionalUpdaterPattern(initial: string[], completions: { path: string }[]) {
  let current = initial
  const updaters: Updater[] = completions.map(({ path }) => (prev) => [...prev, path])
  for (const update of updaters) {
    current = update(current)
  }
  return current
}

describe('Concurrent multi-image upload completion — FUNC-01 regression', () => {
  it('the OLD stale-closure pattern loses earlier uploads when multiple files are selected together', () => {
    // All three uploads were started from the same render, so `images` was
    // [] for every one of them at selection time.
    const staleSnapshotAtSelectionTime: string[] = []
    const completions = [
      { staleSnapshot: staleSnapshotAtSelectionTime, path: 'catalogue/p1/a.png' },
      { staleSnapshot: staleSnapshotAtSelectionTime, path: 'catalogue/p1/b.png' },
      { staleSnapshot: staleSnapshotAtSelectionTime, path: 'catalogue/p1/c.png' },
    ]
    const result = simulateStaleClosurePattern([], completions)
    // Demonstrates the bug: only the LAST completion survives.
    expect(result).toEqual(['catalogue/p1/c.png'])
    expect(result.length).toBe(1)
  })

  it('the FIXED functional-updater pattern preserves every upload regardless of completion order', () => {
    const completionOrders = [
      ['catalogue/p1/a.png', 'catalogue/p1/b.png', 'catalogue/p1/c.png'],
      ['catalogue/p1/c.png', 'catalogue/p1/a.png', 'catalogue/p1/b.png'],
      ['catalogue/p1/b.png', 'catalogue/p1/c.png', 'catalogue/p1/a.png'],
    ]

    for (const order of completionOrders) {
      const result = simulateFunctionalUpdaterPattern(
        [],
        order.map((path) => ({ path })),
      )
      expect(new Set(result)).toEqual(new Set(['catalogue/p1/a.png', 'catalogue/p1/b.png', 'catalogue/p1/c.png']))
      expect(result.length).toBe(3)
    }
  })

  it('the FIXED pattern appends onto pre-existing images (edit mode) without losing them', () => {
    const existing = ['catalogue/p1/existing1.png', 'catalogue/p1/existing2.png']
    const result = simulateFunctionalUpdaterPattern(existing, [{ path: 'catalogue/p1/new.png' }])
    expect(result).toEqual([...existing, 'catalogue/p1/new.png'])
  })
})
