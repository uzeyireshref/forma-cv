import { useEffect, useState } from 'react'
import { Modal } from './Panels'
import { chat, type Status } from './chat'
import { languages, settings, saveSettings, type Settings } from './preferences'

function AccountSettings() {
  const [state, setState] = useState<Status>()
  const [busy, setBusy] = useState('status')
  const [error, fail] = useState('')
  const active = state?.accounts.find((a) => a.key === state.active)
  async function run(action: string, key?: string) {
    setBusy(action)
    fail('')
    try {
      setState(await chat<Status>(action, action === 'login' ? { key: key || null } : undefined))
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Hesap bilgileri okunamadı.')
    } finally {
      setBusy('')
    }
  }
  useEffect(() => {
    void run('status')
  }, [])
  useEffect(
    () => () => {
      if (busy === 'login') void chat('stop').catch(() => {})
    },
    [busy],
  )
  return (
    <section>
      <h3>ChatGPT</h3>
      {busy === 'login' ? (
        <div className="row between">
          <span>Tarayıcıda giriş bekleniyor…</span>
          <button className="link" onClick={() => void chat('stop').catch(() => {})}>
            İptal et
          </button>
        </div>
      ) : active?.connected ? (
        <>
          <div className="row between">
            <select
              aria-label="Etkin ChatGPT hesabı"
              value={active.key}
              disabled={!!busy}
              onChange={(e) => void run('login', e.target.value)}
            >
              {state?.accounts.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
              <option value="">Başka hesap ekle</option>
            </select>
            <button className="link" disabled={!!busy} onClick={() => void run('logout')}>
              Çıkış yap
            </button>
          </div>
          <div className="row between">
            <small>
              {active.enabled
                ? 'AI istekleri ChatGPT planınızın kullanım hakkından veya izin verdiğiniz kredilerden düşer.'
                : 'Düzenleme için plan izni gerekli.'}
            </small>
            {!active.enabled ? (
              <button className="link" disabled={!!busy} onClick={() => void run('login', active.key)}>
                İzin ver
              </button>
            ) : (
              <button className="link" onClick={() => void chat('usage').catch((e) => fail(e.message))}>
                Kullanımı yönet
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="row between">
          <small>{busy ? 'Hesap kontrol ediliyor…' : 'Giriş sırasında CV bilgileri paylaşılmaz.'}</small>
          {state ? (
            <button
              className="outline"
              data-oai-siwc-button=""
              disabled={!!busy}
              onClick={() => void run('login')}
            >
              ChatGPT ile devam et
            </button>
          ) : (
            !busy && (
              <button className="link" onClick={() => void run('status')}>
                Tekrar dene
              </button>
            )
          )}
        </div>
      )}
      {error && <small role="alert">{error}</small>}
    </section>
  )
}
function UpdatePanel({ update }: { update: import('./storage').UpdateState }) {
  const { version, status, isPortable, latest } = update
  const text = {
    idle: 'Yeni sürümler otomatik olarak denetlenir.',
    checking: 'Güncellemeler denetleniyor…',
    downloading: 'Forma CV ' + latest + ' indiriliyor ve doğrulanıyor…',
    current: 'En güncel sürümü kullanıyorsunuz.',
    error: 'Güncelleme tamamlanamadı. Bağlantınızı kontrol edip tekrar deneyin.',
    ready: 'Forma CV ' + latest + ' hazır. Uygulama yeniden başlatılacak.',
    portable: 'Forma CV ' + latest + ' hazır. Yeni dosyayı indirip bu sürümü kapattıktan sonra açın.',
    installing: 'Güncelleme yükleniyor…',
  }
  const apply = status === 'ready' || status === 'portable'
  return (
    <section className="update-panel">
      <h3>
        Forma CV {version}
        {isPortable && ' · Taşınabilir'}
      </h3>
      <small role="status">{text[status]}</small>
      <button
        className={apply ? 'primary' : 'outline'}
        disabled={['checking', 'downloading', 'installing'].includes(status)}
        onClick={() => void window.forma?.update(apply ? 'apply' : 'check')}
      >
        {status === 'ready'
          ? 'Yeniden başlat ve güncelle'
          : status === 'portable'
            ? 'Yeni sürümü indir'
            : 'Güncellemeleri denetle'}
      </button>
    </section>
  )
}

export function SettingsDialog({
  close,
  update,
}: {
  close: () => void
  update?: import('./storage').UpdateState
}) {
  const [config, set] = useState(settings)
  const [error, fail] = useState(false)
  function change(patch: Partial<Settings>) {
    const next = { ...config, ...patch }
    try {
      saveSettings(next)
      set(next)
      fail(false)
    } catch {
      fail(true)
    }
  }
  return (
    <Modal title="Ayarlar" close={close}>
      <div className="settings-panel">
        <section>
          <h3>Yeni belgeler</h3>
          <label>
            CV ve başvuru dili
            <select
              aria-label="CV ve başvuru dili"
              value={config.language}
              onChange={(e) => change({ language: e.target.value as Settings['language'] })}
            >
              {Object.entries(languages).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <small>Yeni CV’lerin bölüm başlıkları ve AI ile oluşturulan içerikler için geçerlidir.</small>
        </section>
        <section>
          <h3>Görünüm</h3>
          <label>
            Uygulama rengi
            <select
              aria-label="Uygulama rengi"
              value={config.theme}
              onChange={(e) => change({ theme: e.target.value as Settings['theme'] })}
            >
              <option value="sea">Turkuaz</option>
              <option value="blue">Lacivert</option>
              <option value="clay">Kiremit</option>
            </select>
          </label>
          <label>
            Belge açılışı
            <select
              aria-label="Belge açılışı"
              value={config.zoom}
              onChange={(e) => change({ zoom: e.target.value as Settings['zoom'] })}
            >
              <option value="page">Sayfaya sığdır</option>
              <option value="width">Genişliğe sığdır</option>
            </select>
          </label>
        </section>
        {window.forma?.chat && <AccountSettings />}
        <section>
          <h3>Bu cihazda kayıt</h3>
          <label>
            Otomatik kayıt
            <select
              aria-label="Otomatik kayıt"
              value={config.delay}
              onChange={(e) => change({ delay: +e.target.value as Settings['delay'] })}
            >
              <option value="0">Anında</option>
              <option value="400">Kısa aralarda</option>
              <option value="1200">Daha seyrek</option>
            </select>
          </label>
          {window.forma?.chat && (
            <>
              {(
                [
                  ['logging', 'AI sohbetlerini sakla'],
                  ['snapshots', 'AI değişikliklerinden önce sürüm kaydet'],
                  ['shareHistory', 'Son mesajları ChatGPT ile paylaş'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="row between">
                  <span>{label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-label={label}
                    aria-checked={config[key]}
                    onClick={() => change({ [key]: !config[key] })}
                  />
                </div>
              ))}
              <small>Belgeye özel sohbet ayarları önceliklidir. Önceden kaydedilen geçmiş silinmez.</small>
            </>
          )}
        </section>
        {update && <UpdatePanel update={update} />}
        {error && <p role="alert">Ayarlar kaydedilemedi. Cihazdaki boş alanı kontrol edin.</p>}
        <div className="row between">
          <small>{!error && 'Tercihler otomatik kaydedilir.'}</small>
          <button className="primary" onClick={close}>
            Bitti
          </button>
        </div>
      </div>
    </Modal>
  )
}
