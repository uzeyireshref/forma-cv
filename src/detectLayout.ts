import { columns, heading, identity, type SourcePage } from './importCV'
import { uid, type Layout, type Column, type PDFStyleId } from './model'
import { brightness, canonical } from './layout'
import type { Preview } from './pdf'

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)))
const white = '#ffffff'
function common<T>(values: T[], fallback: T) {
  const counts = new Map<T, number>()
  let top = 0,
    result = fallback
  for (const value of values) {
    const n = (counts.get(value) || 0) + 1
    counts.set(value, n)
    if (n > top) {
      top = n
      result = value
    }
  }
  return result
}
export type Features = {
  rail?: { side: 'left' | 'right'; width: number; fill: string; fullHeight: boolean }
  banner: string
  rule: boolean
  portrait?: Preview['portrait']
  round: boolean
}
// Read a sparse grid at import time. No rasterized pages or text are saved as part of a design.
export function analyzePaint(view: Preview): Features {
  const { image, portrait, width, height } = view
  function pixel(x: number, y: number) {
    const i =
      4 *
      (clamp(y * image.height, 0, image.height - 1) * image.width +
        clamp(x * image.width, 0, image.width - 1))
    return (
      '#' +
      ((image.data[i] << 16) | (image.data[i + 1] << 8) | image.data[i + 2]).toString(16).padStart(6, '0')
    )
  }
  const count = (x: number) =>
    common(
      Array.from({ length: 37 }, (_, i) => pixel(x, 0.27 + i * 0.019)),
      white,
    )
  const middle = count(0.51)
  let rail: Features['rail']
  for (const side of ['left', 'right'] as const) {
    const at = (i: number) => count(side === 'left' ? i / 100 : 1 - i / 100)
    const fill = at(6)
    if (fill === middle || brightness(fill) > 0.965) continue
    let end = 7
    while (end <= 49 && (at(end) === fill || at(end + 1) === fill)) end++
    if (end >= 19) {
      rail = { side, width: end, fill, fullHeight: pixel(side === 'left' ? 0.03 : 0.97, 0.03) === fill }
      break
    }
  }
  const top = Array.from({ length: 20 }, (_, i) => pixel(0.5, 0.009 + i * 0.005))
  const background = common(top, white)
  const banner =
    top.filter((c) => c === background).length >= 12 &&
    brightness(background) < 0.966 &&
    background !== middle
      ? background
      : white
  let round = true
  if (portrait) {
    const { x, y, width: w, height: h } = portrait
    const corners = [0.045, 0.955].flatMap((a) =>
      [0.045, 0.955].map((b) => pixel((x + a * w) / width, (y + b * h) / height)),
    )
    round = corners.filter((c) => c === white || c === rail?.fill || c === banner).length >= 3
  }
  const rule = view.lines
    .filter((r) => heading(r.text))
    .slice(0, 5)
    .some((r) => {
      const start = (r.x + r.width + 6) / width
      if (start > 0.82) return false
      for (let y = -r.size * 0.6; y < r.size * 0.8; y += 0.4) {
        const points = Array.from({ length: 14 }, (_, i) => pixel(start + i * 0.01, (r.y + y) / height))
        const c = points[0]
        if (
          brightness(c) < 0.88 &&
          c !== rail?.fill &&
          points.every((p) => p === c) &&
          pixel(start, (r.y + y + 2) / height) !== c
        )
          return true
      }
      return false
    })
  return { rail, banner, rule, round, portrait }
}
export function extractLayout(page: SourcePage): Layout {
  const { width: w, height: h, features: f } = page
  const groups = columns(page)
  const rows = groups.flat()
  const name = identity(rows, h)
  const titles = rows.filter((r) => heading(r.text))
  const rail = f?.rail
  const right = groups[2] || []
  const left = groups[1] || []
  const leftMin = Math.min(...left.map((r) => r.x))
  const rightMin = Math.min(...right.map((r) => r.x))
  const leftEdge = Math.max(...left.map((r) => Math.min(rightMin, r.x + r.width)))
  const split =
    right.length && left.length ? (rightMin + Math.max(leftEdge, rightMin - leftMin * 2)) / 2 / w : 0
  const side =
    rail?.side ||
    (split
      ? split < 0.46 || (split < 0.54 && left.some((r) => heading(r.text) === 'contact'))
        ? 'left'
        : 'right'
      : 'none')
  const width = rail?.width || (split ? clamp((side === 'right' ? 1 - split : split) * 100, 23, 50) : 34)
  const inSide = (r: { x: number; width: number }) =>
    side === 'left'
      ? r.x + r.width * 0.5 < (w * width) / 100
      : side === 'right' && r.x + r.width * 0.5 > w * (1 - width / 100)
  const assignments: Record<string, Column> = {}
  const order: string[] = []
  for (const r of titles) {
    const key = heading(r.text)!
    if (!canonical.includes(key) || order.includes(key)) continue
    order.push(key)
    assignments[key] = inSide(r) ? 'side' : 'main'
  }
  const contacts = rows.filter((r) => heading(r.text) === 'contact' || r.text.includes('@'))
  const contactSide = side !== 'none' && (contacts.length ? inSide(contacts[0]) : !!rail)
  const banner = f?.banner || white
  const full = side === 'none' || (rail ? !rail.fullHeight : !contactSide || banner !== white)
  const centerX = full ? w / 2 : w / 2 + ((side === 'left' ? 1 : -1) * w * width) / 200
  const centered = !!name && Math.abs(name.x + name.width / 2 - centerX) < w * 0.038
  const body = rows.filter((r) => !heading(r.text) && r !== name && !inSide(r) && r.text.length > 6)
  const factor = 793 / w
  const bodySize = common(
    body.map((r) => Math.round(r.size)),
    11,
  )
  const gaps: number[] = []
  for (let i = 1; i < body.length; i++) {
    const row = body[i],
      last = body[i - 1]
    const ratio = (row.y - last.y) / bodySize
    if (Math.abs(row.x - last.x) < 8 && ratio > 1.15 && ratio < 1.75 && Math.abs(last.size - bodySize) < 1.5)
      gaps.push(Math.round(ratio * 10))
  }
  const primary = titles.filter((r) => !inSide(r))
  const headSize = common(
    primary.map((r) => Math.round(r.size)),
    bodySize * 1.18,
  )
  const colors = primary.map((r) => r.color).filter((v): v is string => !!v && brightness(v) < 0.59)
  const color = common(
    colors,
    name?.color && brightness(name.color) < 0.4
      ? name.color
      : rail?.fill && brightness(rail.fill) < 0.4
        ? rail.fill
        : '#253c50',
  )
  const portrait = f?.portrait
  const margin = Math.min(
    ...(primary.length ? primary : body)
      .map((r) => r.x - (side === 'left' ? (width * w) / 100 : 0))
      .filter((x) => x > 5),
  )
  const firstTop = Math.min(
    ...rows.filter((r) => r.y > r.size).map((r) => r.y - r.size),
    portrait?.y ?? Infinity,
  )
  return {
    id: ((side === 'none' ? 'pdf-' : 'dual-') + uid()) as PDFStyleId,
    name: 'PDF tasarımı',
    side,
    width,
    fill: rail?.fill || white,
    banner,
    full,
    centered,
    contactSide,
    contactHeading: titles.some((t) => heading(t.text) === 'contact'),
    leading: common(gaps, 14) / 10,
    portrait:
      portrait && !full && inSide(portrait)
        ? 'side'
        : portrait && portrait.x > w / 2
          ? 'right'
          : !portrait && side !== 'none'
            ? 'side'
            : 'left',
    portraitSize: clamp((portrait?.width || 84) * factor, 62, 174),
    round: f?.round ?? true,
    color,
    body: clamp(bodySize * factor, 11, 18),
    heading: clamp(headSize * factor, 12, 26),
    nameSize: clamp((name?.size || 26) * factor, 21, 58),
    margin: Number.isFinite(margin) ? clamp(margin * factor, 22, 68) : 40,
    top: Number.isFinite(firstTop) ? clamp((firstTop * 1122) / h, 20, 78) : 45,
    upper: titles.some((r) => r.text === r.text.toUpperCase() && r.text !== r.text.toLowerCase()),
    rule: f?.rule ?? false,
    font: body.filter((r) => r.serif).length > body.length / 2 ? 3 : 1,
    compact: rows.length > 53,
    density: 1,
    assignments,
    order,
  }
}
