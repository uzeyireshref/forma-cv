import { useEffect, useMemo, useRef, useState, useLayoutEffect, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { Resize } from '@phosphor-icons/react/dist/csr/Resize'
import type { Line } from './pdf'
import { inside, round, type MoveMap, type Box } from './pdfMotion'
import {
  align,
  bounds,
  width,
  height,
  initialPlacement,
  objectItems,
  planObjects,
  transformed,
  type Placement,
  type Item,
  type ObjectEdit,
} from './pdfSelection'

const percent = (n: number, d: number) => (n / d) * 100 + '%'
const style = (b: Box, m: MoveMap) => ({
  left: percent(b.left, m.width),
  top: percent(b.top, m.height),
  width: percent(width(b), m.width),
  height: percent(height(b), m.height),
})

export function PhotoTargets({ map, open }: { map: MoveMap; open: (id: number) => void }) {
  const images = useMemo(
    () =>
      map.issue
        ? []
        : map.regions.filter(
            (r) => r.kind === 'image' && !r.background && !r.locked && width(r) > 4 && height(r) > 4,
          ),
    [map],
  )
  return images.map((r) => (
    <button
      type="button"
      className="photo-target"
      key={r.id}
      style={style(r, map)}
      onClick={() => open(r.id)}
      title="Görseli taşı veya boyutlandır"
      aria-label="Görseli taşı veya boyutlandır"
    >
      <Resize />
    </button>
  ))
}

type CheckResult = { edit: ObjectEdit; bytes?: Uint8Array; image?: ImageData; error?: string }
// The overlay and Apply button use the same verified copy. Cancel obsolete work on every edit.
function useProof(bytes: Uint8Array, page: number, edit: ObjectEdit, enabled: boolean) {
  const [proof, setProof] = useState<CheckResult>()
  useEffect(() => {
    if (!enabled) return
    let worker: Worker | undefined
    const timer = setTimeout(() => {
      const fail = () => {
        worker?.terminate()
        setProof({ edit, error: 'PDF kontrol edilemedi. Dosyanız korunuyor.' })
      }
      try {
        worker = new Worker(new URL('./pdfMoveWorker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }) => {
          worker?.terminate()
          setProof({ ...data, edit })
        }
        worker.onerror = fail
        worker.postMessage({ bytes, page, objects: edit })
      } catch {
        fail()
      }
    }, 180)
    return () => {
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [bytes, page, edit, enabled])
  return enabled && proof?.edit === edit ? proof : undefined
}
function Proof({ image }: { image: ImageData }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    ref.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [image])
  return <canvas ref={ref} className="object-preview" width={image.width} height={image.height} />
}

// Copy the original screen regions once, leaving the space between group members clear.
// Only the surrounding CSS frame changes during drag. This canvas never enters the PDF.
function DragGhost({ host, map, selected }: { host: HTMLElement; map: MoveMap; selected: Item[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const src = host.querySelector('canvas'),
      canvas = ref.current
    if (!src || !canvas) return
    const parts = selected.flatMap((o) => (o.kind === 'set' ? o.ids.map((id) => map.regions[id]) : [o.box]))
    const origin = bounds(parts)
    if (!inside(origin, { left: 0, top: 0, right: map.width, bottom: map.height }, 0.1)) return
    const sx = src.width / map.width,
      sy = src.height / map.height
    canvas.width = Math.max(1, Math.ceil(width(origin) * sx))
    canvas.height = Math.max(1, Math.ceil(height(origin) * sy))
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    for (const b of parts) {
      if (width(b) <= 0 || height(b) <= 0) continue
      ctx.drawImage(
        src,
        b.left * sx,
        b.top * sy,
        width(b) * sx,
        height(b) * sy,
        (b.left - origin.left) * sx,
        (b.top - origin.top) * sy,
        width(b) * sx,
        height(b) * sy,
      )
    }
  }, [host, map, selected])
  return <canvas ref={ref} className="object-ghost" />
}

function Dimension({
  label,
  value,
  change,
  disabled,
}: {
  label: string
  value: number
  change: (n: number) => void
  disabled: boolean
}) {
  const [draft, setDraft] = useState<string>()
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        disabled={disabled}
        value={draft ?? value}
        onBlur={() => setDraft(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        onChange={(e) => {
          setDraft(e.target.value)
          if (Number.isFinite(e.target.valueAsNumber)) change(e.target.valueAsNumber)
        }}
      />
    </label>
  )
}
type Props = {
  host: HTMLElement
  map: MoveMap
  lines: Line[]
  initial?: number
  bytes: Uint8Array
  page: number
  busy: boolean
  close: () => void
  apply: (bytes: Uint8Array) => void
}
type Drag = { x: number; y: number; id: number; resize: boolean; start: Placement; bounds: DOMRect }
const roundScale = (n: number) => Math.round(n * 1000) / 1000
const shape = (item: Item) => (item.kind === 'text' ? 2 : item.kind === 'path' ? 1 : 0)

export function PdfGraphics({ host, map, lines, initial, bytes, page, busy, close, apply }: Props) {
  const items = useMemo(() => objectItems(map, lines), [map, lines])
  const [selected, setSelected] = useState(() =>
    items.filter((o) => initial !== undefined && o.ids.includes(initial)),
  )
  const [placement, setPlacement] = useState(initialPlacement)
  const [guides, setGuides] = useState<{ v?: number; h?: number }>({})
  const [drag, setDrag] = useState<Drag>()
  const [query, setQuery] = useState('')
  const [hover, setHover] = useState<Item>()
  const [notice, setNotice] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const ids = useMemo(() => selected.flatMap((o) => o.ids), [selected])
  const edit = useMemo(() => ({ ...placement, ids }), [placement, ids])
  const plan = useMemo(() => planObjects(map, edit), [map, edit])
  const { box, dest, links } = plan
  const count = selected.length
  const clips = selected.reduce((total, o) => total + o.clips, 0)
  const changed = !!(edit.dx || edit.dy || edit.scale !== 1 || edit.layer !== 'same' || edit.group !== 'same')
  const proof = useProof(bytes, page, edit, !!count && changed && !drag && !plan.issue)
  const error = plan.issue || proof?.error
  const filtered = useMemo(
    () =>
      items
        .filter((o) => o.label.toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr')))
        .sort((a, b) => shape(a) - shape(b) || b.ids[0] - a.ids[0]),
    [items, query],
  )
  const update = (patch: Partial<Placement>) => {
    setNotice('')
    setPlacement((prev) => ({ ...prev, ...patch }))
  }
  function reset() {
    setPlacement(initialPlacement)
    setNotice('')
    setGuides({})
    setDrag(undefined)
  }
  function choose(item: Item | undefined, multi: boolean) {
    if (busy) return
    if (changed) {
      setNotice('Seçimi değiştirmeden önce uygulayın veya sıfırlayın.')
      return
    }
    reset()
    setSelected(
      !item
        ? []
        : !multi
          ? [item]
          : selected.includes(item)
            ? selected.filter((o) => o !== item)
            : [...selected, item],
    )
  }
  function cancelDrag() {
    if (drag) setPlacement(drag.start)
    setGuides({})
    setDrag(undefined)
  }
  useEffect(() => {
    panel.current?.closest('aside')?.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (busy || e.defaultPrevented || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        if (drag) cancelDrag()
        else if (changed) reset()
        else close()
        return
      }
      if (!count || drag || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return
      const step = e.altKey ? 0.1 : e.shiftKey ? 10 : 1
      const x = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
      const y = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
      if (x || y) {
        e.preventDefault()
        update({ dx: round(edit.dx + x), dy: round(edit.dy + y) })
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('blur', cancelDrag)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', cancelDrag)
    }
  })
  function pick(e: PointerEvent) {
    const rect = host.getBoundingClientRect()
    const x = ((e.clientX - rect.left) * map.width) / rect.width,
      y = ((e.clientY - rect.top) * map.height) / rect.height
    return items.findLast(({ box: b }) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (busy || e.button !== 0 || drag) return
    e.preventDefault()
    e.currentTarget.focus({ preventScroll: true })
    const target = e.target as HTMLElement
    const resize = target.classList.contains('object-resize')
    const multi = e.ctrlKey || e.metaKey || e.shiftKey
    if (!resize && (!target.classList.contains('object-frame') || multi)) {
      const item = pick(e)
      if (!item || multi || !selected.includes(item)) {
        choose(item, multi)
        if (!item || multi || changed) return
      }
    }
    setHover(undefined)
    setNotice('')
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({
      id: e.pointerId,
      resize,
      x: e.clientX,
      y: e.clientY,
      start: placement,
      bounds: host.getBoundingClientRect(),
    })
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!drag) {
      setHover(pick(e))
      return
    }
    if (drag.id !== e.pointerId || !count) return
    const { start, bounds } = drag
    let x = ((e.clientX - drag.x) * map.width) / bounds.width,
      y = ((e.clientY - drag.y) * map.height) / bounds.height
    if (drag.resize) {
      const w = width(box),
        h = height(box)
      update({
        scale: Math.min(5, Math.max(0.1, roundScale(start.scale + (x * w + y * h) / (w * w + h * h)))),
      })
      return
    }
    const lockX = e.shiftKey && Math.abs(y) > Math.abs(x),
      lockY = e.shiftKey && !lockX
    if (lockX) x = 0
    if (lockY) y = 0
    const next = { ...start, dx: start.dx + x, dy: start.dy + y }
    const snap = align(map, box, new Set(ids), next, e.altKey ? 0 : (4 * map.width) / bounds.width)
    setGuides({ v: lockX ? undefined : snap.v, h: lockY ? undefined : snap.h })
    update({ dx: lockX ? start.dx : snap.dx, dy: lockY ? start.dy : snap.dy })
  }
  const field = (label: string, value: number, change: (v: number) => void) => (
    <Dimension label={label} value={round(value)} disabled={busy} change={change} />
  )
  const layer = (key: 'front' | 'back', label: string) => (
    <button
      className="outline move-toggle"
      aria-pressed={edit.layer === key}
      disabled={!plan.layerable || busy}
      onClick={() => update({ layer: edit.layer === key ? 'same' : key })}
    >
      {label}
    </button>
  )
  const group = count === 1 && selected[0].kind === 'set' ? 'split' : count > 1 ? 'join' : undefined
  return (
    <div className="object-panel move-panel" ref={panel}>
      <div className="row">
        <h3>
          {count === 1
            ? selected[0].kind === 'text'
              ? 'Metin'
              : selected[0].label
            : count
              ? count + ' öğe seçildi'
              : 'Nesneler'}
        </h3>
        {changed && (
          <button className="link end" disabled={busy} onClick={reset}>
            Sıfırla
          </button>
        )}
      </div>
      {!!count && (
        <>
          <div className="object-info">
            {selected.some((o) => o.kind === 'group') && <span>PDF grubu bütün olarak taşınır.</span>}
            {!!clips && <span>{clips} kırpma alanı</span>}
            {!!links.length && <span>{links.length} bağlantı</span>}
          </div>
          <div className="pair">
            {field('Sol (pt)', dest.left, (n) => update({ dx: n - box.left }))}
            {field('Üst (pt)', dest.top, (n) => update({ dy: n - box.top }))}
            {field('Genişlik (pt)', width(dest), (n) => update({ scale: n / width(box) }))}
            {field('Yükseklik (pt)', height(dest), (n) => update({ scale: n / height(box) }))}
          </div>
          <label className="object-scale">
            Orantılı boyut <output>%{round(100 * edit.scale)}</output>
            <input
              type="range"
              min="10"
              max="500"
              step="1"
              value={edit.scale * 100}
              disabled={busy}
              onChange={(e) => update({ scale: e.target.valueAsNumber / 100 })}
            />
          </label>
          <div className="pair">
            {layer('front', 'Öne al')}
            {layer('back', 'Arkaya al')}
          </div>
          {!plan.layerable && <small>Metnin okuma sırasını korumak için katman düğmeleri kapalı.</small>}
          {group && (
            <button
              className="outline move-toggle"
              aria-pressed={edit.group === group}
              disabled={busy}
              onClick={() => update({ group: edit.group === group ? 'same' : group })}
            >
              {group === 'join' ? 'Grupla' : 'Grubu çöz'}
            </button>
          )}
          <label className="row">
            <input
              type="checkbox"
              checked={edit.overlap}
              disabled={busy}
              onChange={(e) => update({ overlap: e.target.checked })}
            />
            Görseller örtüşebilsin
          </label>
          <div role="status" className={error ? 'notice' : 'move-state'}>
            {notice ||
              error ||
              (drag
                ? 'Konum seçiliyor…'
                : proof?.bytes
                  ? 'PDF kontrol edildi. Önizleme hazır.'
                  : changed
                    ? 'PDF kontrol ediliyor…'
                    : 'Sürükleyin veya köşeden boyutlandırın.')}
          </div>
        </>
      )}
      <div className="pair object-actions">
        <button className="outline" disabled={busy} onClick={close}>
          Vazgeç
        </button>
        <button
          className="primary"
          disabled={busy || !proof?.bytes}
          onClick={() => proof?.bytes && apply(proof.bytes)}
        >
          <Check />
          Uygula
        </button>
      </div>
      <small>
        {items.length
          ? 'Sayfadan veya listeden seçin. Çoklu seçim için Ctrl ile tıklayın. Ok tuşlarıyla taşıyın. Alt ile hizalamayı kapatın.'
          : 'Bu sayfada bağımsız düzenlenebilecek nesne bulunamadı.'}
      </small>
      {!!items.length && (
        <>
          <input
            type="search"
            placeholder="Nesne veya metin ara"
            aria-label="Nesne ara"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="object-list">
            {filtered.slice(0, 300).map((o) => (
              <label className="row" key={o.ids[0]} title={o.label}>
                <input
                  type="checkbox"
                  disabled={busy || changed}
                  checked={selected.includes(o)}
                  onChange={() => choose(o, true)}
                />
                <span>{o.label}</span>
              </label>
            ))}
            {filtered.length > 300 && <small>İlk 300 sonuç gösteriliyor. Aramayı daraltın.</small>}
            {!filtered.length && <small>Sonuç bulunamadı.</small>}
          </div>
        </>
      )}
      {createPortal(
        <div
          className="object-plane"
          role="group"
          aria-label="PDF nesneleri"
          tabIndex={0}
          onPointerDown={down}
          onPointerMove={move}
          onPointerLeave={() => setHover(undefined)}
          onPointerCancel={cancelDrag}
          onLostPointerCapture={() => {
            if (drag) cancelDrag()
          }}
          onPointerUp={(e) => {
            if (e.pointerId === drag?.id) {
              setDrag(undefined)
              setGuides({})
            }
          }}
        >
          {proof?.image && <Proof image={proof.image} />}
          {hover && !drag && !changed && <span className="object-hover" style={style(hover.box, map)} />}
          {!!count && (
            <>
              {selected.map((o) => (
                <span
                  className="object-part"
                  key={o.ids[0]}
                  style={style(transformed(o.box, box, edit), map)}
                />
              ))}
              {links.map((a) => (
                <span className="object-link" key={a.index} style={style(transformed(a, box, edit), map)} />
              ))}
              {guides.v !== undefined && (
                <span className="pdf-guide v" style={{ left: percent(guides.v, map.width) }} />
              )}
              {guides.h !== undefined && (
                <span className="pdf-guide h" style={{ top: percent(guides.h, map.height) }} />
              )}
              <div className={'object-frame' + (error ? ' blocked' : '')} style={style(dest, map)}>
                {(drag || (!proof && !error && changed)) && (
                  <DragGhost host={host} map={map} selected={selected} />
                )}
                <span title="Orantılı boyutlandır" className="object-resize" />
              </div>
            </>
          )}
        </div>,
        host,
      )}
    </div>
  )
}
