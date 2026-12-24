import type { WrappedPdfiumModule as Engine } from '@embedpdf/pdfium'
import type { Line } from './pdf'
import { buffer, readPage, render, save, withDocument, withPage } from './pdfEngine'
import { objectItems, planObjects, transformed, type ObjectEdit } from './pdfSelection'
import {
  checkPixels,
  moveIssue,
  prepareMove,
  shift,
  type Annotation,
  type Box,
  type Delta,
  type MoveMap,
} from './pdfMotion'

const invalid = 'Nesne sınırları güvenle okunamadı. Bu sayfada taşıma kapalı.'
const changed = 'PDF içeriği veya konumu doğrulanamadı. Taşıma uygulanmadı.'
const linkError = 'Bağlantı alanı veya hedefi doğrulanamadı. Taşıma uygulanmadı.'
const near = (a: number, b: number) => Math.abs(a - b) < 0.015
const sameBox = (a: Box, b: Box) =>
  near(a.left, b.left) && near(a.top, b.top) && near(a.right, b.right) && near(a.bottom, b.bottom)
const values = (m: Engine, p: number, n: number) =>
  Array.from({ length: n }, (_, i) => m.pdfium.getValue(p + i * 4, 'float') as number)

function linkTarget(m: Engine, doc: number, link: number) {
  const action = m.FPDFLink_GetAction(link)
  const kind = action ? m.FPDFAction_GetType(action) : 0
  if (kind === 3) {
    const len = m.FPDFAction_GetURIPath(doc, action, 0, 0)
    if (!len || len > 65536) return ''
    return buffer(m, len, (p) => {
      if (m.FPDFAction_GetURIPath(doc, action, p, len) !== len) return ''
      return 'uri:' + Array.from(m.pdfium.HEAPU8.subarray(p, p + len)).join(',')
    })
  }
  if (kind !== 0 && kind !== 1) return ''
  const dest = action ? m.FPDFAction_GetDest(doc, action) : m.FPDFLink_GetDest(doc, link)
  if (!dest) return ''
  return buffer(m, 24, (p) => {
    const mode = m.FPDFDest_GetView(dest, p, p + 4)
    const count = m.pdfium.getValue(p, 'i32')
    if (!mode || count < 0 || count > 4) return ''
    return (
      'page:' + m.FPDFDest_GetDestPageIndex(doc, dest) + ':' + mode + ':' + values(m, p + 4, count).join(',')
    )
  })
}
export function readAnnotations(m: Engine, doc: number, page: number, ox: number, top: number) {
  const result: Annotation[] = []
  const count = m.FPDFPage_GetAnnotCount(page)
  if (count < 0 || count > 4096) throw Error(invalid)
  buffer(m, 32, (p) => {
    for (let i = 0; i < count; i++) {
      const ann = m.FPDFPage_GetAnnot(page, i)
      if (!ann) throw Error(invalid)
      try {
        if (!m.FPDFAnnot_GetRect(ann, p)) throw Error(invalid)
        const [x1, y2, x2, y1] = values(m, p, 4)
        const type = m.FPDFAnnot_GetSubtype(ann)
        const link = type === 2 ? m.FPDFAnnot_GetLink(ann) : 0
        const target = link ? linkTarget(m, doc, link) : ''
        if (type === 2 && !target) throw Error('Bağlantı hedefi okunamadığı için bu sayfada taşıma kapalı.')
        const count = m.FPDFAnnot_CountAttachmentPoints(ann)
        if (count > 1024 || (m.FPDFAnnot_HasKey(ann, 'QuadPoints') && !count))
          throw Error('Bağlantı köşeleri okunamadığı için bu sayfada taşıma kapalı.')
        const points: number[][] = []
        for (let j = 0; j < count; j++) {
          if (!m.FPDFAnnot_GetAttachmentPoints(ann, j, p)) throw Error(invalid)
          const quad = values(m, p, 8)
          if (
            !quad.every(
              (v, k) =>
                Number.isFinite(v) &&
                (k % 2 ? v >= y1 - 0.1 && v <= y2 + 0.1 : v >= x1 - 0.1 && v <= x2 + 0.1),
            )
          )
            throw Error(invalid)
          points.push(quad)
        }
        if (![x1, x2, y1, y2].every(Number.isFinite) || x2 < x1 || y2 < y1) throw Error(invalid)
        result.push({
          index: i,
          type,
          target,
          points,
          left: x1 - ox,
          right: x2 - ox,
          top: top - y2,
          bottom: top - y1,
          simple:
            type === 2 &&
            target.startsWith('uri:') &&
            points.length <= 1 &&
            !m.FPDFAnnot_HasKey(ann, 'AP') &&
            !m.FPDFAnnot_HasKey(ann, 'AA') &&
            !(m.FPDFAnnot_GetFlags(ann) & (1 | 2 | 64 | 128 | 512)),
        })
      } finally {
        m.FPDFPage_CloseAnnot(ann)
      }
    }
  })
  return result
}
export function isGrouped(m: Engine, obj: number) {
  return buffer(m, 144, (p) => !!tag(m, obj, p))
}
function tag(m: Engine, obj: number, p: number) {
  const count = m.FPDFPageObj_CountMarks(obj)
  for (let i = 0; i < count; i++) {
    const mark = m.FPDFPageObj_GetMark(obj, i)
    if (!mark || !m.FPDFPageObjMark_GetName(mark, p, 128, p + 128)) continue
    const length = m.pdfium.getValue(p + 128, 'i32')
    if (length <= 2 || length > 128) continue
    const name = m.pdfium.UTF16ToString(p)
    if (/^FormaGroup_[a-f0-9]{32}$/.test(name)) return { mark, name }
  }
}
export function inspectPage(
  m: Engine,
  doc: number,
  page: number,
  width: number,
  height: number,
  ox: number,
  oy: number,
): MoveMap {
  const map: MoveMap = { width, height, regions: [], annotations: [] }
  const top = height + oy
  try {
    if (m.FPDFPage_GetRotation(page) !== 0) throw Error('Döndürülmüş sayfalarda taşıma kapalı.')
    buffer(m, 144, (p) => {
      if (!m.FPDFPage_GetMediaBox(page, p, p + 4, p + 8, p + 12)) throw Error(invalid)
      const expected = [ox, oy, ox + width, top]
      const different = () => values(m, p, 4).some((v, k) => !near(v, expected[k]))
      if (different() || (m.FPDFPage_GetCropBox(page, p, p + 4, p + 8, p + 12) && different()))
        throw Error('Kırpılmış sayfada özgün yerleşimi korumak için taşıma kapalı.')
      const count = m.FPDFPage_CountObjects(page)
      if (count < 0 || count > 100000) throw Error(invalid)
      for (let i = 0; i < count; i++) {
        const obj = m.FPDFPage_GetObject(page, i)
        if (!obj || !m.FPDFPageObj_GetBounds(obj, p, p + 4, p + 8, p + 12)) throw Error(invalid)
        const [x1, y1, x2, y2] = values(m, p, 4)
        if (![x1, x2, y1, y2].every(Number.isFinite)) throw Error(invalid)
        const type = m.FPDFPageObj_GetType(obj)
        const kind = type === 1 ? 'text' : type === 2 ? 'path' : type === 3 ? 'image' : 'group'
        const clip = m.FPDFPageObj_GetClipPath(obj)
        const clips = clip ? Math.max(0, m.FPDFClipPath_CountPaths(clip)) : 0
        const mark = tag(m, obj, p)?.name
        const area = ((x2 - x1) * (y2 - y1)) / (width * height)
        const background =
          kind !== 'text' &&
          (area >= 0.48 ||
            (kind === 'path' &&
              ((x2 - x1 >= width * 0.7 && y2 - y1 >= height * 0.08) ||
                (y2 - y1 >= height * 0.7 && x2 - x1 >= width * 0.08))))
        let locked =
          ![1, 2, 3, 5].includes(type) || !m.FPDFPageObj_GetIsActive(obj, p) || !m.pdfium.getValue(p, 'i32')
        if (kind === 'text') {
          locked =
            locked ||
            m.FPDFTextObj_GetTextRenderMode(obj) !== 0 ||
            clips > 0 ||
            !m.FPDFPageObj_GetFillColor(obj, p, p + 4, p + 8, p + 12) ||
            m.pdfium.getValue(p + 12, 'i32') !== 255
        }
        if (kind === 'group' && m.FPDFFormObj_CountObjects(obj) <= 0) locked = true
        map.regions.push({
          id: i,
          kind,
          left: x1 - ox,
          top: top - y2,
          right: x2 - ox,
          bottom: top - y1,
          locked,
          mark,
          clips,
          background,
        })
      }
    })
    map.annotations = readAnnotations(m, doc, page, ox, top)
  } catch (error) {
    map.issue = error instanceof Error ? error.message : invalid
  }
  return map
}
function moveAnnotation(
  m: Engine,
  page: number,
  a: Annotation,
  delta: Delta,
  ox: number,
  top: number,
  target?: Annotation,
) {
  const ann = m.FPDFPage_GetAnnot(page, a.index)
  if (!ann) throw Error(linkError)
  try {
    buffer(m, 32, (p) => {
      const put = (data: number[]) => data.forEach((v, k) => m.pdfium.setValue(p + k * 4, v, 'float'))
      for (const [i, quad] of a.points.entries()) {
        put(target?.points[i] ?? quad.map((v, k) => v + (k % 2 ? -delta.dy : delta.dx)))
        if (!m.FPDFAnnot_SetAttachmentPoints(ann, i, p)) throw Error(linkError)
      }
      const b = target ?? shift(a, delta)
      put([ox + b.left, top - b.top, ox + b.right, top - b.bottom])
      if (!m.FPDFAnnot_SetRect(ann, p)) throw Error(linkError)
    })
  } finally {
    m.FPDFPage_CloseAnnot(ann)
  }
}
function compareLinks(
  before: Annotation[],
  after: Annotation[],
  link?: Annotation,
  delta: Delta = { dx: 0, dy: 0 },
) {
  if (before.length !== after.length) throw Error(linkError)
  for (const [i, a] of before.entries()) {
    const d = a === link ? delta : { dx: 0, dy: 0 }
    const b = after[i]
    if (
      a.type !== b.type ||
      a.target !== b.target ||
      !sameBox(shift(a, d), b) ||
      a.points.length !== b.points.length ||
      a.points.some((q, j) => q.some((v, k) => !near(v + (k % 2 ? -d.dy : d.dx), b.points[j][k])))
    )
      throw Error(linkError)
  }
}
function textObjects(m: Engine, page: number) {
  const textPage = m.FPDFText_LoadPage(page)
  if (!textPage) throw Error(changed)
  try {
    const result: { id: number; text: string; matrix: number[] }[] = []
    const count = m.FPDFPage_CountObjects(page)
    buffer(m, 24, (p) => {
      for (let i = 0; i < count; i++) {
        const obj = m.FPDFPage_GetObject(page, i)
        if (m.FPDFPageObj_GetType(obj) !== 1) continue
        if (!m.FPDFPageObj_GetMatrix(obj, p)) throw Error(changed)
        const len = m.FPDFTextObj_GetText(obj, textPage, 0, 0)
        if (len > 200000) throw Error(changed)
        const text =
          len <= 2
            ? ''
            : buffer(m, len, (b) => {
                if (m.FPDFTextObj_GetText(obj, textPage, b, len) !== len) throw Error(changed)
                return m.pdfium.UTF16ToString(b)
              })
        result.push({ id: i, text, matrix: values(m, p, 6) })
      }
    })
    return result
  } finally {
    m.FPDFText_ClosePage(textPage)
  }
}
function compareText(
  before: ReturnType<typeof textObjects>,
  after: ReturnType<typeof textObjects>,
  ids: number[] = [],
  d: Delta = { dx: 0, dy: 0 },
  zoom = 1,
) {
  const selected = new Set(ids)
  if (before.length !== after.length) throw Error(changed)
  for (const [i, a] of before.entries()) {
    const b = after[i]
    const moving = selected.has(a.id)
    if (
      a.text !== b.text ||
      a.matrix.some(
        (v, k) => !near(!moving ? v : v * zoom + (k === 4 ? d.dx : k === 5 ? -d.dy : 0), b.matrix[k]),
      )
    )
      throw Error(changed)
  }
}
export function translateLine(
  m: Engine,
  doc: number,
  page: number,
  n: number,
  w: number,
  h: number,
  ox: number,
  oy: number,
  line: Line,
  d: Delta,
) {
  const map = inspectPage(m, doc, page, w, h, ox, oy)
  const plan = prepareMove(map, line)
  const issue = moveIssue(plan, d)
  if (issue) throw Error(issue)
  const before = render(m, page, w, h),
    text = textObjects(m, page)
  const areas = [plan.box, shift(plan.box, d)]
  for (const id of line.ids) {
    const obj = m.FPDFPage_GetObject(page, id)
    m.FPDFPageObj_Transform(obj, 1, 0, 0, 1, d.dx, -d.dy)
  }
  if (plan.link) {
    moveAnnotation(m, page, plan.link, d, ox, h + oy)
    areas.push(plan.link, shift(plan.link, d))
  }
  // Compare with the in-memory transformation too. Serialization must not substitute glyphs.
  const expected = render(m, page, w, h)
  checkPixels(before, expected, w, h, areas)
  const links = map.annotations.map((a) =>
    a === plan.link ? transformedLink(a, plan.box, { ...d, scale: 1 }, ox, h + oy) : a,
  )
  return validatedCopy(
    m,
    doc,
    page,
    n,
    w,
    h,
    ox,
    oy,
    text,
    line.ids,
    d,
    1,
    links,
    before,
    expected,
    areas,
    true,
  )
}

