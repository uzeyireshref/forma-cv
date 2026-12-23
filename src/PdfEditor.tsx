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
import { Assistant } from './Assistant'
import { StackSimple } from '@phosphor-icons/react/dist/csr/StackSimple'
import type { CV } from './model'
import { ImportDialog } from './ImportDialog'
import { pdfKey, recordUndo, savedCopy, type ChangeRef } from './memory'
import './pdf.css'

type Revision = { bytes: Uint8Array; page: number; ref?: ChangeRef }
const round = (x: number) => Math.round(x * 10) / 10
export default function PdfEditor({
  file,
  close,
  logo,
  create,
}: {
  file: File
  close: () => void
  logo: ReactNode
  create: (variants: CV[], stay: boolean) => Promise<void>
}) {
  const [documentKey, setDocumentKey] = useState(''),
    [transfer, setTransfer] = useState(false),
    [added, setAdded] = useState(0)
  const accounts = useRef(new Set<string>())
  const [current, setCurrent] = useState<Revision>(),
    [history, setHistory] = useState<Revision[]>([])
  const [view, setView] = useState<Preview>(),
    [edit, setEdit] = useState<Line>(),
    [placing, setPlacing] = useState(false)
  const [busy, setBusy] = useState(true),
    [dirty, setDirty] = useState(false),
    [ask, setAsk] = useState(false)
  const [error, setError] = useState(''),
    [saved, setSaved] = useState(false),
    [magnify, setMagnify] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  async function show(next: Revision) {
    const result = await preview(next.bytes, next.page)
    setView(result)
    setCurrent(next)
    setEdit(undefined)
    setPlacing(false)
    setError('')
  }
  async function run(task: () => Promise<void>) {
    setBusy(true)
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
      setDocumentKey(await pdfKey(bytes))
      await show({ bytes, page: 0 })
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
      if (dirty || edit) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    addEventListener('beforeunload', prevent)
    return () => removeEventListener('beforeunload', prevent)
  }, [dirty, edit])
  async function commit(bytes: Uint8Array, page: number, ref?: ChangeRef) {
    if (!current) return
    await show({ bytes, page })
    if (ref) accounts.current.add(ref.account)
    setSaved(false)
    setHistory(
      [...history, { ...current, ref }].slice(
        -Math.max(1, Math.min(12, Math.floor(65e6 / current.bytes.length))),
      ),
    )
    setDirty(true)
  }
  function apply(change: Line | null) {
    if (!current || !view) return
    void run(async () => {
      const bytes = await modify(current.bytes, current.page, change)
      await commit(bytes, change ? current.page : view.count)
    })
  }
  function select(line: Line) {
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
        <button className="outline" onClick={() => (dirty || edit ? setAsk(true) : close())}>
          <ArrowLeft />
          Editöre dön
        </button>
        <b>{file.name}</b>
        <button
          className="icon end"
          title="Son PDF değişikliğini geri al"
          disabled={busy || !history.length || !!edit}
          onClick={() =>
            run(async () => {
              const previous = history.at(-1)!
              await show(previous)
              setHistory(history.slice(0, -1))
              setDirty(true)
              if (previous.ref) await recordUndo({ ...previous.ref, document: documentKey }, true)
            })
          }
        >
          <ArrowCounterClockwise />
        </button>
        {view && current && !view.rotated && !busy && (
          <Assistant
            mode="pdf"
            view={view}
            bytes={current.bytes}
            page={n}
            edit={edit}
            document={documentKey}
            apply={(bytes, ref) => commit(bytes, n, ref)}
            visited={(key) => accounts.current.add(key)}
          />
        )}
        <button
          className="primary"
          disabled={busy || !current || !!edit}
          onClick={() =>
            run(async () => {
              if (
                current &&
                (await savePDF(file.name.replace(/\.pdf$/i, '') + ' - düzenlendi', current.bytes, file))
              ) {
                setDirty(false)
                setSaved(true)
                const nextKey = await pdfKey(current.bytes)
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
          {view && !edit && (
            <div className="transfer-start">
              <button className="link" disabled={busy} onClick={() => setTransfer(true)}>
                <StackSimple weight="fill" />
                Şablona aktar
              </button>
              <small>{view.count} sayfayı analiz et ve aynı bilgilerle farklı CV’ler oluştur.</small>
            </div>
          )}
          {busy && <p className="hint">Sayfa hazırlanıyor…</p>}
          {view && (
            <>
              {view.rotated ? (
                <p className="hint">Döndürülmüş sayfalarda düzenleme desteklenmiyor.</p>
              ) : edit ? (
                <div className="form">
                  <h3>{edit.ids.length ? 'Seçili metin' : 'Yeni metin'}</h3>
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
                    Yeni metin Noto Sans ile yazılır. Satırları Enter ile ayırın. Uyguladıktan sonra konumu ve
                    diğer satırlarla çakışmadığını kontrol edin.
                  </small>
                  <button
                    className="primary"
                    disabled={busy || !edit.text.trim() || edit.size < 1 || edit.size > 300}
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
                      ? 'Değiştirmek istediğiniz satıra tıklayın. Bazı PDF’lerde satırlar parçalara ayrılmış olabilir.'
                      : 'Bu sayfada düzenlenebilir metin bulunamadı. Tarama veya çizim üzerine yeni metin ekleyebilirsiniz.'}
                  </p>
                  <button className="primary" disabled={busy} onClick={() => setPlacing(!placing)}>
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
                <div className="row">
                  <button
                    className="icon"
                    aria-label="Önceki sayfa"
                    disabled={busy || !!edit || n === 0}
                    onClick={() => page(-1)}
                  >
                    <CaretLeft />
                  </button>
                  {n + 1} / {view.count}
                  <button
                    className="icon"
                    aria-label="Sonraki sayfa"
                    disabled={busy || !!edit || n + 1 >= view.count}
                    onClick={() => page(1)}
                  >
                    <CaretRight />
                  </button>
                </div>
                <button className="outline" onClick={() => setMagnify(!magnify)}>
                  <Plus />
                  {magnify ? 'Sığdır' : 'Büyüt'}
                </button>
                <button className="outline" disabled={busy || !!edit} onClick={() => apply(null)}>
                  <FilePlus />
                  Sayfa ekle
                </button>
              </div>
              <div className="canvas">
                <div
                  className={'pdfPage' + (placing ? ' placing' : '')}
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
                  {!placing &&
                    view.lines.map((l, i) => (
                      <button
                        key={i}
                        className={'hit' + (edit?.ids === l.ids ? ' picked' : '')}
                        disabled={!!edit || busy}
                        title={l.text}
                        aria-label={l.text}
                        style={{
                          left: (l.x / view.width) * 100 + '%',
                          top: ((l.y - l.size * 0.86) / view.height) * 100 + '%',
                          width: (l.width / view.width) * 100 + '%',
                          height: ((l.size * 1.1) / view.height) * 100 + '%',
                        }}
                        onClick={() => select(l)}
                      />
                    ))}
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
