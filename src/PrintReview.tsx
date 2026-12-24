import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { ArrowRight } from '@phosphor-icons/react/dist/csr/ArrowRight'
import { CheckCircle } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { WarningCircle } from '@phosphor-icons/react/dist/csr/WarningCircle'
import { DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple'
import { CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft'
import { CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight'
import { Paper } from './Paper'
import { fieldValue, changeField } from './InlineEditor'
import { templates, type CV } from './model'
import type { Address, Proof } from './preflight'
import { checkOutput, runWorker } from './printCheck'
import './printReview.css'

function PdfPage({ proof, index, label }: { proof: Proof; index: number; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [message, setMessage] = useState('Sayfa açılıyor…')
  const missing = index >= proof.report.text.length
  useLayoutEffect(() => {
    if (missing) return
    const task = new AbortController()
    setMessage('Sayfa açılıyor…')
    runWorker<ImageData>({ bytes: proof.bytes, page: index }, task.signal)
      .then((image) => {
        const c = canvas.current
        if (!c || task.signal.aborted) return
        c.width = image.width
        c.height = image.height
        c.getContext('2d')!.putImageData(image, 0, 0)
        setMessage('')
      })
      .catch(() => {
        if (!task.signal.aborted) setMessage('Sayfa gösterilemedi.')
      })
    return () => task.abort()
  }, [proof, index, missing])
  return (
    <figure>
      <figcaption>
        {label} · {proof.report.text.length} sayfa
      </figcaption>
      {missing ? (
        <p>Bu sürümde bu sayfa yok.</p>
      ) : (
        <>
          {message && <p>{message}</p>}
          <canvas hidden={!!message} ref={canvas} aria-label={label + ' PDF sayfası'} />
        </>
      )}
    </figure>
  )
}

type Props = {
  proof: Proof
  busy: boolean
  close: () => void
  save: () => Promise<void>
  go: (at: Address) => void
  apply: (result: Proof) => void
}
export default function PrintReview({ proof, busy, close, save, go, apply }: Props) {
  const { cv, report } = proof
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<'visual' | 'plain'>('visual')
  const [zoom, setZoom] = useState(false)
  const [trial, setTrial] = useState<CV>()
  const [after, setAfter] = useState<Proof>()
  const [message, setMessage] = useState('')
  const [short, setShort] = useState<{ at: Address; value: string }>()
  const root = useRef<HTMLDivElement>(null)
  const overflow = useRef(false)
  const count = useCallback((_: number, bad: boolean) => {
    overflow.current = bad
  }, [])
  const active = after ?? proof
  const blocked = active.report.findings.filter((f) => f.block).length
  const n = Math.max(report.text.length, after?.report.text.length ?? 0)
  const current = Math.min(index, n - 1)
  const template = (c: CV) => templates.find((t) => t.id === c.template)!.name
  const waiting = !!trial && !after && !message
  const editing = !!trial || !!short
  const canTighten = !cv.compact && !trial?.compact
  const pick = report.findings.find((f) => ['overflow', 'split-entry', 'orphan'].includes(f.code))
  const long = cv.sections
    .flatMap((s) => [
      { at: { section: s.id, field: 'text' }, text: s.text },
      ...s.entries.map((e) => ({ at: { section: s.id, field: 'text', entry: e.id }, text: e.text })),
    ])
    .filter((i) => i.text.trim())
    .sort((a, b) => b.text.length - a.text.length)
  const target =
    pick?.at.field === 'text' && fieldValue(cv, pick.at)
      ? pick.at
      : (long.find((i) => i.at.section === pick?.at.section)?.at ?? long[0]?.at)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (!trial || !root.current) return
    const controller = new AbortController()
    const el = root.current
    void checkOutput(trial, el, overflow.current, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setAfter(result)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setMessage(e.message)
      })
    return () => controller.abort()
  }, [trial])
  function compare(next?: CV) {
    setAfter(undefined)
    setTrial(next)
    setShort(undefined)
    setMessage('')
    setMode('visual')
    setZoom(false)
  }
  function shorten() {
    if (!target) return
    setShort({ at: target, value: fieldValue(cv, target) })
  }
  const templateLabel =
    trial?.sections !== cv.sections
      ? 'Kısaltılmış'
      : trial?.template === 'pure' && cv.template !== 'pure'
        ? 'Yalın'
        : 'Dar aralık'
  const countLabel = (p: Proof) => p.report.findings.filter((f) => !f.block).length + ' uyarı'
  return (
    <>
      {trial && (
        <div className="trial-render" aria-hidden="true" ref={root}>
          <Paper cv={trial} scale={1} onCount={count} pick={() => {}} />
        </div>
      )}
      <dialog
        className="print-review"
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault()
          if (!busy) close()
        }}
      >
        <header>
          <h2>PDF kontrolü</h2>
          <span>
            {template(cv)} · {report.text.length} sayfa
          </span>
          <button className="icon end" aria-label="Kapat" disabled={busy} onClick={close}>
            <X />
          </button>
        </header>
        <div className="check-body">
          <section className="findings">
            <div className="check-summary" data-blocked={!!blocked}>
              {blocked ? <WarningCircle weight="fill" /> : <CheckCircle weight="fill" />}
              <div>
                <h3>{blocked ? blocked + ' engel var' : after ? 'Alternatif hazır' : 'PDF oluşturuldu'}</h3>
                <p>
                  {active.report.checked} metin alanı · {active.report.links} doğrulanmış bağlantı
                </p>
              </div>
            </div>
            <div className="check-actions">
              <h3>{editing ? 'Alternatifi incele' : 'Düzeni karşılaştır'}</h3>
              {!editing && (
                <div className="row">
                  {canTighten && (
                    <button className="outline" onClick={() => compare({ ...cv, compact: true })}>
                      Aralığı daralt
                    </button>
                  )}
                  {cv.template !== 'pure' && (
                    <button className="outline" onClick={() => compare({ ...cv, template: 'pure' })}>
                      Yalın’ı dene
                    </button>
                  )}
                </div>
              )}
              {waiting && <p role="status">Yeni PDF kontrol ediliyor…</p>}
              {after && (
                <p>
                  {templateLabel} · {report.text.length} → {after.report.text.length} sayfa ·{' '}
                  {countLabel(proof)} → {countLabel(after)}
                </p>
              )}
              {(pick || report.text.length > 1) && target && !short && (cv.compact || after?.cv.compact) && (
                <button className="link" onClick={shorten}>
                  Metni kendim kısaltayım
                </button>
              )}
              {short && (
                <>
                  <label>
                    Önerilen düzenleme
                    <textarea
                      rows={5}
                      value={short.value}
                      onChange={(e) => setShort({ ...short, value: e.target.value })}
                    />
                  </label>
                  <button
                    className="outline"
                    disabled={!short.value.trim() || short.value.length >= fieldValue(cv, short.at).length}
                    onClick={() =>
                      compare({ ...active.cv, ...changeField(active.cv, short.at, short.value) })
                    }
                  >
                    Kısaltmayı karşılaştır
                  </button>
                </>
              )}
              {editing && (
                <button className="link" onClick={() => compare()}>
                  İlk sürüme dön
                </button>
              )}
            </div>
            {message && (
              <p className="notice" role="alert">
                {message}
              </p>
            )}
            <h3 className="finding-count">Kontrol sonuçları · {countLabel(active)}</h3>
            {!active.report.findings.length && <p>Uygulanan kontrollerde sorun bulunmadı.</p>}
            {active.report.findings.map((f, i) => (
              <div className="finding" key={i} data-code={f.code} data-blocked={f.block}>
                <button className="finding-page" onClick={() => setIndex(f.page)}>
                  {f.block ? 'Engel' : 'Uyarı'} · Sayfa {f.page + 1}
                </button>
                <button
                  className="finding-go"
                  disabled={busy}
                  onClick={() => go(f.at)}
                  title="İlgili alanı düzenle"
                >
                  <strong>{f.title}</strong>
                  <ArrowRight />
                  <span>{f.detail}</span>
                </button>
              </div>
            ))}
            <p className="local-note">
              Bağlantıların hedefi ve tıklama alanı dosya içinde kontrol edilir. Adresler ziyaret edilmez.
              Başvuru sistemlerinin metin okuma sırası değişebilir.
            </p>
          </section>
          <section className="proof-area">
            <div className="proof-tools">
              <div className="proof-tabs">
                <button aria-pressed={mode === 'visual'} onClick={() => setMode('visual')}>
                  PDF
                </button>
                <button aria-pressed={mode === 'plain'} onClick={() => setMode('plain')}>
                  Düz metin
                </button>
              </div>
              {mode === 'visual' && (
                <button className="link" onClick={() => setZoom(!zoom)}>
                  {zoom ? 'Sığdır' : 'Büyüt'}
                </button>
              )}
              <div className="row end">
                <button
                  className="icon"
                  aria-label="Önceki sayfa"
                  disabled={current <= 0}
                  onClick={() => setIndex(current - 1)}
                >
                  <CaretLeft />
                </button>
                {current + 1} / {n}
                <button
                  className="icon"
                  aria-label="Sonraki sayfa"
                  disabled={current >= n - 1}
                  onClick={() => setIndex(current + 1)}
                >
                  <CaretRight />
                </button>
              </div>
            </div>
            <div
              className={
                'proof-pages' + (after ? ' comparing' : '') + (zoom && mode === 'visual' ? ' enlarged' : '')
              }
              key={current + mode}
            >
              {[proof, ...(after ? [after] : [])].map((p, i) => {
                const label = i ? templateLabel : after ? 'Önce' : template(cv)
                return mode === 'visual' ? (
                  <PdfPage proof={p} index={current} label={label} key={i} />
                ) : (
                  <div className="plain-output" key={i}>
                    <strong>{label} · PDF’den okunan metin</strong>
                    <pre>{p.report.text[current] || 'Bu sayfada okunabilir metin yok.'}</pre>
                  </div>
                )
              })}
            </div>
          </section>
        </div>
        <footer>
          <p>
            {editing
              ? 'Onaylayana kadar CV’niz değişmez.'
              : blocked
                ? 'Kaydetmeden önce engelleri giderin.'
                : report.findings.length
                  ? 'Uyarılar indirmeyi engellemez.'
                  : 'Kontrol edilen kopya kaydedilecek.'}
          </p>
          <button className="outline end" disabled={busy} onClick={close}>
            Editöre dön
          </button>
          {editing ? (
            <button
              className="primary"
              disabled={!!blocked || !after || !!short}
              onClick={() => after && apply(after)}
            >
              Düzeni uygula
            </button>
          ) : (
            <button
              className="primary"
              disabled={busy || !!blocked}
              onClick={() => {
                setMessage('')
                void save().catch((e) => setMessage(e.message))
              }}
            >
              <DownloadSimple />
              Kontrol edilen PDF’yi kaydet
            </button>
          )}
        </footer>
      </dialog>
    </>
  )
}