function validatedCopy(
  m: Engine,
  doc: number,
  page: number,
  n: number,
  w: number,
  h: number,
  ox: number,
  oy: number,
  text: ReturnType<typeof textObjects>,
  ids: number[],
  d: Delta,
  scale: number,
  annotations: Annotation[],
  before: ImageData,
  expected: ImageData,
  areas: Box[],
  requireMove: boolean,
  verify?: (copy: number, temp: number, actual: ImageData) => void,
) {
  if (!m.FPDFPage_GenerateContent(page)) throw Error(changed)
  const bytes = save(m, doc)
  withDocument(m, bytes, (copy) => {
    const count = m.FPDF_GetPageCount(doc)
    if (m.FPDF_GetPageCount(copy) !== count) throw Error(changed)
    for (let i = 0; i < count; i++) {
      readPage(m, copy, i, (_, __, temp, cw, ch, cx, cy) => {
        const links = readAnnotations(m, copy, temp, cx, ch + cy)
        const verifySize = (width: number, height: number, x: number, y: number, source: number) => {
          if (
            !near(cw, width) ||
            !near(ch, height) ||
            !near(cx, x) ||
            !near(cy, y) ||
            m.FPDFPage_GetRotation(temp) !== m.FPDFPage_GetRotation(source)
          )
            throw Error(changed)
        }
        if (i === n) {
          verifySize(w, h, ox, oy, page)
          compareText(text, textObjects(m, temp), ids, d, scale)
          compareLinks(annotations, links)
          const actual = render(m, temp, w, h)
          checkPixels(before, actual, w, h, areas, requireMove)
          checkPixels(expected, actual, w, h)
          verify?.(copy, temp, actual)
        } else
          readPage(m, doc, i, (_, __, original, width, height, x, y) => {
            verifySize(width, height, x, y, original)
            compareLinks(readAnnotations(m, doc, original, x, height + y), links)
            compareText(textObjects(m, original), textObjects(m, temp))
            checkPixels(render(m, original, width, height), render(m, temp, cw, ch), width, height)
          })
      })
    }
  })
  return bytes
}

