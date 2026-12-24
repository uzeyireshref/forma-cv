import { uid } from './model'
import type { Line } from './pdf'

export type PageKeys = Record<number, string[]>
export function sameLine(a: Line, b: Line) {
  return !!a.ids.length && a.ids.length === b.ids.length && a.ids.every((id, i) => id === b.ids[i])
}

// PDFium object indices are local to one parsed revision. Transfer a key only
// when both the expected row and its destination agree on a single match.
export function followLines(original: Line[], keys: string[], next: Line[], edits: Line[] = []) {
  const expected = original.map((row, i) => ({
    key: keys[i],
    row: edits.find((e) => sameLine(e, row)) || row,
  }))
  for (const row of edits) if (!row.ids.length) expected.push({ key: uid(), row })
  const normalize = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ')
  const candidates = new Map<string, typeof expected>()
  for (const item of expected) {
    const value = normalize(item.row.text)
    if (!value || /[\r\n]/.test(item.row.text)) continue
    const group = candidates.get(value) || []
    group.push(item)
    candidates.set(value, group)
  }
  const values = next.map((l) => normalize(l.text))
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1)
  const matches = next.map((dest, i) => {
    const group = candidates.get(values[i]) || []
    if (group.length === 1 && counts.get(values[i]) === 1) return group[0].key
    const near = group.filter(({ row }) => Math.abs(row.x - dest.x) < 2 && Math.abs(row.y - dest.y) < 2)
    if (near.length === 1) return near[0].key
  })
  const seen = new Set<string>(),
    ambiguous = new Set<string>()
  for (const id of matches)
    if (id) {
      if (seen.has(id)) ambiguous.add(id)
      seen.add(id)
    }
  return matches.map((id) => (id && !ambiguous.has(id) ? id : uid()))
}
