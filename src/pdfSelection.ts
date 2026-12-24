import type { Line } from './pdf'
import {
  inside,
  overlaps,
  union,
  type Box,
  type MoveMap,
  type Region,
  type Delta,
  type Annotation,
} from './pdfMotion'

export type Placement = Delta & {
  scale: number
  layer: 'same' | 'front' | 'back'
  group: 'same' | 'join' | 'split'
  overlap: boolean
}
export type ObjectEdit = Placement & { ids: number[] }
export const initialPlacement: Placement = {
  dx: 0,
  dy: 0,
  scale: 1,
  layer: 'same',
  group: 'same',
  overlap: false,
}
export type Item = {
  ids: number[]
  box: Box
  label: string
  kind: Region['kind'] | 'set'
  clips: number
  mark?: string
}
export const width = (box: Box) => box.right - box.left
export const height = (box: Box) => box.bottom - box.top
export function bounds(list: Box[]): Box {
  return list.reduce<Box>(union, list[0])
}
export function transformed(box: Box, origin: Box, d: Delta & { scale: number }): Box {
  const x = (v: number) => origin.left + d.dx + (v - origin.left) * d.scale
  const y = (v: number) => origin.top + d.dy + (v - origin.top) * d.scale
  return { left: x(box.left), right: x(box.right), top: y(box.top), bottom: y(box.bottom) }
}
const labels = { image: 'Görsel', path: 'Çizim', group: 'PDF grubu', text: 'Metin' }
export function objectItems(map: MoveMap, lines: Line[]): Item[] {
  if (map.issue) return []
  const items: Item[] = []
  const marks = new Map<string, Region[]>()
  const counts = { text: 0, group: 0, image: 0, path: 0 }
  const valid = (r: Region) => !r.locked && !r.background && width(r) > 0 && height(r) > 0
  for (const r of map.regions) {
    if (r.mark) {
      const list = marks.get(r.mark) ?? []
      list.push(r)
      marks.set(r.mark, list)
    } else if (valid(r) && r.kind !== 'text') {
      items.push({
        box: r,
        ids: [r.id],
        kind: r.kind,
        label: labels[r.kind] + ' ' + ++counts[r.kind],
        clips: r.clips ?? 0,
      })
    }
  }
  let index = 0
  for (const [mark, list] of marks) {
    if (list.every((r) => !r.locked && !r.background)) {
      items.push({
        box: bounds(list),
        ids: list.map((r) => r.id),
        kind: 'set',
        mark,
        label: 'Grup ' + ++index + ' · ' + list.length + ' nesne',
        clips: list.reduce((n, r) => n + (r.clips ?? 0), 0),
      })
    }
  }
  for (const line of lines) {
    const regions = line.ids.map((id) => map.regions[id])
    if (regions.length && regions.every((r) => r && !r.mark && !r.locked)) {
      const box = bounds(regions)
      if (width(box) > 0 && height(box) > 0)
        items.push({ box, ids: line.ids, kind: 'text', label: line.text, clips: 0 })
    }
  }
  return items.sort((a, b) => a.ids[0] - b.ids[0])
}