function transformedLink(
  a: Annotation,
  box: Box,
  d: Delta & { scale: number },
  ox: number,
  top: number,
): Annotation {
  const dx = (box.left + ox) * (1 - d.scale) + d.dx
  const dy = (top - box.top) * (1 - d.scale) - d.dy
  return {
    ...a,
    ...transformed(a, box, d),
    points: a.points.map((q) => q.map((v, i) => v * d.scale + (i % 2 ? dy : dx))),
  }
}

// Removing and reinserting only the selected handles preserves their relative paint order.
// A failure discards this in-memory document. Unattached handles remain owned by us.
function changeLayer(m: Engine, page: number, ids: number[], order: number[]) {
  const handles = ids.map((id) => m.FPDFPage_GetObject(page, id))
  const detached = new Set<number>()
  try {
    for (const obj of handles) {
      if (!m.FPDFPage_RemoveObject(page, obj)) throw Error('Katman ayrılamadı.')
      detached.add(obj)
    }
    const first = order.indexOf(ids[0])
    for (const [i, obj] of handles.entries()) {
      if (!m.FPDFPage_InsertObjectAtIndex(page, obj, first + i)) throw Error('Katman sırası değiştirilemedi.')
      detached.delete(obj)
    }
  } finally {
    for (const obj of detached) m.FPDFPageObj_Destroy(obj)
  }
}

