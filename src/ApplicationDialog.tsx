import { useCallback, useLayoutEffect, useState, useMemo, useRef } from 'react'
import { Briefcase } from '@phosphor-icons/react/dist/csr/Briefcase'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { ArrowUp } from '@phosphor-icons/react/dist/csr/ArrowUp'
import { ArrowDown } from '@phosphor-icons/react/dist/csr/ArrowDown'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { application, design, differences, included, matchPosting, synchronize } from './applications'
import { entryVisible, hasContent, stylesFor, type CV, type Job, type Template } from './model'
import { Paper, WIDTH, HEIGHT } from './Paper'
import './applications.css'

function Example({
  cv,
  side,
  template,
  setTemplate,
  keep,
}: {
  cv: CV
  side: string
  template: Template
  setTemplate: (t: Template) => void
  keep: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const [pages, setPages] = useState('')
  const data = useMemo(() => design(cv, template, keep), [cv, template, keep])
  const count = useCallback((n: number, bad: boolean) => setPages(bad ? 'Taşma var' : n + ' sayfa'), [])
  useLayoutEffect(() => {
    const el = ref.current!
    function resize() {
      if (el.clientWidth && el.clientHeight)
        setScale(Math.max(0.1, Math.min((el.clientWidth - 24) / WIDTH, (el.clientHeight - 28) / HEIGHT)))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    window.addEventListener('resize', resize)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [])
  return (
    <section className="app-example">
      <div className="row between">
        <select
          aria-label={side + ' önizleme'}
          value={template}
          onChange={(e) => setTemplate(e.target.value as Template)}
        >
          {stylesFor(cv).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <small>{pages}</small>
      </div>
      <div className="app-paper" ref={ref}>
        <div className="sheets" inert>
          {scale > 0 && <Paper cv={data} onCount={count} pick={() => {}} scale={scale} />}
        </div>
      </div>
    </section>
  )
}
export function Compare({ cv, keep = true }: { cv: CV; keep?: boolean }) {
  const [left, setLeft] = useState(cv.template)
  const [right, setRight] = useState<Template>(cv.template === 'pure' ? 'atlas' : 'pure')
  return (
    <div className="app-compare">
      <Example cv={cv} side="Sol" template={left} setTemplate={setLeft} keep={keep} />
      <Example cv={cv} side="Sağ" template={right} setTemplate={setRight} keep={keep} />
    </div>
  )
}
function toggle<T>(set: Set<T>, key: T) {
  const result = new Set(set)
  if (result.has(key)) result.delete(key)
  else result.add(key)
  return result
}
const date = (timestamp: number) =>
  new Date(timestamp).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })
import { settings, languages } from './preferences'
export function ApplicationDialog({
  cv: initial,
  fromHome = false,
  docs,
  close,
  commit,
  archive,
}: {
  cv: CV
  fromHome?: boolean
  docs: CV[]
  close: () => void
  commit: (docs: CV[], id: string, message: string, review?: boolean) => Promise<void>
  archive?: () => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [cv, setCV] = useState(initial)
  const [tailor, setTailor] = useState(false)
  const [promote, setPromote] = useState(fromHome)
  const app = cv.application
  const source = app ? docs.find((d) => d.id === app.sourceId) : cv
  const [mode, setMode] = useState<'job' | 'sync' | 'freeze'>('job')
  const [records, setRecords] = useState(false)
  const [job, setJob] = useState<Job>(() => ({
    company: app?.company ?? '',
    position: app?.position ?? cv.profile.role,
    language: app?.language ?? languages[settings().language].name,
    posting: app?.posting ?? '',
  }))
  const [keep, setKeep] = useState(true)
  const [sections, setSections] = useState(cv.sections)
  const [selected, select] = useState(() => new Set([cv.template]))
  const [excluded, exclude] = useState(new Set<string>())
  const [keys, setKeys] = useState(new Set<string>())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [visible, setVisible] = useState(false)
  const base = useMemo(() => ({ ...cv, sections: included(sections, excluded) }), [cv, sections, excluded])
  const { results, ranked } = useMemo(() => matchPosting(base, job.posting), [base, job.posting])
  const preview = useMemo(
    () => (promote && job.posting.trim() ? { ...base, sections: ranked } : base),
    [base, promote, ranked, job.posting],
  )
  const review = !!job.posting.trim() && tailor && (!!app || selected.size === 1)
  const rankChanged = ranked.some(
    (s, i) =>
      s.text !== preview.sections[i].text ||
      s.entries.some((e, j) => e.id !== preview.sections[i].entries[j].id),
  )
  const related = useMemo(
    () =>
      source
        ? docs
            .filter(
              (d) =>
                d.application?.sourceId === source.id && !d.application?.sentAt && (!app || d.id === cv.id),
            )
            .map((d) => ({ d, diffs: differences(source, d) }))
        : [],
    [source, docs, app, cv],
  )
  const changed = related.filter((r) => r.diffs.length)
  useLayoutEffect(() => {
    dialog.current!.showModal()
    setVisible(true)
  }, [])
  const exit = () => {
    if (!busy) close()
  }
  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setBusy(false)
      setError(e instanceof Error ? e.message : 'Değişiklikler kaydedilemedi.')
    }
  }
  function finish() {
    if (mode === 'freeze' && archive) return run(archive)
    if (mode === 'sync' && source) {
      const next = docs.map((d) => {
        const row = related.find((r) => r.d === d)
        if (!row) return d
        const selected = new Set(row.diffs.filter((f) => keys.has(d.id + '/' + f.key)).map((f) => f.key))
        return selected.size ? synchronize(source, d, selected) : d
      })
      return run(() => commit(next, cv.id, 'Seçilen değişiklikler uygulandı.'))
    }
    if ((!job.posting.trim() && (!job.company.trim() || !job.position.trim())) || !job.language.trim()) {
      setRecords(false)
      setError('İlan metnini yapıştırın veya şirket ve pozisyon girin. Hedef dil seçili olmalı.')
      return
    }
    const clean = {
      company: job.company.trim(),
      position: job.position.trim(),
      language: job.language.trim(),
      posting: job.posting.trim(),
    }
    if (app) {
      const next = { ...preview, updated: Date.now(), application: { ...app, ...clean } }
      return run(() =>
        commit(
          docs.map((d) => (d.id === cv.id ? next : d)),
          cv.id,
          'Başvuru bilgileri kaydedildi.',
          review,
        ),
      )
    }
    const variants = [...selected].map((t) => application(cv, preview, clean, t, keep, selected.size > 1))
    if (variants.length)
      return run(() =>
        commit(
          [...docs, ...variants],
          variants[0].id,
          variants.length + ' başvuru kopyası oluşturuldu.',
          review,
        ),
      )
  }
  function changeJob(name: keyof Job, value: string) {
    setError('')
    setJob({ ...job, [name]: value })
  }
  function move(group: string, index: number, step: number) {
    setSections(
      sections.map((s) => {
        if (s.id !== group) return s
        const entries = [...s.entries]
        entries.splice(index + step, 0, ...entries.splice(index, 1))
        return { ...s, entries }
      }),
    )
  }
  function tab(next: typeof mode) {
    setMode(next)
    setError('')
  }
  const subtitle = app
    ? 'Kaynak · ' + app.sourceTitle + ' · ' + date(app.sourceUpdated)
    : 'Ana CV · ' + (cv.title || 'İsimsiz CV')
  return (
    <dialog
      ref={dialog}
      className="applications"
      aria-label="Başvuru sürümleri"
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
    >
      <header>
        <h2>
          <Briefcase weight="duotone" />
          {fromHome ? 'İlana özel CV' : app ? 'Başvuru ayrıntıları' : 'Başvuru hazırla'}
        </h2>
        {!fromHome && (
          <nav>
            <button aria-pressed={mode === 'job'} onClick={() => tab('job')}>
              {app ? 'Başvuru' : 'Yeni kopya'}
            </button>
            <button aria-pressed={mode === 'sync'} onClick={() => tab('sync')}>
              Güncellemeler{changed.length ? ' · ' + changed.length : ''}
            </button>
            {app && (
              <button aria-pressed={mode === 'freeze'} onClick={() => tab('freeze')}>
                Gönderildi
              </button>
            )}
          </nav>
        )}
        <button className="icon" onClick={exit} disabled={busy} aria-label="Kapat">
          <X />
        </button>
      </header>
      {mode === 'job' ? (
        <div className="app-body">
          <aside>
            {fromHome && (
              <label>
                Ana CV
                <select
                  value={cv.id}
                  onChange={(e) => {
                    const next = docs.find((d) => d.id === e.target.value)!
                    setCV(next)
                    setSections(next.sections)
                    exclude(new Set())
                    select(new Set([next.template]))
                    setRecords(false)
                    if (job.position === cv.profile.role) changeJob('position', next.profile.role)
                  }}
                >
                  {docs
                    .filter((d) => !d.application)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title || 'İsimsiz CV'}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {!fromHome && (
              <div className="app-subtabs">
                <button aria-pressed={!records} onClick={() => setRecords(false)}>
                  İlan
                </button>
                <button aria-pressed={records} onClick={() => setRecords(true)}>
                  Kayıtlar
                </button>
              </div>
            )}
            {records ? (
              <>
                <small>
                  {app
                    ? 'Seçimini kaldırdığınız kayıtlar bu kopyadan çıkarılır.'
                    : 'Yalnız işaretli içerikler kopyaya eklenir. Ana CV değişmez.'}
                </small>
                {sections.filter(hasContent).map((s) => (
                  <section key={s.id} className="app-list">
                    <label>
                      <input
                        type="checkbox"
                        checked={!excluded.has(s.id)}
                        onChange={() => exclude(toggle(excluded, s.id))}
                      />
                      {s.title}
                    </label>
                    {s.entries.map(
                      (e, i) =>
                        entryVisible(e) && (
                          <div key={e.id} className="row">
                            <label>
                              <input
                                type="checkbox"
                                disabled={excluded.has(s.id)}
                                checked={!excluded.has(s.id) && !excluded.has(e.id)}
                                onChange={() => exclude(toggle(excluded, e.id))}
                              />
                              <span>
                                {e.org || e.title || e.text.slice(0, 40)}
                                {e.org && <small>{e.title}</small>}
                              </span>
                            </label>
                            <button
                              className="icon"
                              onClick={() => move(s.id, i, -1)}
                              disabled={i === 0}
                              aria-label="Yukarı taşı"
                            >
                              <ArrowUp />
                            </button>
                            <button
                              className="icon"
                              onClick={() => move(s.id, i, 1)}
                              disabled={i === s.entries.length - 1}
                              aria-label="Aşağı taşı"
                            >
                              <ArrowDown />
                            </button>
                          </div>
                        ),
                    )}
                  </section>
                ))}
              </>
            ) : (
              <>
                <label>
                  İlan metni
                  <textarea
                    rows={5}
                    maxLength={4800}
                    placeholder="İlandaki gereksinimleri buraya yapıştırın."
                    value={job.posting}
                    onChange={(e) => changeJob('posting', e.target.value)}
                  />
                </label>
                {job.posting.trim() && (
                  <>
                    {fromHome && (
                      <label className="job-option">
                        <input
                          type="checkbox"
                          checked={promote}
                          onChange={(e) => setPromote(e.target.checked)}
                        />
                        İlgili deneyimleri öne al
                      </label>
                    )}
                    {window.forma?.chat && (app || selected.size === 1) && (
                      <label className="job-option">
                        <input
                          type="checkbox"
                          checked={tailor}
                          onChange={(e) => setTailor(e.target.checked)}
                        />
                        ChatGPT ile metni de uyarla
                      </label>
                    )}
                    <small>
                      {review
                        ? 'Sonraki adımda talimatı inceleyin. CV ve ilan yalnızca Gönder ile paylaşılır.'
                        : 'Eşleştirme bu cihazda yapılır. Ana CV korunur.'}
                    </small>
                  </>
                )}
                <label>
                  Şirket
                  <input
                    placeholder={job.posting.trim() ? 'İsteğe bağlı' : 'Şirket adı'}
                    maxLength={80}
                    value={job.company}
                    onChange={(e) => changeJob('company', e.target.value)}
                  />
                </label>
                <label>
                  Pozisyon
                  <input
                    maxLength={90}
                    value={job.position}
                    onChange={(e) => changeJob('position', e.target.value)}
                  />
                </label>
                <label>
                  Hedef dil
                  <input
                    list="app-languages"
                    maxLength={36}
                    value={job.language}
                    onChange={(e) => changeJob('language', e.target.value)}
                  />
                </label>
                <datalist id="app-languages">
                  {['Türkçe', 'İngilizce', 'Azerbaycanca', 'Almanca', 'Fransızca'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </datalist>
                {results.length > 0 && (
                  <section className="app-evidence">
                    <h3>CV’deki karşılıklar</h3>
                    <small>
                      Yerel kelime eşleşmeleri. Deneyim süresini ve yeterliliği kendiniz kontrol edin.
                    </small>
                    {rankChanged && !fromHome && (
                      <button
                        className="link"
                        onClick={() => {
                          setSections(
                            sections.map((s) => {
                              const rankedGroup = ranked.find((r) => r.id === s.id)
                              return rankedGroup
                                ? {
                                    ...s,
                                    text: rankedGroup.text,
                                    entries: [
                                      ...rankedGroup.entries,
                                      ...s.entries.filter((e) => excluded.has(e.id)),
                                    ],
                                  }
                                : s
                            }),
                          )
                          setRecords(true)
                        }}
                      >
                        İlgili kayıtları öne al
                      </button>
                    )}
                    {results.map((r, i) => (
                      <div key={i}>
                        <b>{r.requirement}</b>
                        {r.evidence && (
                          <span>
                            <Check />
                            {r.evidence}
                          </span>
                        )}
                        {!!r.missing.length && (
                          <small>“{r.missing.join(', ')}” için deneyiminiz var mı?</small>
                        )}
                      </div>
                    ))}
                  </section>
                )}
              </>
            )}
          </aside>
          <div className="app-right">
            {visible &&
              (fromHome ? (
                <div className="app-compare job-single">
                  <Example
                    cv={preview}
                    side="Şablon"
                    template={[...selected][0]}
                    setTemplate={(t) => select(new Set([t]))}
                    keep={keep}
                  />
                </div>
              ) : (
                <Compare cv={preview} keep={keep} />
              ))}
            {fromHome ? null : !app ? (
              <section className="app-options">
                <div className="row between">
                  <b>Oluşturulacak şablonlar · {selected.size}</b>
                  <label>
                    <input type="checkbox" checked={keep} onChange={() => setKeep(!keep)} />
                    Renk, font ve fotoğraf tercihini koru
                  </label>
                </div>
                <div className="app-chips">
                  {stylesFor(cv).map((t) => (
                    <button
                      key={t.id}
                      aria-pressed={selected.has(t.id)}
                      onClick={() => select(toggle(selected, t.id))}
                    >
                      {selected.has(t.id) && <Check weight="bold" />}
                      {t.name}
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <small>Önizlemeler tasarımı değiştirmez. Tasarımı ana editörde düzenleyebilirsiniz.</small>
            )}
          </div>
        </div>
      ) : mode === 'sync' ? (
        <section className="app-sync">
          <h3>{source ? 'Ana CV’deki değişiklikler' : 'Ana CV artık bu cihazda yok'}</h3>
          <p className="hint">
            {!source
              ? 'Bu kopyayı bağımsız olarak kullanmaya devam edebilirsiniz.'
              : changed.length
                ? 'Güncellenecek alanları ayrı ayrı seçin. Kopyaya özel düzenlemeler ve gönderilmiş sürümler korunur.'
                : 'Açık başvurular için bekleyen içerik değişikliği yok.'}
          </p>
          {changed.map(({ d, diffs }) => (
            <article key={d.id}>
              <h3>{d.title}</h3>
              {diffs.map((f) => {
                const key = d.id + '/' + f.key
                return (
                  <label key={key} className={f.conflict ? 'app-conflict' : ''}>
                    <input
                      type="checkbox"
                      checked={keys.has(key)}
                      disabled={f.conflict}
                      onChange={() => setKeys(toggle(keys, key))}
                    />
                    <span>
                      <b>{f.label}</b>
                      {f.conflict && <small>Kopyaya özel · korunacak</small>}
                    </span>
                    {[f.current, f.incoming].map((v, i) => (
                      <span key={i}>
                        <small>{i ? 'Ana CV' : 'Başvuru'}</small>
                        {f.photo && v ? (
                          <img src={v} alt={i ? 'Yeni fotoğraf' : 'Mevcut fotoğraf'} />
                        ) : (
                          v || 'Boş'
                        )}
                      </span>
                    ))}
                  </label>
                )
              })}
            </article>
          ))}
        </section>
      ) : (
        <section className="app-freeze">
          <Briefcase weight="duotone" />
          <h2>
            {app?.company} · {app?.position}
          </h2>
          <p>
            Mevcut sürüm ve PDF bu cihazda sabitlenecek. Ana CV’deki değişiklikler bu başvuruya
            aktarılmayacak. Daha sonra düzenlemek için bağımsız bir kopya oluşturabilirsiniz.
          </p>
          <label>
            <input type="checkbox" checked={confirm} onChange={() => setConfirm(!confirm)} />
            Bu sürümü gönderildi olarak işaretle
          </label>
          <small>
            Forma CV işverene e-posta veya dosya göndermez. Yalnızca kaydedilmiş başvuru sürümü sabitlenir.
          </small>
        </section>
      )}
      <footer>
        <span role={error ? 'alert' : undefined}>{error || subtitle}</span>
        <button className="outline" disabled={busy} onClick={exit}>
          Vazgeç
        </button>
        <button
          className="primary"
          disabled={
            busy ||
            (fromHome && !job.posting.trim()) ||
            (mode === 'job' && !selected.size) ||
            (mode === 'sync' && !keys.size) ||
            (mode === 'freeze' && !confirm)
          }
          onClick={finish}
        >
          <Check />
          {busy
            ? 'Kaydediliyor…'
            : mode === 'sync'
              ? 'Seçilenleri güncelle'
              : mode === 'freeze'
                ? 'PDF’yi sabitle'
                : review
                  ? app
                    ? 'Kaydet ve talimatı incele'
                    : 'Kopya oluştur ve talimatı incele'
                  : app
                    ? 'Başvuruyu kaydet'
                    : fromHome
                      ? 'Başvuru kopyası oluştur'
                      : selected.size + ' kopya oluştur'}
        </button>
      </footer>
    </dialog>
  )
}
