import { columnOf, entryVisible, hasContent, twoColumns, type Column, type CV } from './model'

export type Item = { section: string; entry?: string }
export type Destination = { column: Column; before: string | null }
export type Slot = Destination & { index: number; current: boolean; label: string }
export type Place = (item: Item, slot: Destination) => void
export const itemKey = ({ section, entry }: Item) => JSON.stringify([section, entry])
export const columnLabel = (column: Column) => (column === 'main' ? 'Ana sütun' : 'Yan sütun')

function members(cv: CV, item: Item, column: Column) {
  if (item.entry) {
    const section = cv.sections.find((s) => s.id === item.section)
    if (!section || column !== columnOf(cv, item.section)) return []
    return section.entries.filter(entryVisible).map((e) => ({
      id: e.id,
      label: e.title.trim() || e.org.trim() || e.text.trim().split('\n')[0] || e.date,
    }))
  }
  return cv.sections
    .filter((s) => hasContent(s) && columnOf(cv, s.id) === column)
    .map((s) => ({ id: s.id, label: s.title.trim() || 'Başlıksız bölüm' }))
}

export function choices(cv: CV, item: Item) {
  const id = item.entry ?? item.section
  const home = columnOf(cv, item.section)
  const initial = members(cv, item, home)
  const position = initial.findIndex((m) => m.id === id)
  if (position < 0) return
  const columns: Column[] = !item.entry && twoColumns(cv.template) ? ['main', 'side'] : [home]
  const lanes = columns.map((column) => {
    const remaining = (column === home ? initial : members(cv, item, column)).filter((m) => m.id !== id)
    const slots: Slot[] = Array.from({ length: remaining.length + 1 }, (_, index) => ({
      column,
      before: remaining[index]?.id ?? null,
      index,
      current: column === home && position === index,
      label: remaining[index]
        ? remaining[index].label + ' öncesi'
        : remaining.length
          ? 'En sona'
          : 'İlk bölüm',
    }))
    return { column, remaining, slots }
  })
  return { home, position, lanes, name: initial[position].label }
}

export function adjacent(cv: CV, item: Item, direction: number) {
  const move = choices(cv, item)
  return move?.lanes.find((l) => l.column === move.home)?.slots[move.position + direction]
}

// Replace only the slots belonging to participating IDs. Empty fields, hidden
// records and sections in the other column retain their array positions.
function arrange<T extends { id: string }>(all: T[], ids: string[]) {
  const byId = new Map(all.map((row) => [row.id, row]))
  const visible = new Set(ids)
  if (byId.size !== all.length || visible.size !== ids.length || ids.some((id) => !byId.has(id))) return
  let i = 0
  return all.map((row) => (visible.has(row.id) ? byId.get(ids[i++])! : row))
}

export function reorder(cv: CV, item: Item, destination: Destination): Partial<CV> | undefined {
  const move = choices(cv, item)
  const lane = move?.lanes.find((l) => l.column === destination.column)
  const slot = lane?.slots.find((s) => s.before === destination.before)
  if (!move || !slot || !lane || slot.current) return
  const ids = lane.remaining.map((m) => m.id)
  ids.splice(slot.index, 0, item.entry ?? item.section)
  if (item.entry) {
    const section = cv.sections.find((s) => s.id === item.section)!
    const entries = arrange(section.entries, ids)
    if (!entries) return
    return { sections: cv.sections.map((s) => (s === section ? { ...s, entries } : s)) }
  }
  const sections = arrange(cv.sections, ids)
  if (!sections) return
  if (move.home === slot.column) return { sections }
  const overrides = { ...cv.sectionColumns?.[cv.template], [item.section]: slot.column }
  return { sections, sectionColumns: { ...cv.sectionColumns, [cv.template]: overrides } }
}
