import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft'
import { ArrowCounterClockwise } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise'
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft'
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight'
import { DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple'
import { FilePlus } from '@phosphor-icons/react/dist/csr/FilePlus'
import { Plus } from '@phosphor-icons/react/dist/csr/Plus'
import { Trash } from '@phosphor-icons/react/dist/csr/Trash'
import { TextT } from '@phosphor-icons/react/dist/csr/TextT'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { preview, modify, type Preview, type Line } from './pdf'
import { savePDF } from './storage'
import { Modal } from './Panels'
import { Assistant } from './AssistantButton'
import { StackSimple } from '@phosphor-icons/react/dist/csr/StackSimple'
import type { CV } from './model'
import { ImportDialog } from './ImportDialog'
import { followLines, type PageKeys } from './pdfIdentity'
import { pdfKey, readKeys, saveKeys, recordUndo, savedCopy, type ChangeRef } from './memory'
import { ArrowClockwise } from '@phosphor-icons/react/dist/csr/ArrowClockwise'
import { ArrowsOutCardinal } from '@phosphor-icons/react/dist/csr/ArrowsOutCardinal'
import { usePdfMove, checkedMove } from './PdfMove'
import { PdfGraphics, PhotoTargets } from './PdfGraphics'
import { Selection } from '@phosphor-icons/react/dist/csr/Selection'
import './pdf.css'

type Revision = { keys: PageKeys; bytes: Uint8Array; page: number; id: number; ref?: ChangeRef }
// Bound both directions by bytes rather than estimating from the most recent PDF.
function bounded(stack: Revision[], opposite: Revision[] = []) {
  let budget = 65_000_000 - opposite.reduce((n, r) => n + r.bytes.byteLength, 0)
  let first = stack.length
  while (
    first > 0 &&
    stack.length - first + opposite.length < 12 &&
    budget >= stack[first - 1].bytes.byteLength
  ) {
    budget -= stack[--first].bytes.byteLength
  }
  return stack.slice(first)
}
const round = (x: number) => Math.round(x * 10) / 10
export default function PdfEditor({
  file,
  fromHome,
  importMode,
  close,
  logo,
  create,
}: {
  file: File
  fromHome: boolean
  importMode: boolean | 'extract'
  close: () => void
  logo: ReactNode
  create: (variants: CV[], stay: boolean) => Promise<void>
}) {
  const [documentKey, setDocumentKey] = useState(''),
    [transfer, setTransfer] = useState(importMode),
    [added, setAdded] = useState(0)
  const accounts = useRef(new Set<string>())
  const [current, setCurrent] = useState<Revision>(),
    [history, setHistory] = useState<Revision[]>([]),
    [future, setFuture] = useState<Revision[]>([]),
    [savedId, setSavedId] = useState(0)
  const sequence = useRef(0)
  const dirty = !!current && current.id !== savedId
  const [view, setView] = useState<Preview>(),
    [edit, setEdit] = useState<Line>(),
    [placing, setPlacing] = useState(false)
  const [busy, setBusy] = useState(true),
    [ask, setAsk] = useState(false)
  const [error, setError] = useState(''),
    [saved, setSaved] = useState(false),
    [magnify, setMagnify] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const [objects, setObjects] = useState<{ id?: number }>()
  const [moved, setMoved] = useState<boolean | 'objects'>(false)
  function openObjects(id?: number) {
    clear()
    move.reset()
    setPlacing(false)
    setObjects({ id })
  }
  function clear() {
    setError('')
    setSaved(false)
    setMoved(false)
  }
  const move = usePdfMove(view, busy, clear, apply)
  const pending = !!edit || move.active || !!objects
  const original = edit && view?.lines.find((l) => l.ids === edit.ids)
  const positionOnly =
    original &&
    edit &&
    original.text === edit.text &&
    original.size === edit.size &&
    original.bold === edit.bold &&
    original.color === edit.color
  const samePosition = positionOnly && round(original.x) === edit.x && round(original.y) === edit.y
  async function show(next: Revision, changed?: Line[], seed = documentKey) {
    const result = await preview(next.bytes, next.page, true)
    move.reset()
    setObjects(undefined)
    setView(result)
    const page = next.page
    let ids = next.keys[page]
    if (changed && view && current && page === current.page) {
      ids = followLines(view.lines, current.keys[page], result.lines, changed)
    }
    if (!ids || ids.length !== result.lines.length || new Set(ids).size !== ids.length) {
      const hash = changed ? await pdfKey(next.bytes) : seed
      ids = result.lines.map((_, index) => hash + '-' + page + '-' + index)
    }
    setCurrent({ ...next, keys: { ...next.keys, [page]: ids } })
    setEdit(undefined)
    setPlacing(false)
    setError('')
  }
  async function run(task: () => Promise<void>) {
    setBusy(true)
    setMoved(false)
    setError('')
    setSaved(false)
    try {
      await task()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void run(async () => {
      if (file.size > 35000000) throw Error('35 MB veya daha küçük bir PDF seçin.')
      const bytes = new Uint8Array(await file.arrayBuffer())
      const key = await pdfKey(bytes)
      setDocumentKey(key)
      const keys = await readKeys(key).catch(() => undefined)
      await show({ bytes, page: 0, id: 0, keys: keys || {} }, undefined, key)
    })
  }, [file])
  useEffect(() => {
    const el = canvas.current
    if (!el || !view) return
    el.width = view.image.width
    el.height = view.image.height
    el.getContext('2d')!.putImageData(view.image, 0, 0)
  }, [view])
  useEffect(() => {
    const prevent = (e: BeforeUnloadEvent) => {
      if (dirty || pending) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    addEventListener('beforeunload', prevent)
    return () => removeEventListener('beforeunload', prevent)
  }, [dirty, pending])
  async function commit(bytes: Uint8Array, page: number, ref?: ChangeRef, changed: Line[] = []) {
    if (!current) return
    await show({ bytes, page, id: ++sequence.current, keys: current.keys }, changed)
    if (ref) accounts.current.add(ref.account)
    setSaved(false)
    setHistory(bounded([...history, { ...current, ref }]))
    setFuture([])
  }
  function travel(back: boolean) {
    if (!current || busy || pending) return
    const stack = back ? history : future
    const next = stack.at(-1)
    if (!next) return
    void run(async () => {
      await show(next)
      const left = stack.slice(0, -1)
      const inverse = bounded([...(back ? future : history), { ...current, ref: next.ref }], left)
      setHistory(back ? left : inverse)
      setFuture(back ? inverse : left)
      if (next.ref) await recordUndo({ ...next.ref, document: documentKey }, back)
    })
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        pending ||
        busy ||
        document.querySelector('dialog[open]') ||
        !(e.ctrlKey || e.metaKey) ||
        e.defaultPrevented
      )
        return
      const key = e.key.toLowerCase()
      if (key === 'z' || key === 'y') {
        e.preventDefault()
        travel(key === 'z' && !e.shiftKey)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })
  function apply(change: Line | null) {
    if (!current || !view || busy) return
    void run(async () => {
      const moving = change && (move.active || (positionOnly && change === edit))
      if (change === edit && change && positionOnly) {
        change = {
          ...change,
          x: original.x + round(change.x - round(original.x)),
          y: original.y + round(change.y - round(original.y)),
        }
      }
      const bytes =
        moving && change
          ? await checkedMove(current.bytes, current.page, change)
          : await modify(current.bytes, current.page, change)
      await commit(bytes, change ? current.page : view.count, undefined, change ? [change] : [])
      if (moving) setMoved(true)
    })
  }
  function select(line: Line) {
    if (busy) return
    if (line.ids.some((id) => view?.movement?.regions[id]?.mark)) {
      openObjects(line.ids.find((id) => view?.movement?.regions[id]?.mark))
      return
    }
    if (move.armed && line.ids.length) {
      move.choose(line)
      return
    }
    setMoved(false)
    setEdit({ ...line, x: round(line.x), y: round(line.y) })
    setError('')
    setSaved(false)
    setPlacing(false)
  }
  function page(delta: number) {
    if (current) void run(() => show({ ...current, page: current.page + delta }))
  }
  const n = current?.page || 0
  const field = (key: 'x' | 'y' | 'size', label: string) =>
    edit && (
      <label>
        {label}
        <input
          type="number"
          min={key === 'size' ? 1 : 0}
          max={key === 'size' ? 300 : undefined}
          step={0.1}
          value={edit[key]}
          onChange={(e) => setEdit({ ...edit, [key]: Number(e.target.value) })}
        />
      </label>
    )
  return (
    <div className="pdfMode">
      <header className="toolbar">
        {logo}
        <button
          className="outline"
          disabled={busy}
          onClick={() => (dirty || pending ? setAsk(true) : close())}
        >
          <ArrowLeft />
          {fromHome ? 'Ana sayfaya dön' : 'Editöre dön'}
        </button>
        <b>{file.name}</b>
        <button
          className="icon end"
          title="Son PDF değişikliğini geri al"
          disabled={busy || !history.length || pending}
          onClick={() => travel(true)}
        >
          <ArrowCounterClockwise />
        </button>
        <button
          className="icon"
          title="PDF değişikliğini yinele"
          disabled={busy || !future.length || pending}
          onClick={() => travel(false)}
        >
          <ArrowClockwise />
        </button>
        {view && current && !view.rotated && !busy && !move.active && !objects && (
          <Assistant
            mode="pdf"
            view={view}
            bytes={current.bytes}
            page={n}
            edit={edit}
            document={documentKey}
            lineKeys={current.keys[n]}
            restore={(bytes) => savePDF(file.name.replace(/\.pdf$/i, '') + ' - önceki sürüm', bytes, file)}
            apply={(bytes, ref, changed) => commit(bytes, n, ref, changed)}
            visited={(key) => accounts.current.add(key)}
          />
        )}
        <button
          className="primary"
          disabled={busy || !current || pending}
          onClick={() =>
            run(async () => {
              if (
                current &&
                (await savePDF(file.name.replace(/\.pdf$/i, '') + ' - düzenlendi', current.bytes, file))
              ) {
                setSavedId(current.id)
                setSaved(true)
                const nextKey = await pdfKey(current.bytes)
                if (accounts.current.size)
                  await saveKeys(nextKey, current.keys).catch(() =>
                    setError('PDF kaydedildi ancak satır kimlikleri aktarılamadı.'),
                  )
                for (const account of accounts.current) {
                  await savedCopy(documentKey, nextKey, account).catch(() =>
                    setError('PDF kaydedildi ancak geçmiş kopyaya aktarılamadı.'),
                  )
                }
                setDocumentKey(nextKey)
              }
            })
          }
        >
          <DownloadSimple />
          Kopyayı kaydet
        </button>
      </header>
      <main className="pdfWork">
        <aside className="panel">
          <header>
            <h2>PDF düzenle</h2>
          </header>
          {error && (
            <p role="alert" className="notice">
              {error}
            </p>
          )}
          {saved && <p className="hint">PDF kopyası kaydedildi.</p>}
          {added > 0 && (
            <p className="hint">
              {added} taslak CV’lerim’e eklendi. PDF kopyasını kaydedip editöre dönebilirsiniz.
            </p>
          )}
          {moved && (
            <p className="move-state" role="status">
              {moved === 'objects' ? 'Nesneler güncellendi.' : 'Metin taşındı.'} PDF kontrol edildi.
            </p>
          )}
          {view && !pending && (
            <div className="transfer-start">
              <button className="link" disabled={busy} onClick={() => setTransfer(true)}>
                <StackSimple weight="fill" />
                Şablona aktar
              </button>
              <button className="link" disabled={busy} onClick={() => setTransfer('extract')}>
                PDF’den şablon çıkar
              </button>
            </div>
          )}
          {busy && (
            <p className="hint" role="status">
              {move.active || positionOnly
                ? 'Metin, bağlantılar ve sayfa görüntüsü kontrol ediliyor…'
                : 'Sayfa hazırlanıyor…'}
            </p>
          )}
          {view && (
            <>
              {view.rotated ? (
                <p className="hint">Döndürülmüş sayfalarda düzenleme desteklenmiyor.</p>
              ) : objects && current && view.movement && pageRef.current ? (
                <PdfGraphics
                  host={pageRef.current}
                  map={view.movement}
                  lines={view.lines}
                  page={n}
                  bytes={current.bytes}
                  initial={objects.id}
                  busy={busy}
                  close={() => setObjects(undefined)}
                  apply={(bytes) =>
                    void run(async () => {
                      await commit(bytes, n)
                      setMoved('objects')
                    })
                  }
                />
              ) : move.active ? (
                move.panel
              ) : edit ? (
                <div className="form">
                  <h3>{edit.ids.length ? 'Seçili metin' : 'Yeni metin'}</h3>
                  {samePosition && !view.movement?.issue && (
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() => {
                        setEdit(undefined)
                        move.choose(original)
                      }}
                    >
                      <ArrowsOutCardinal />
                      Özgün metni taşı
                    </button>
                  )}
                  <label>
                    Metin
                    <textarea
                      autoFocus
                      rows={5}
                      value={edit.text}
                      onChange={(e) => setEdit({ ...edit, text: e.target.value })}
                    />
                  </label>
                  <div className="pair">
                    {field('x', 'Soldan (pt)')}
                    {field('y', 'Üstten (pt)')}
                  </div>
                  <div className="pair">
                    {field('size', 'Boyut (pt)')}
                    <label>
                      Renk
                      <input
                        type="color"
                        value={edit.color}
                        onChange={(e) => setEdit({ ...edit, color: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={edit.bold}
                      onChange={(e) => setEdit({ ...edit, bold: e.target.checked })}
                    />
                    Kalın yazı
                  </label>
                  <small>
                    {positionOnly
                      ? 'Sadece konumu değiştirirseniz özgün yazı tipi korunur. Metni veya biçimini değiştirirseniz Noto Sans kullanılır.'
                      : 'Yeni metin Noto Sans ile yazılır. Satırları Enter ile ayırın. Uyguladıktan sonra diğer satırlarla çakışmadığını kontrol edin.'}
                  </small>
                  <button
                    className="primary"
                    disabled={busy || samePosition || !edit.text.trim() || edit.size < 1 || edit.size > 300}
                    onClick={() => apply(edit)}
                  >
                    <Check />
                    Uygula
                  </button>
                  <button
                    className="outline"
                    onClick={() => {
                      setEdit(undefined)
                      setError('')
                    }}
                    disabled={busy}
                  >
                    Vazgeç
                  </button>
                  {edit.ids.length > 0 && (
                    <button className="danger" disabled={busy} onClick={() => apply({ ...edit, text: '' })}>
                      <Trash />
                      Seçili metni sil
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <p className="hint">
                    {view.lines.length
                      ? view.movement?.issue ||
                        (move.armed
                          ? 'Taşımak için satırı seçin. Fareyle sürükleyin veya ok tuşlarını kullanın.'
                          : 'Metni düzenlemek için tıklayın. Yerini değiştirmek için sürükleyin.')
                      : 'Taşınabilir metin bulunamadı. Taranmış sayfalar için Şablona aktar seçeneğini kullanabilir veya metin ekleyebilirsiniz.'}
                  </p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => {
                      move.reset()
                      setPlacing(!placing)
                    }}
                  >
                    <TextT />
                    {placing ? 'Yerleştirmeyi iptal et' : 'Metin ekle'}
                  </button>
                  {placing && <p className="hint">Metnin başlayacağı noktaya tıklayın.</p>}
                  <p className="hint">
                    Değişiklikler bellekte tutulur. Ayrı bir PDF oluşturmak için kopyayı kaydedin.
                  </p>
                  {view.lines.length > 0 && (
                    <div className="lineList">
                      <h3>Sayfadaki metinler</h3>
                      {view.lines.map((l, i) => (
                        <button key={i} onClick={() => select(l)}>
                          {l.text}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </aside>
        <div className="stage">
          {view && (
            <>
              <div className="controls">
                {view.movement && (
                  <button
                    className="outline move-toggle"
                    aria-pressed={!!objects}
                    title={view.movement.issue || 'Görselleri, çizimleri ve grupları düzenle'}
                    disabled={!!view.movement.issue || busy || pending}
                    onClick={() => openObjects()}
                  >
                    <Selection />
                    Nesneler
                  </button>
                )}
                {view.lines.length > 0 && (
                  <button
                    className="outline move-toggle"
                    aria-pressed={move.armed || move.active}
                    disabled={busy || pending || !!view.movement?.issue}
                    title={view.movement?.issue || 'Metni özgün yazı tipiyle taşı'}
                    onClick={() => {
                      setPlacing(false)
                      move.toggle()
                    }}
                  >
                    <ArrowsOutCardinal />
                    Taşı
                  </button>
                )}
                <div className="row">
                  <button
                    className="icon"
                    aria-label="Önceki sayfa"
                    disabled={busy || pending || n === 0}
                    onClick={() => page(-1)}
                  >
                    <CaretLeft />
                  </button>
                  {n + 1} / {view.count}
                  <button
                    className="icon"
                    aria-label="Sonraki sayfa"
                    disabled={busy || pending || n + 1 >= view.count}
                    onClick={() => page(1)}
                  >
                    <CaretRight />
                  </button>
                </div>
                <button className="outline" onClick={() => setMagnify(!magnify)}>
                  <Plus />
                  {magnify ? 'Sığdır' : 'Büyüt'}
                </button>
                <button className="outline" disabled={busy || pending} onClick={() => apply(null)}>
                  <FilePlus />
                  Sayfa ekle
                </button>
              </div>
              <div className="canvas">
                <div
                  ref={pageRef}
                  className={
                    'pdfPage' + (placing ? ' placing' : move.armed || move.active ? ' can-move' : '')
                  }
                  style={{
                    width: magnify
                      ? view.width * 1.65
                      : 'min(96%, calc((100dvh - 172px) * ' + view.width / view.height + '))',
                  }}
                  onClick={(e) => {
                    if (!placing || busy) return
                    const rect = e.currentTarget.getBoundingClientRect()
                    select({
                      x: ((e.clientX - rect.left) / rect.width) * view.width,
                      y: ((e.clientY - rect.top) / rect.height) * view.height,
                      text: '',
                      color: '#20282f',
                      bold: false,
                      size: 11,
                      width: 0,
                      ids: [],
                    })
                  }}
                >
                  <canvas ref={canvas} />
                  {view.movement && !pending && !busy && !placing && !move.armed && (
                    <PhotoTargets map={view.movement} open={openObjects} />
                  )}
                  {!placing &&
                    !objects &&
                    view.lines.map((l, i) => (
                      <button
                        key={i}
                        className={
                          'hit' +
                          (edit?.ids === l.ids ? ' picked' : '') +
                          (move.source === l ? ' move-origin' : '')
                        }
                        disabled={!!edit || busy || (move.active && move.source !== l)}
                        title={l.text}
                        aria-label={l.text}
                        style={{
                          left: (l.x / view.width) * 100 + '%',
                          top: ((l.y - l.size * 0.86) / view.height) * 100 + '%',
                          width: (l.width / view.width) * 100 + '%',
                          height: ((l.size * 1.1) / view.height) * 100 + '%',
                        }}
                        onPointerDown={(e) => move.down(e, l)}
                        onClick={(e) => move.click(l, e.detail === 0, () => select(l))}
                      />
                    ))}
                  {move.overlay}
                  {edit && !edit.ids.length && (
                    <span
                      className="pin"
                      style={{
                        left: (edit.x / view.width) * 100 + '%',
                        top: (edit.y / view.height) * 100 + '%',
                      }}
                    />
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </main>
      {transfer && current && view && (
        <ImportDialog
          extract={transfer === 'extract'}
          bytes={current.bytes}
          view={view}
          page={n}
          name={file.name}
          dirty={dirty}
          close={() => setTransfer(false)}
          create={async (variants) => {
            await create(variants, dirty)
            setTransfer(false)
            setAdded(variants.length)
          }}
        />
      )}
      {ask && (
        <Modal title="Kaydetmeden çıkılsın mı?" close={() => setAsk(false)}>
          <p className="hint">Kaydedilmeyen PDF değişiklikleri silinecek. Kaynak dosya korunur.</p>
          <div className="row">
            <button className="primary" onClick={() => setAsk(false)}>
              Düzenlemeye dön
            </button>
            <button className="outline" onClick={close}>
              Kaydetmeden çık
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
