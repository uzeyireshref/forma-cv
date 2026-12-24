import type { Line } from './pdf'

// Document points relative to the visible page's top left. y increases downwards.
export type Box = { left: number; top: number; right: number; bottom: number }
export type Delta = { dx: number; dy: number }
export type Guide = Delta & { vertical?: number; horizontal?: number }
export type Region = Box & {
  id: number
  kind: 'text' | 'image' | 'path' | 'group'
  locked?: boolean
  clips?: number
  mark?: string
  background?: boolean
}
export type Annotation = Box & {
  index: number
  type: number
  points: number[][]
  target: string
  simple: boolean
}
export type MoveMap = {
  width: number
  height: number
  regions: Region[]
  annotations: Annotation[]
  issue?: string
}
export type Plan = {
  box: Box
  others: Region[]
  annotations: Annotation[]
  link?: Annotation
  issue?: string
  width: number
  height: number
}

export const round = (x: number) => Math.round(x * 10) / 10
export const shift = (b: Box, { dx, dy }: Delta): Box => ({
  left: b.left + dx,
  right: b.right + dx,
  top: b.top + dy,
  bottom: b.bottom + dy,
})
export const overlaps = (a: Box, b: Box) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
export const inside = (a: Box, b: Box, margin = 0) =>
  a.left >= b.left - margin &&
  a.top >= b.top - margin &&
  a.right <= b.right + margin &&
  a.bottom <= b.bottom + margin
export const union = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  top: Math.min(a.top, b.top),
  right: Math.max(a.right, b.right),
  bottom: Math.max(a.bottom, b.bottom),
})
const page = (map: MoveMap | Plan): Box => ({ left: 0, top: 0, right: map.width, bottom: map.height })

export function prepareMove(map: MoveMap, line: Line): Plan {
  const ids = new Set(line.ids)
  const items = map.regions.filter((r) => ids.has(r.id))
  const box = items.length
    ? items.reduce<Box>(union, items[0])
    : { left: line.x, top: line.y - line.size, right: line.x + line.width, bottom: line.y }
  const others = map.regions.filter((r) => !ids.has(r.id))
  const related = map.annotations.filter((r) => overlaps(r, box))
  const link = related.length === 1 ? related[0] : undefined
  let issue =
    map.issue ||
    (items.some((o) => o.mark)
      ? 'Bu satır bir grubun parçası. Nesneler bölümünde grubu taşıyın veya çözün.'
      : undefined)
  if (!issue) {
    if (
      !items.length ||
      items.length !== ids.size ||
      items.some((o) => o.kind !== 'text' || o.locked) ||
      !inside(box, page(map)) ||
      box.right <= box.left ||
      box.bottom <= box.top
    )
      issue = 'Bu metin kırpılmış, görünmez veya bağımsız taşınamıyor. Başka bir satır seçin.'
    else if (
      related.length &&
      (!link?.simple ||
        !inside(box, link, 1) ||
        link.right - link.left > box.right - box.left + line.size * 2 ||
        link.bottom - link.top > line.size * 2)
    )
      issue = 'Bağlantı veya açıklama tek satıra ait değil. Tıklama alanını korumak için taşıma kapalı.'
    else if (
      others.some((o) => overlaps(o, link ? union(box, link) : box) && !(o.kind === 'path' && inside(box, o)))
    )
      issue = 'Seçili metin başka bir nesneyle örtüşüyor. Bağımsız bir satır seçin.'
  }
  return {
    box,
    others,
    annotations: map.annotations.filter((a) => a !== link),
    link,
    width: map.width,
    height: map.height,
    issue,
  }
}
export function moveIssue(plan: Plan, delta: Delta): string | undefined {
  if (plan.issue) return plan.issue
  const dest = shift(plan.box, delta)
  const target = plan.link ? union(dest, shift(plan.link, delta)) : dest
  if (!inside(target, page(plan))) return 'Hedef sayfanın dışında. Metni sayfa içine taşıyın.'
  if (plan.annotations.some((a) => overlaps(a, target)))
    return 'Hedef bir bağlantı veya açıklamayla çakışıyor.'
  for (const ob of plan.others) {
    if (!overlaps(ob, target)) continue
    if (ob.kind === 'path' && inside(plan.box, ob) && inside(dest, ob)) continue
    if (ob.kind === 'text') return 'Hedef başka bir metinle çakışıyor.'
    if (ob.kind === 'image') return 'Hedef bir görselle çakışıyor.'
    return 'Hedef çizim veya gruplanmış içerikle çakışıyor.'
  }
}
export function pointerDelta(
  line: Line,
  lines: Line[],
  dx: number,
  dy: number,
  scale: number,
  snap = true,
): Guide {
  const result: Guide = { dx: round(dx), dy: round(dy) }
  if (!snap) return result
  let bestX = 4 / scale,
    bestY = bestX
  for (const other of lines) {
    if (other === line) continue
    for (const right of [false, true]) {
      const edge = other.x + (right ? other.width : 0)
      const offset = edge - line.x - (right ? line.width : 0)
      const distance = Math.abs(offset - dx)
      if (distance < bestX) {
        result.dx = offset
        result.vertical = edge
        bestX = distance
      }
    }
    const distance = Math.abs(other.y - line.y - dy)
    if (distance < bestY) {
      result.dy = other.y - line.y
      result.horizontal = other.y
      bestY = distance
    }
  }
  return result
}

export function checkPixels(
  before: ImageData,
  after: ImageData,
  w: number,
  h: number,
  allowed: Box[] = [],
  requireMove = true,
) {
  const fail = 'Sayfanın başka bir alanı değişti. Taşıma uygulanmadı.'
  if (before.width !== after.width || before.height !== after.height) throw Error(fail)
  const a = new Uint32Array(before.data.buffer, before.data.byteOffset, before.data.length / 4)
  const b = new Uint32Array(after.data.buffer, after.data.byteOffset, after.data.length / 4)
  // Allow the rasterizer's antialiasing fringe, never the corridor between the two positions.
  const boxes = allowed.map((r) => ({
    left: Math.floor((r.left * before.width) / w) - 2,
    top: Math.floor((r.top * before.height) / h) - 2,
    right: Math.ceil((r.right * before.width) / w) + 2,
    bottom: Math.ceil((r.bottom * before.height) / h) + 2,
  }))
  const changed = boxes.map(() => false)
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue
    const x = i % before.width,
      y = Math.floor(i / before.width)
    let accounted = false
    for (let j = 0; j < boxes.length; j++) {
      const r = boxes[j]
      if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) {
        changed[j] = true
        accounted = true
      }
    }
    if (!accounted) throw Error(fail)
  }
  // The first two areas contain the old and new text. An invisible destination
  // (for example white lettering moved off a dark header) must not count as a move.
  if (requireMove && allowed.length && (!changed[0] || !changed[1]))
    throw Error('Metnin iki konumda da görünür olduğu doğrulanamadı. Başka bir konum deneyin.')
}
