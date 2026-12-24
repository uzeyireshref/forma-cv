import type { Column } from './model'
import { itemKey, type Item, type Slot, type choices } from './order'

type Bounds = { left: number; right: number; top: number; bottom: number }
type Region = Bounds & { column: Column; start: number; x: number; width: number }
type Part = { region: Region; top: number; bottom: number }
type Group = { item: Item; parts: Part[]; left: number; top: number }
export type Geometry = { regions: Region[]; groups: Map<string, Group> }
type Choices = NonNullable<ReturnType<typeof choices>>
export type Drop = { slot: Slot; left: number; top: number; width: number }

// All coordinates are CSS pixels relative to the scrolling sheets, including
// their actual zoom and page gaps. Never put handles in the PDF's text flow.
export function measureOrder(layer: HTMLElement): Geometry {
  const groups = new Map<string, Group>()
  const regions: Region[] = []
  const base = layer.getBoundingClientRect()
  for (const sheet of layer.parentElement!.querySelectorAll<HTMLElement>(':scope > .sheet')) {
    const paper = sheet.getBoundingClientRect()
    const columns = Array.from(sheet.querySelectorAll<HTMLElement>('.column'))
      .map((node) => ({ node, rect: node.getBoundingClientRect() }))
      .filter((c) => c.rect.width > 0)
      .sort((a, b) => a.rect.left - b.rect.left)
    const middle = columns.length === 2 ? (columns[0].rect.right + columns[1].rect.left) / 2 : paper.right
    columns.forEach(({ node, rect }, i) => {
      const region: Region = {
        column: node.classList.contains('side') ? 'side' : 'main',
        left: (i ? middle : paper.left - 15) - base.left,
        right: (i === columns.length - 1 ? paper.right + 15 : middle) - base.left,
        top: rect.top - base.top,
        bottom: rect.bottom - base.top,
        start: rect.top - base.top,
        x: rect.left - base.left,
        width: rect.width,
      }
      regions.push(region)
      const left = (i ? paper.right - 12 : paper.left - 12) - base.left
      let last = -Infinity
      for (const block of node.querySelectorAll<HTMLElement>(':scope > .block')) {
        const section = block.dataset.part
        const entry = block.dataset.entry
        const box = block.getBoundingClientRect()
        const top = box.top - base.top,
          bottom = box.bottom - base.top
        if (!section || section === 'person') {
          region.start = Math.max(region.start, bottom)
          continue
        }
        function add(item: Item) {
          const key = itemKey(item)
          let group = groups.get(key)
          if (!group) {
            const heading = block.querySelector('h2, h3, .org, time')?.getBoundingClientRect() ?? box
            const y = Math.max(last + 27, heading.top - base.top + Math.min(12, heading.height / 2) - 12)
            group = { item, parts: [], left, top: y }
            groups.set(key, group)
            last = y
          }
          const tail = group.parts.at(-1)
          if (tail?.region === region) tail.bottom = bottom
          else group.parts.push({ region, top, bottom })
        }
        add({ section })
        if (entry) add({ section, entry })
      }
    })
  }
  return { regions, groups }
}

export function hitTest(
  layout: Geometry,
  item: Item,
  options: Choices,
  x: number,
  y: number,
): Drop | undefined {
  const region = layout.regions.find(
    (r) => x >= r.left && x <= r.right && y >= r.start - 10 && y <= r.bottom + 12,
  )
  if (!region) return
  const lane = options.lanes.find((l) => l.column === region.column)
  if (!lane) return
  if (item.entry) {
    const group = layout.groups.get(itemKey({ section: item.section }))
    const part = group?.parts.find((p) => p.region === region)
    if (!part || y < part.top - 7 || y > part.bottom + 10) return
  }
  // A multi-page record has one logical midpoint, even when split into many paragraphs.
  let index = 0
  let previous: Part | undefined, next: Part | undefined
  for (const row of lane.remaining) {
    const target = item.entry ? { section: item.section, entry: row.id } : { section: row.id }
    const parts = layout.groups.get(itemKey(target))?.parts
    if (!parts?.length) return
    const first = parts[0],
      end = parts[parts.length - 1]
    if (y < (first.top + end.bottom) / 2) {
      next = first
      break
    }
    previous = end
    index++
  }
  const anchor =
    next && (!previous || Math.abs(y - next.top) <= Math.abs(y - previous.bottom)) ? next : previous
  const top = anchor
    ? anchor === next
      ? anchor.top
      : anchor.bottom
    : layout.regions.find((r) => r.column === region.column)!.start
  const line = anchor?.region ?? layout.regions.find((r) => r.column === region.column)!
  return { slot: lane.slots[index], top, left: line.x, width: line.width }
}
