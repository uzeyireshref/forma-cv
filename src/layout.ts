import { uid, type CV, type Layout, type PDFStyleId } from './model'

export const canonical = ['about', 'jobs', 'school', 'skills', 'lang', 'cert', 'projects', 'interests']
const white = '#ffffff'
export function brightness(color: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
    const c = parseInt(color.slice(1 + i * 2, 3 + i * 2), 16) / 255
    return sum + k * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  }, 0)
}
export function inkOn(bg: string, preferred: string) {
  const a = brightness(bg),
    b = brightness(preferred)
  if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5) return preferred
  return a < 0.18 ? white : '#15191d'
}

export function withLayout(cv: CV, layout: Layout): CV {
  const place = (key: string) => {
    const i = layout.order.indexOf(key)
    return i < 0 ? Infinity : i
  }
  return {
    ...cv,
    layout: structuredClone(layout),
    template: layout.id,
    font: layout.font,
    compact: layout.compact,
    density: layout.density,
    photo: true,
    color: '',
    sections: [...cv.sections].sort((a, b) => place(a.id) - place(b.id)),
    sectionColumns: { ...cv.sectionColumns, [layout.id]: { ...layout.assignments } },
  }
}
export function reusable(cv: CV, name: string): Layout {
  const l = cv.layout!
  const order = cv.sections.map((s) => s.id).filter((key) => canonical.includes(key))
  const assignments = { ...l.assignments, ...cv.sectionColumns?.[l.id] }
  return {
    ...l,
    id: ((l.side === 'none' ? 'pdf-' : 'dual-') + uid()) as PDFStyleId,
    name: name.trim().slice(0, 40),
    color: cv.color || l.color,
    font: cv.font,
    density: cv.density,
    compact: !!cv.compact,
    order,
    assignments: Object.fromEntries(order.filter((k) => assignments[k]).map((k) => [k, assignments[k]])),
  }
}
