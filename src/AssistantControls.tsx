import { useRef, useState } from 'react'
import { X } from '@phosphor-icons/react/dist/csr/X'
import type { Preferences, Version } from './memory'
import type { outgoing } from './aiReview'

type Props = {
  panel: 'data' | 'versions'
  close: () => void
  prefs: Preferences
  update: (prefs: Preferences) => void
  busy: boolean
  frozen: boolean
  terms: string
  changeTerms: (v: string) => void
  request?: ReturnType<typeof outgoing>
  entries: Version[]
  restore: (v: Version) => void
  remove: (v: Version) => void
  notice: string
  rows?: { key: string; text: string }[]
  protectedIds: string[]
  protect: (keys: string[]) => void
}
export function AssistantControls({
  panel,
  close,
  prefs,
  update,
  busy,
  frozen,
  terms,
  changeTerms,
  request,
  entries,
  restore,
  remove,
  notice,
  rows,
  protectedIds,
  protect,
}: Props) {
  const details = useRef<HTMLElement>(null)
  const [limit, setLimit] = useState(12)
  function toggle(key: keyof Preferences, label: string, off = false) {
    return (
      <label className="ai-check">
        <input
          type="checkbox"
          checked={!off && prefs[key]}
          disabled={busy || off || frozen}
          onChange={(e) => update({ ...prefs, [key]: e.target.checked })}
        />
        {label}
      </label>
    )
  }
  return (
    <aside className="ai-controls" aria-label={panel === 'data' ? 'Paylaşım ayarları' : 'Belge sürümleri'}>
      <header className="row between">
        <h3>{panel === 'data' ? 'Gönderilecekler' : 'Belge sürümleri'}</h3>
        {panel === 'data' && request && (
          <button
            className="link end"
            onClick={() => {
              details.current?.focus()
              details.current?.scrollIntoView({ block: 'start' })
            }}
          >
            İçeriği incele
          </button>
        )}
        <button className="icon" title="Önizlemeye dön" onClick={close}>
          <X />
        </button>
      </header>
      <div className="ai-options">
        {notice && <p role="status">{notice}</p>}
        {panel === 'versions' ? (
          <>
            <p>
              Uygulamadan hemen önceki belgeyi ayrı bir kopya olarak açabilirsiniz. Sohbeti silseniz de
              buradaki sürümler kalır.
            </p>
            {!entries.length && <p>Henüz kayıtlı sürüm yok.</p>}
            {entries.slice(0, limit).map((v) => (
              <article key={v.id}>
                <b>{v.label}</b>
                <small>
                  {new Date(v.time).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'medium' })}
                </small>
                <div className="row between">
                  <button className="outline" disabled={busy || frozen} onClick={() => restore(v)}>
                    {rows ? 'PDF kopyası kaydet' : 'Kopya olarak aç'}
                  </button>
                  <button className="link" disabled={busy} onClick={() => remove(v)}>
                    Sürümü sil
                  </button>
                </div>
              </article>
            ))}
            {entries.length > limit && (
              <button className="link" onClick={() => setLimit(limit + 12)}>
                Daha eski sürümler
              </button>
            )}
          </>
        ) : (
          <>
            <article>
              <h4>Paylaşım</h4>
              {toggle('mask', 'Kişisel bilgileri gizle')}
              {prefs.mask && (
                <>
                  <small>
                    {rows
                      ? 'PDF’de e-posta, telefon ve web adresleri aranır. Adları ve diğer özel bilgileri aşağıya ekleyin.'
                      : 'Profildeki ad ve iletişim bilgileri, bağlantılar ve telefonlar maskelenir.'}{' '}
                    Geçmiş gönderilmez. Göndermeden önce aşağıdaki metni kontrol edin.
                  </small>
                  <textarea
                    aria-label="Ek gizli ifadeler"
                    placeholder="Her satıra bir ifade · Bu oturum için"
                    value={terms}
                    disabled={busy || frozen}
                    maxLength={1000}
                    onChange={(e) => changeTerms(e.target.value)}
                  />
                </>
              )}
              {toggle('shareHistory', 'Aynı alandaki son 6 kaydı paylaş', prefs.mask)}
              <small>
                Fotoğraf ve PDF dosyası gönderilmez. GitHub projelerinde ayrı seçim ve paylaşım izni
                kullanılır.
              </small>
            </article>
            <article>
              <h4>Değişiklik kilitleri</h4>
              <div className="ai-locks">
                {toggle('date', rows ? 'Sayısal tarihler' : 'Tarihler')}
                {toggle('numbers', 'Sayısal sonuçlar')}
                {!rows && toggle('org', 'Kurumlar')}
                {!rows && toggle('role', 'Unvanlar')}
              </div>
              {rows && (
                <details>
                  <summary>Kurum, unvan veya başka bir satırı kilitle</summary>
                  <small>PDF’de korunacak satırları bu oturum için işaretleyin.</small>
                  {rows.map(({ key, text }) => (
                    <label key={key} className="ai-check">
                      <input
                        type="checkbox"
                        checked={protectedIds.includes(key)}
                        disabled={busy || frozen}
                        onChange={(e) =>
                          protect(
                            e.target.checked ? [...protectedIds, key] : protectedIds.filter((k) => k !== key),
                          )
                        }
                      />
                      {text}
                    </label>
                  ))}
                </details>
              )}
              <small>Kilitler paylaşımı engellemez. Kilitli değişiklikler uygulanmaz.</small>
            </article>
            <article>
              <h4>Bu cihazda · Bu belge ve hesap</h4>
              {toggle('logging', 'Sohbet ve değişiklik geçmişini kaydet')}
              {toggle('snapshots', 'Onaydan önce belge sürümü sakla')}
              <small>
                Ayarları kapatmak eski kayıtları silmez. Sürüm, fotoğraf dâhil belgenin tamamını içerir.
                Maskeleme yalnızca gönderimi etkiler.
              </small>
            </article>
            {request ? (
              <article className="ai-payload" ref={details} tabIndex={-1}>
                <h4>OpenAI ile paylaşılacak içerik</h4>
                <b>Talimat</b>
                <pre>{request.prompt || 'Henüz talimat yok.'}</pre>
                <b>Seçili alan</b>
                <SharedFields context={request.context} />
                <details>
                  <summary>Tam alan verisi</summary>
                  <pre>{JSON.stringify(request.context, null, 2)}</pre>
                </details>
                <b>Geçmiş · {request.history.length} kayıt</b>
                {request.history.map((item, i) => (
                  <pre key={i}>
                    {item.role === 'user' ? 'Sen' : 'Asistan'} · {item.text}
                  </pre>
                ))}
              </article>
            ) : (
              <small>Önizleme için geçerli bir alan seçin. GitHub projeleri ayrı pencerede incelenir.</small>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
function SharedFields({ context }: { context: unknown }) {
  // Render only from the actual (possibly masked) outgoing payload.
  type Section = {
    title: string
    text?: string
    entries: { title: string; org: string; date: string; text: string }[]
  }
  const { profile, design, lines, sections, section } = context as {
    profile?: Record<string, string>
    design?: { template: string; color: string; density: number }
    lines?: { index: number; text: string }[]
    sections?: Section[]
    section?: Section
  }
  return (
    <div className="ai-fields">
      {profile && <p>{Object.values(profile).filter(Boolean).join(' · ') || 'Kişisel bilgiler boş'}</p>}
      {design && (
        <p>
          Tasarım · {design.template} · {design.color || 'Varsayılan renk'} · %
          {Math.round(design.density * 100)}
        </p>
      )}
      {lines?.map((l) => (
        <p key={l.index}>
          {l.index + 1} · {l.text}
        </p>
      ))}
      {(sections || (section ? [section] : [])).map((s, i) => (
        <div key={i}>
          <b>{s.title}</b>
          {s.text && <p>{s.text}</p>}
          {s.entries.map((e, index) => (
            <p key={index}>
              {[e.title, e.org, e.date].filter(Boolean).join(' · ')}
              {'\n'}
              {e.text}
            </p>
          ))}
        </div>
      ))}
    </div>
  )
}
