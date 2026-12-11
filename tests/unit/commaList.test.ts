import { describe, expect, it } from 'vitest'
import { parseCommaList } from '@/lib/validation/commaList'

describe('parseCommaList — FUNC-02: comma-separated seller inputs', () => {
  it('parses a normal comma-separated list', () => {
    expect(parseCommaList('3mm, 5mm, 8mm')).toEqual(['3mm', '5mm', '8mm'])
  })

  it('trims whitespace around each entry', () => {
    expect(parseCommaList('  3mm ,5mm,   8mm  ')).toEqual(['3mm', '5mm', '8mm'])
  })

  it('drops a trailing comma (does not produce an empty entry)', () => {
    expect(parseCommaList('3mm, 5mm, 8mm,')).toEqual(['3mm', '5mm', '8mm'])
  })

  it('drops a leading comma', () => {
    expect(parseCommaList(',3mm, 5mm')).toEqual(['3mm', '5mm'])
  })

  it('collapses consecutive commas (empty entries in the middle)', () => {
    expect(parseCommaList('3mm,,5mm')).toEqual(['3mm', '5mm'])
  })

  it('returns an empty array for blank input', () => {
    expect(parseCommaList('')).toEqual([])
    expect(parseCommaList('   ')).toEqual([])
    expect(parseCommaList(',,,')).toEqual([])
  })

  it('de-duplicates while preserving first-seen order', () => {
    expect(parseCommaList('6in, 8in, 6in, 10in, 8in')).toEqual(['6in', '8in', '10in'])
  })

  it('treats a single value with no comma as a one-item list', () => {
    expect(parseCommaList('3mm')).toEqual(['3mm'])
  })
})
