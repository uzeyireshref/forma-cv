import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { DotsSixVertical } from '@phosphor-icons/react/dist/csr/DotsSixVertical'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { X } from '@phosphor-icons/react/dist/csr/X'
import type { CV } from './model'
import { choices, columnLabel, itemKey, type Item, type Place, type Slot } from './order'
import { hitTest, measureOrder, type Drop, type Geometry } from './sortGeometry'
import './sort.css'

type Options = NonNullable<ReturnType<typeof choices>>
type Drag = {
  pointer: number
  button: HTMLButtonElement
  item: Item
  options: Options
  originX: number
  originY: number
  x: number
  y: number
  moved: boolean
  frame: number
  lastFrame: number
  drop?: Drop
}
type Props = { cv: CV; place: Place; stop: () => void; pages: unknown[]; scale: number }

function PositionDialog({
  options,
  select,
  close,
}: {
  options: Options
  select: (slot: Slot) => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return createPortal(
    <dialog
      className="positions"
      ref={ref}
      aria-labelledby="position-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header>
          <h2 id="position-title">Konum seç</h2>
          <button className="icon" aria-label="Kapat" onClick={close}>
            <X />
          </button>
        </header>
        <strong className="position-name">{options.name}</strong>
        {options.lanes.map((lane) => (
          <section key={lane.column}>
            <h3>{columnLabel(lane.column)}</h3>
            {lane.slots.map((slot) => (
              <button
                key={slot.before ?? ''}
                disabled={slot.current}
                data-column={lane.column}
                onClick={() => select(slot)}
                aria-current={slot.current ? 'true' : undefined}
              >
                <span>{slot.index + 1}</span>
                <b>{slot.label}</b>
                {slot.current && (
                  <small>
                    <Check weight="bold" /> Şu an
                  </small>
                )}
              </button>
            ))}
          </section>
        ))}
      </div>
    </dialog>,
    document.body,
  )
}

export function SortLayer({ cv, place, stop, pages, scale }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<Geometry>()
  const geometry = useRef<Geometry | undefined>(undefined)
  const [hover, setHover] = useState<string>()
  const [menu, setMenu] = useState<Item>()
  const [active, setActive] = useState(false)
  const drag = useRef<Drag | undefined>(undefined)
  const suppress = useRef(false)
  const ghost = useRef<HTMLDivElement>(null)
  const guide = useRef<HTMLDivElement>(null)
  const focusAfter = useRef<string | undefined>(undefined)
  const selected = menu && choices(cv, menu)

  function endPointer(cancel = true) {
    const d = drag.current
    if (!d) return
    drag.current = undefined
    if (cancel) suppress.current = true
    cancelAnimationFrame(d.frame)
    if (d.button.hasPointerCapture(d.pointer)) d.button.releasePointerCapture(d.pointer)
    if (ghost.current) ghost.current.hidden = true
    if (guide.current) guide.current.hidden = true
    document.body.classList.remove('is-sorting')
    setActive(false)
    setHover(undefined)
  }
  useLayoutEffect(() => {
    // The canvas may settle twice when its scrollbar appears. Keep the
    // pointer session through that resize and update its hit map instead.
    const layer = root.current!
    const refresh = () => {
      geometry.current = measureOrder(layer)
      setLayout(geometry.current)
    }
    refresh()
    const observer = new ResizeObserver(refresh)
    observer.observe(layer)
    return () => observer.disconnect()
  }, [pages, scale])
  useLayoutEffect(() => {
    const cancel = () => endPointer()
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      endPointer()
    }
  }, [cv])
  useLayoutEffect(() => {
    const key = focusAfter.current
    if (!key || !layout?.groups.has(key)) return
    const handle = Array.from(root.current!.querySelectorAll<HTMLButtonElement>('.sort-handle')).find(
      (b) => b.dataset.key === key,
    )
    if (!handle) return
    focusAfter.current = undefined
    handle.focus({ preventScroll: true })
    handle.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [layout])
  useLayoutEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        if (drag.current) endPointer()
        else stop()
      } else if (drag.current && (e.ctrlKey || e.metaKey || e.key === 'Tab')) endPointer()
    }
    window.addEventListener('keydown', handle, true)
    // A hidden or embedded window may not grant pointer capture.
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', release)
    const cancel = (e: PointerEvent) => {
      if (e.pointerId === drag.current?.pointer) endPointer()
    }
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('lostpointercapture', cancel)
    return () => {
      window.removeEventListener('keydown', handle, true)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('lostpointercapture', cancel)
    }
  })
  function commit(item: Item, slot: Slot) {
    if (slot.current) return
    setHover(undefined)
    focusAfter.current = itemKey(item)
    place(item, slot)
  }
  function locate(d: Drag) {
    const layer = root.current!
    const canvas = layer.closest('.canvas')!.getBoundingClientRect()
    const box = layer.getBoundingClientRect()
    if (d.x < canvas.left || d.x > canvas.right || d.y < canvas.top || d.y > canvas.bottom) return
    return hitTest(geometry.current!, d.item, d.options, d.x - box.left, d.y - box.top)
  }
  function draw(d: Drag) {
    if (drag.current !== d || !d.moved) return
    const scroll = root.current!.closest<HTMLElement>('.canvas')!
    const viewport = scroll.getBoundingClientRect()
    const now = performance.now()
    const elapsed = Math.min(100, Math.max(1, now - d.lastFrame))
    d.lastFrame = now
    const speed = (pos: number, start: number, end: number) => {
      const edge = 56
      const offset = pos - start < edge ? pos - start - edge : Math.max(0, pos - end + edge)
      return Math.sign(offset) * Math.ceil(Math.abs(offset / edge) ** 2 * 0.88 * elapsed)
    }
    if (d.y >= viewport.top && d.y <= viewport.bottom && d.x >= viewport.left && d.x <= viewport.right) {
      scroll.scrollBy(speed(d.x, viewport.left, viewport.right), speed(d.y, viewport.top, viewport.bottom))
    }
    const target = locate(d)
    const card = ghost.current!,
      line = guide.current!
    card.style.transform =
      'translate3d(' +
      Math.min(d.x + 15, innerWidth - 241) +
      'px,' +
      Math.min(d.y + 15, innerHeight - 85) +
      'px,0)'
    if (card.hidden || target?.slot !== d.drop?.slot) {
      card.hidden = false
      card.querySelector('b')!.textContent = d.options.name
      card.querySelector('small')!.textContent = !target
        ? 'Geçersiz konum · Bırakınca iptal'
        : target.slot.current
          ? 'Mevcut konum'
          : columnLabel(target.slot.column) + ' · ' + (target.slot.index + 1) + '. sıra'
      card.classList.toggle('invalid', !target)
    }
    line.hidden = !target || target.slot.current
    if (target) {
      line.style.transform = 'translate3d(' + target.left + 'px,' + target.top + 'px,0)'
      line.style.width = target.width + 'px'
    }
    d.drop = target
    d.frame = requestAnimationFrame(() => draw(d))
  }
  function start(e: ReactPointerEvent<HTMLButtonElement>, item: Item, options: Options) {
    if (!e.isPrimary || e.button !== 0 || drag.current) return
    suppress.current = false
    const button = e.currentTarget
    button.focus({ preventScroll: true })
    button.setPointerCapture(e.pointerId)
    drag.current = {
      pointer: e.pointerId,
      button,
      item,
      options,
      originX: e.clientX,
      originY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      frame: 0,
      lastFrame: performance.now(),
    }
  }
  function move(e: PointerEvent) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    d.x = e.clientX
    d.y = e.clientY
    if (!d.moved && Math.hypot(d.originX - d.x, d.originY - d.y) >= 5) {
      d.moved = true
      d.lastFrame = performance.now()
      suppress.current = true
      setActive(true)
      setHover(itemKey(d.item))
      document.body.classList.add('is-sorting')
      draw(d)
    }
  }
  function release(e: PointerEvent) {
    const d = drag.current
    if (!d || e.pointerId !== d.pointer) return
    d.x = e.clientX
    d.y = e.clientY
    const drop = d.moved ? locate(d) : undefined
    endPointer(false)
    if (drop) commit(d.item, drop.slot)
  }
  const highlight = hover ? layout?.groups.get(hover) : undefined
  return (
    <div className="sort-layer screen-only" ref={root}>
      {highlight?.parts.map(({ top, bottom, region }, i) => (
        <div
          className="sort-highlight"
          key={i}
          style={{ top, left: region.x - 4, width: region.width + 8, height: bottom - top }}
        />
      ))}
      {layout &&
        Array.from(layout.groups, ([key, group]) => {
          const { item, left, top } = group
          const options = choices(cv, item)
          if (!options || options.lanes.every((l) => l.slots.every((s) => s.current))) return null
          const label = (item.entry ? 'Kayıt' : 'Bölüm') + ' taşı · ' + options.name
          return (
            <button
              key={key}
              type="button"
              data-key={key}
              data-section={item.section}
              data-record={item.entry}
              aria-label={label}
              title={label + ' · Sürükle veya konum seç'}
              aria-haspopup="dialog"
              aria-describedby="sort-help"
              className={
                'sort-handle ' + (item.entry ? 'record' : 'section') + (hover === key ? ' highlighted' : '')
              }
              style={{ top, left }}
              onPointerEnter={() => {
                if (!drag.current) setHover(key)
              }}
              onPointerLeave={() => {
                if (!drag.current) setHover(undefined)
              }}
              onFocus={() => setHover(key)}
              onBlur={() => {
                if (!drag.current) setHover(undefined)
              }}
              onPointerDown={(e) => start(e, item, options)}
              onClick={(e) => {
                if (e.detail && suppress.current) return
                setMenu(item)
              }}
              onKeyDown={(e) => {
                if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
                e.preventDefault()
                if (drag.current) return
                const lane = options.lanes.find((l) => l.column === options.home)!
                const index =
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? lane.slots.length - 1
                      : options.position + (e.key === 'ArrowUp' ? -1 : 1)
                if (lane.slots[index]) commit(item, lane.slots[index])
              }}
            >
              <DotsSixVertical weight="bold" />
            </button>
          )
        })}
      <div ref={guide} className="sort-guide" hidden aria-hidden="true" />
      <div ref={ghost} className="sort-ghost" hidden aria-hidden="true">
        <b />
        <small />
      </div>
      {menu && selected && (
        <PositionDialog
          options={selected}
          close={() => setMenu(undefined)}
          select={(slot) => {
            setMenu(undefined)
            commit(menu, slot)
          }}
        />
      )}
      <span className="sort-live" role="status">
        {active ? 'Taşınıyor. İptal için Esc tuşuna basın.' : ''}
      </span>
    </div>
  )
}
