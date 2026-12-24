import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ArrowsOutCardinal } from '@phosphor-icons/react/dist/csr/ArrowsOutCardinal'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import type { Line, Preview } from './pdf'
import { moveIssue, pointerDelta, prepareMove, round, shift, type Guide, type Plan } from './pdfMotion'

type Selection = Guide & { line: Line }
type Drag = {
  pointer: number
  element: HTMLElement
  page: HTMLElement
  x: number
  y: number
  start: Selection
  previous?: Selection
  active: boolean
}
export async function checkedMove(bytes: Uint8Array, page: number, line: Line): Promise<Uint8Array> {
  const worker = new Worker(new URL('./pdfMoveWorker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      worker.onmessage = ({ data }) => (data.bytes ? resolve(data.bytes) : reject(Error(data.error)))
      worker.onerror = () => reject(Error('PDF denetimi başlatılamadı. Dosyanız korundu.'))
      worker.postMessage({ bytes, page, line })
    })
  } finally {
    worker.terminate()
  }
}

function Target({
  view,
  plan,
  selection,
  issue,
  down,
}: {
  view: Preview
  plan: Plan
  selection: Selection
  issue?: string
  down: (e: ReactPointerEvent) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const origin = useRef<HTMLSpanElement>(null)
  const b = shift(plan.box, selection)
  const x = (value: number) => (value / view.width) * 100 + '%',
    y = (value: number) => (value / view.height) * 100 + '%'
  // Crop the existing preview once per selection. Dragging only changes CSS coordinates.
  useLayoutEffect(() => {
    const c = canvas.current!,
      image = view.image
    const left = Math.floor((plan.box.left * image.width) / view.width)
    const top = Math.floor((plan.box.top * image.height) / view.height)
    c.width = Math.max(1, Math.ceil((plan.box.right * image.width) / view.width) - left)
    c.height = Math.max(1, Math.ceil((plan.box.bottom * image.height) / view.height) - top)
    c.getContext('2d')!.putImageData(image, -left, -top)
    // Mask the old glyphs only on a uniform background. This is a temporary UI layer.
    const pixels = new Uint32Array(image.data.buffer, image.data.byteOffset, image.data.length / 4)
    const corners = [top - 2, top + c.height + 1].flatMap((row) =>
      [left - 2, left + c.width + 1].map((col) =>
        col >= 0 && col < image.width ? pixels[row * image.width + col] : undefined,
      ),
    )
    const color = corners[0]
    origin.current!.style.background =
      color !== undefined && corners.every((pixel) => pixel === color)
        ? 'rgb(' + (color & 255) + ',' + ((color >> 8) & 255) + ',' + ((color >> 16) & 255) + ')'
        : 'transparent'
  }, [view, plan])
  return (
    <>
      <span
        ref={origin}
        className="move-mask"
        style={{
          left: x(plan.box.left),
          top: y(plan.box.top),
          width: x(plan.box.right - plan.box.left),
          height: y(plan.box.bottom - plan.box.top),
        }}
      />
      {selection.vertical !== undefined && (
        <i className="pdf-guide v" style={{ left: x(selection.vertical) }} />
      )}
      {selection.horizontal !== undefined && (
        <i className="pdf-guide h" style={{ top: y(selection.horizontal) }} />
      )}
      <div
        className={'move-target' + (issue ? ' blocked' : '')}
        style={{ left: x(b.left), top: y(b.top), width: x(b.right - b.left), height: y(b.bottom - b.top) }}
        onPointerDown={down}
      >
        <canvas ref={canvas} />
      </div>
    </>
  )
}
const zero = (line: Line): Selection => ({ line, dx: 0, dy: 0 })
export function usePdfMove(
  view: Preview | undefined,
  busy: boolean,
  clear: () => void,
  apply: (line: Line) => void,
) {
  const [armed, setArmed] = useState(false)
  const [selection, setSelection] = useState<Selection>()
  const drag = useRef<Drag | undefined>(undefined)
  const blockClick = useRef(false)
  const line = selection?.line
  const plan = useMemo(() => line && view?.movement && prepareMove(view.movement, line), [view, line])
  const issue = selection && plan ? moveIssue(plan, selection) : undefined
  const changed = !!selection && !!(selection.dx || selection.dy)
  const canApply = changed && !issue && !busy
  const cancel = () => {
    setSelection(undefined)
    clear()
  }
  function finish() {
    if (!selection || !canApply || drag.current) return
    apply({ ...selection.line, x: selection.line.x + selection.dx, y: selection.line.y + selection.dy })
  }
  function choose(l: Line) {
    if (!busy && view?.movement && !view.movement.issue) {
      setSelection(zero(l))
      clear()
    }
  }
  function down(e: ReactPointerEvent, l: Line) {
    if (busy || !e.isPrimary || e.button !== 0 || !view?.movement || view.movement.issue || drag.current)
      return
    blockClick.current = false
    const element = e.currentTarget as HTMLElement
    const page = element.closest<HTMLElement>('.pdfPage')!
    const rect = page.getBoundingClientRect()
    element.setPointerCapture(e.pointerId)
    drag.current = {
      pointer: e.pointerId,
      element,
      page,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      start: selection && element.classList.contains('move-target') ? selection : zero(l),
      previous: selection,
      active: false,
    }
  }
  useEffect(() => {
    if (!view) return
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (!d || d.pointer !== e.pointerId) return
      const rect = d.page.getBoundingClientRect()
      const dx = e.clientX - rect.left - d.x,
        dy = e.clientY - rect.top - d.y
      if (!d.active && Math.hypot(dx, dy) < 4) return
      if (!d.active) {
        d.active = true
        blockClick.current = true
        clear()
      }
      const sx = rect.width / view.width,
        sy = rect.height / view.height
      const { line } = d.start
      const guide = pointerDelta(line, view.lines, d.start.dx + dx / sx, d.start.dy + dy / sy, sx, !e.altKey)
      if (e.shiftKey) {
        if (Math.abs(dx) < Math.abs(dy)) {
          guide.dx = d.start.dx
          guide.vertical = undefined
        } else {
          guide.dy = d.start.dy
          guide.horizontal = undefined
        }
      }
      setSelection({ line, ...guide })
    }
    const end = (abort: boolean, e?: PointerEvent) => {
      const d = drag.current
      if (!d || (e && e.pointerId !== d.pointer)) return
      drag.current = undefined
      if (abort) {
        blockClick.current = true
        setSelection(d.previous)
      }
      if (d.element.hasPointerCapture(d.pointer)) d.element.releasePointerCapture(d.pointer)
    }
    const stop = (e: PointerEvent) => end(false, e)
    const lost = (e: PointerEvent) => end(true, e)
    const blur = () => end(true)
    const escape = (e: KeyboardEvent) => {
      if (drag.current && e.key === 'Escape') {
        e.preventDefault()
        end(true)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', lost)
    window.addEventListener('lostpointercapture', lost)
    window.addEventListener('blur', blur)
    window.addEventListener('keydown', escape, true)
    return () => {
      drag.current = undefined
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', lost)
      window.removeEventListener('lostpointercapture', lost)
      window.removeEventListener('blur', blur)
      window.removeEventListener('keydown', escape, true)
    }
  }, [view])
  const adjust = (dx: number, dy: number) => {
    if (!selection || busy || plan?.issue) return
    clear()
    setSelection({ line: selection.line, dx, dy })
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        busy ||
        document.querySelector('dialog[open]') ||
        drag.current ||
        e.isComposing
      )
        return
      if (!selection) {
        if (armed && e.key === 'Escape') setArmed(false)
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        cancel()
        return
      }
      if (
        e.key === 'Enter' &&
        !(e.target instanceof HTMLButtonElement && !e.target.classList.contains('hit'))
      ) {
        e.preventDefault()
        finish()
        return
      }
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
      e.preventDefault()
      const step = e.shiftKey ? 10 : e.altKey ? 0.1 : 1
      const x = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
      const y = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      adjust(round(selection.dx + x), round(selection.dy + y))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const axis = (key: 'dx' | 'dy', label: string) => {
    if (!selection) return null
    const base = round(key === 'dx' ? selection.line.x : selection.line.y)
    return (
      <label>
        {label}
        <input
          type="number"
          step="0.1"
          value={round(base + selection[key])}
          disabled={busy || !!plan?.issue}
          onChange={(e) => {
            const value = round(Number(e.target.value) - base)
            if (key === 'dx') adjust(value, selection.dy)
            else adjust(selection.dx, value)
          }}
        />
      </label>
    )
  }
  const signed = (n: number) => (round(n) > 0 ? '+' : '') + round(n).toLocaleString('tr-TR') + ' pt'
  return {
    armed,
    active: !!selection,
    source: line,
    toggle: () => {
      setArmed(!armed)
      clear()
    },
    reset: () => {
      setSelection(undefined)
      setArmed(false)
    },
    choose,
    down,
    click: (l: Line, keyboard: boolean, edit: () => void) => {
      if (blockClick.current && !keyboard) {
        blockClick.current = false
        return
      }
      if (selection) return
      if (armed) choose(l)
      else edit()
    },
    overlay: selection && plan && view && !plan.issue && (
      <Target
        view={view}
        plan={plan}
        selection={selection}
        issue={issue}
        down={(e) => down(e, selection.line)}
      />
    ),
    panel: selection && plan && (
      <div className="form move-panel">
        <h3>
          <ArrowsOutCardinal /> Metni taşı
        </h3>
        <div className="move-sample" title={selection.line.text}>
          {selection.line.text}
        </div>
        {!plan.issue && (
          <>
            <div className="pair">
              {axis('dx', 'Soldan (pt)')}
              {axis('dy', 'Üstten (pt)')}
            </div>
            <div className="move-offset">
              <span>
                Yatay <b>{signed(selection.dx)}</b>
              </span>
              <span>
                Dikey <b>{signed(selection.dy)}</b>
              </span>
            </div>
          </>
        )}
        <div role="status" className={issue ? 'notice' : 'move-state'}>
          {issue ||
            (plan.link
              ? 'Bağlantı da metinle birlikte taşınacak.'
              : changed
                ? 'Konum uygun. Özgün yazı tipi korunacak.'
                : 'Metni sürükleyin veya ok tuşlarını kullanın.')}
        </div>
        {!plan.issue && (
          <button className="primary" disabled={!canApply} onClick={finish}>
            <Check />
            Taşımayı uygula
          </button>
        )}
        <button className="outline" disabled={busy} onClick={cancel}>
          Vazgeç
        </button>
        {!plan.issue && (
          <small>
            Sürüklerken Shift ile tek eksende ilerleyin. Alt ile hizalamayı kapatın. Ok tuşları 1 pt, Shift +
            ok 10 pt, Alt + ok 0,1 pt taşır. Enter uygular, Esc iptal eder.
          </small>
        )}
      </div>
    ),
  }
}
