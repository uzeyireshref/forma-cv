import { type Layout } from './model'
const key = 'forma.layouts.v1'
function valid(l: Layout) {
  return (
    !!l &&
    typeof l.id === 'string' &&
    typeof l.name === 'string' &&
    !!l.name.trim() &&
    ['left', 'right', 'none'].includes(l.side) &&
    l.id.startsWith(l.side === 'none' ? 'pdf-' : 'dual-') &&
    [l.fill, l.banner, l.color].every((c) => /^#[a-f0-9]{6}$/i.test(c)) &&
    [l.width, l.margin, l.top, l.portraitSize, l.heading, l.body, l.nameSize, l.font, l.density].every(
      Number.isFinite,
    ) &&
    Array.isArray(l.order) &&
    !!l.assignments
  )
}
let last: string | undefined
let cache: Layout[] = []
export function layouts(): Layout[] {
  const raw = localStorage.getItem(key) || '[]'
  if (raw === last) return cache
  const data = JSON.parse(raw)
  if (!Array.isArray(data) || !data.every(valid)) throw Error('Şablonlar okunamadı.')
  last = raw
  cache = data
  return cache
}
export function removeLayout(id: Layout['id']) {
  localStorage.setItem(key, JSON.stringify(layouts().filter((l) => l.id !== id)))
}
export function saveLayouts(next: Layout[]) {
  if (!next.every(valid)) throw Error('Şablon adını ve tasarım ayarlarını kontrol edin.')
  localStorage.setItem(
    key,
    JSON.stringify([...next, ...layouts().filter((l) => !next.some((n) => l.id === n.id))]),
  )
}
export function availableLayouts() {
  try {
    return layouts()
  } catch {
    return []
  }
}
