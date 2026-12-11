/**
 * Parses a comma-separated string typed by a seller (e.g. thickness
 * options, variant values) into a clean string[]: trims whitespace around
 * each entry, drops empty entries (including a trailing comma, which is
 * exactly the input state while someone is still typing "3mm, 5mm,"), and
 * de-duplicates while preserving first-seen order. Pure and framework-free
 * so it can be unit-tested directly — see CommaListInput.tsx, which calls
 * this only on blur (never on every keystroke, which is what previously
 * stripped the trailing comma out from under the user while typing).
 */
export function parseCommaList(raw: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      result.push(trimmed)
    }
  }
  return result
}