// Hide the selection on the disposable verification page only. A valid transform
// must leave a visible contribution within each selected item's destination.
function visibleDifference(a: ImageData, b: ImageData, box: Box, w: number, h: number) {
  const x = a.width / w,
    y = a.height / h
  const right = Math.min(a.width, Math.ceil(box.right * x)),
    bottom = Math.min(a.height, Math.ceil(box.bottom * y))
  const shown = new Uint32Array(a.data.buffer, a.data.byteOffset, a.data.length / 4)
  const hidden = new Uint32Array(b.data.buffer, b.data.byteOffset, b.data.length / 4)
  for (let j = Math.max(0, Math.floor(box.top * y)); j < bottom; j++) {
    for (let i = Math.max(0, Math.floor(box.left * x)); i < right; i++) {
      const index = j * a.width + i
      if (shown[index] !== hidden[index]) return true
    }
  }
  return false
}

export function transformObjects(
  raw: Uint8Array,
  n: number,
  edit: ObjectEdit,
  readLines: (m: Engine, page: number, w: number, h: number, x: number, y: number) => Line[],
) {
  return withPage(raw, n, (m, doc, page, w, h, ox, oy) => {
    const map = inspectPage(m, doc, page, w, h, ox, oy)
    const plan = planObjects(map, edit)
    if (plan.issue) throw Error(plan.issue)
    const { box, members, links, order } = plan
    const selected = new Set(edit.ids)
    // Never accept part of a glyph run, a locked object, or part of a saved group.
    const eligible = objectItems(map, readLines(m, page, w, h, ox, oy)).filter((o) =>
      o.ids.every((id) => selected.has(id)),
    )
    if (
      eligible.flatMap((o) => o.ids).length !== selected.size ||
      (edit.group === 'join' && eligible.length < 2)
    )
      throw Error('Nesne seçimi değişmiş. Yeniden seçin.')
    const scale = edit.scale
    const top = h + oy
    const tx = (ox + box.left) * (1 - scale) + edit.dx,
      ty = (top - box.top) * (1 - scale) - edit.dy
    const moving = !!(edit.dx || edit.dy || scale !== 1)
    const original = render(m, page, w, h),
      text = textObjects(m, page)
    const name = edit.group === 'join' ? 'FormaGroup_' + crypto.randomUUID().replaceAll('-', '') : undefined
    const areas: Box[] = []
    buffer(m, 144, (p) => {
      for (const item of members) {
        const obj = m.FPDFPage_GetObject(page, item.id)
        if (edit.group !== 'same') {
          const mark = tag(m, obj, p)
          if (mark && !m.FPDFPageObj_RemoveMark(obj, mark.mark)) throw Error('Grup çözülemedi.')
          if (name && !m.FPDFPageObj_AddMark(obj, name)) throw Error('Grup oluşturulamadı.')
        }
        if (moving) {
          m.FPDFPageObj_Transform(obj, scale, 0, 0, scale, tx, ty)
          if (item.clips) m.FPDFPageObj_TransformClipPath(obj, scale, 0, 0, scale, tx, ty)
        }
        areas.push(item, transformed(item, box, edit))
      }
    })
    const annotations = map.annotations.map((a) => {
      if (!moving || !links.includes(a)) return a
      const next = transformedLink(a, box, edit, ox, top)
      moveAnnotation(m, page, a, edit, ox, top, next)
      areas.push(a, next)
      return next
    })
    if (edit.layer !== 'same')
      changeLayer(
        m,
        page,
        members.map((r) => r.id),
        order,
      )
    const expected = render(m, page, w, h)
    checkPixels(original, expected, w, h, moving || edit.layer !== 'same' ? areas : [], false)
    return validatedCopy(
      m,
      doc,
      page,
      n,
      w,
      h,
      ox,
      oy,
      text,
      edit.ids,
      { dx: tx, dy: -ty },
      scale,
      annotations,
      original,
      expected,
      areas,
      false,
      (copy, temp, actual) => {
        const saved = inspectPage(m, copy, temp, w, h, ox, oy)
        if (saved.issue || saved.regions.length !== order.length) throw Error(changed)
        for (const [newIndex, oldIndex] of order.entries()) {
          const old = map.regions[oldIndex],
            result = saved.regions[newIndex]
          const picked = selected.has(old.id)
          if (picked && (result.locked || result.background))
            throw Error('Nesne bu boyutta yeniden seçilemiyor. Daha küçük bir boyut deneyin.')
          const expectedMark = picked && edit.group !== 'same' ? name : old.mark
          if (
            result.kind !== old.kind ||
            result.mark !== expectedMark ||
            old.clips !== result.clips ||
            !sameBox(picked ? transformed(old, box, edit) : old, result)
          )
            throw Error('Nesne, kırpma veya katman sırası korunamadı. Değişiklik uygulanmadı.')
          if (
            picked &&
            (moving || edit.layer !== 'same') &&
            !m.FPDFPageObj_SetIsActive(m.FPDFPage_GetObject(temp, newIndex), false)
          )
            throw Error(changed)
        }
        if (moving || edit.layer !== 'same') {
          const hidden = render(m, temp, w, h)
          if (!eligible.every((o) => visibleDifference(actual, hidden, transformed(o.box, box, edit), w, h)))
            throw Error('Seçimin bir bölümü yeni konumunda görünmüyor. Konumu veya katmanı değiştirin.')
        }
      },
    )
  })
}