export type SelectionPlan = {
  box: Box
  members: Region[]
  links: Annotation[]
  dest: Box
  issue: string
  order: number[]
  layerable: boolean
}
export function planObjects(map: MoveMap, edit: ObjectEdit): SelectionPlan {
  const ids = new Set(edit.ids)
  const members = map.regions.filter((r) => ids.has(r.id))
  const box = members.length ? bounds(members) : { left: 0, top: 0, right: 0, bottom: 0 }
  const dest = transformed(box, box, edit)
  const page = { left: 0, top: 0, right: map.width, bottom: map.height }
  const links: Annotation[] = []
  const rest = map.regions.filter((r) => !ids.has(r.id))
  const order = map.regions.map((r) => r.id)
  const layerable = !members.some((r) => r.kind === 'text')
  const result: SelectionPlan = { box, members, links, dest, order, issue: '', layerable }
  const fail = (issue: string) => ({ ...result, issue })
  if (map.issue) return fail(map.issue)
  if (
    !members.length ||
    members.length !== ids.size ||
    ids.size !== edit.ids.length ||
    members.some((r) => r.locked || r.background)
  )
    return fail('Bu seçim bağımsız olarak düzenlenemiyor.')
  if (
    ![edit.dx, edit.dy, edit.scale].every(Number.isFinite) ||
    edit.scale < 0.1 ||
    edit.scale > 5 ||
    width(dest) < 1 ||
    height(dest) < 1
  )
    return fail('Boyut %10 ile %500 arasında ve en az 1 punto olmalı.')
  if (!inside(box, page, 0.1) || !inside(dest, page, 0.01))
    return fail('Seçim sayfa sınırının dışına taşıyor.')
  const marks = new Set(members.map((r) => r.mark).filter(Boolean))
  if (rest.some((r) => r.mark && marks.has(r.mark))) return fail('Önce grubu çözün veya bütün grubu seçin.')
  if (edit.group === 'split' && (!marks.size || members.some((r) => !r.mark)))
    return fail('Yalnızca Forma CV ile oluşturulan gruplar çözülebilir.')
  if (edit.group === 'join' && members.length < 2) return fail('Gruplamak için en az iki nesne seçin.')
  // Changing just the membership tags never moves a link or changes paint order.
  if (edit.group !== 'same' && edit.layer === 'same' && edit.dx === 0 && edit.dy === 0 && edit.scale === 1)
    return result
  if (edit.layer !== 'same') {
    if (!layerable) return fail('Okuma sırasını korumak için bağımsız metinleri katman seçiminden çıkarın.')
    const fixed = rest.filter((r) => r.background)
    const at = edit.layer === 'front' ? rest.length : rest.findLastIndex((r) => r.background) + 1
    if (fixed.some((b) => members.some((r) => r.id < b.id && overlaps(r, b))))
      return fail('Arka plan sırası belirsiz. Katman değiştirilemedi.')
    result.order = [...rest.slice(0, at), ...members, ...rest.slice(at)].map((r) => r.id)
    if (order.every((id, i) => id === result.order[i])) return fail('Seçim zaten bu katmanda.')
  }
  const obstacles = rest.filter((r) => !r.background)
  for (const a of map.annotations) {
    const related = members.filter((r) => overlaps(r, a))
    if (!related.length) continue
    const relatedBox = bounds(related)
    if (!a.simple || !inside(a, relatedBox, 8) || obstacles.some((r) => overlaps(r, a)))
      return fail('Bağlantı yalnızca seçime ait değil veya birden fazla alana yayılıyor.')
    const target = transformed(a, box, edit)
    if (!inside(target, page)) return fail('Bağlantı sayfanın dışında kalıyor.')
    if (obstacles.some((r) => overlaps(r, target)))
      return fail('Taşınan bağlantı başka bir nesneyle çakışıyor.')
    links.push(a)
  }
  const fixedLinks = map.annotations.filter((a) => !links.includes(a))
  if (links.some((a) => fixedLinks.some((other) => overlaps(transformed(a, box, edit), other))))
    return fail('Bağlantının hedef alanı başka bir açıklamayla çakışıyor.')
  for (const r of members) {
    const b = transformed(r, box, edit)
    if (fixedLinks.some((a) => overlaps(a, b)))
      return fail('Hedef başka bir bağlantı veya açıklamayla çakışıyor.')
    for (const other of obstacles) {
      if (!overlaps(b, other)) continue
      if (other.kind === 'text' || r.kind === 'text')
        return fail('Başka bir metinle çakışıyor. Metni de seçin veya konumu değiştirin.')
      if (!edit.overlap)
        return fail('Nesneler örtüşüyor. Konumu değiştirin veya görsel örtüşmesine izin verin.')
    }
  }
  return result
}

export function align(map: MoveMap, box: Box, ids: Set<number>, d: Placement, tolerance: number) {
  const target = transformed(box, box, d)
  const x = [target.left, (target.left + target.right) / 2, target.right]
  const y = [target.top, (target.top + target.bottom) / 2, target.bottom]
  let dx = 0,
    dy = 0,
    v: number | undefined,
    h: number | undefined
  let bestX = tolerance,
    bestY = tolerance
  for (const r of [{ id: -1, left: 0, top: 0, right: map.width, bottom: map.height }, ...map.regions]) {
    if (ids.has(r.id) || ('background' in r && r.background)) continue
    const xs = [r.left, (r.left + r.right) / 2, r.right],
      ys = [r.top, (r.top + r.bottom) / 2, r.bottom]
    for (let i = 0; i < 3; i++) {
      const diffX = xs[i] - x[i],
        diffY = ys[i] - y[i]
      if (Math.abs(diffX) < bestX) {
        dx = diffX
        bestX = Math.abs(dx)
        v = xs[i]
      }
      if (Math.abs(diffY) < bestY) {
        dy = diffY
        bestY = Math.abs(dy)
        h = ys[i]
      }
    }
  }
  return { dx: d.dx + dx, dy: d.dy + dy, v, h }
}
