import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Sparkle } from '@phosphor-icons/react/dist/csr/Sparkle'
import { ArrowUp } from '@phosphor-icons/react/dist/csr/ArrowUp'
import { ArrowUpRight } from '@phosphor-icons/react/dist/csr/ArrowUpRight'
import { Check } from '@phosphor-icons/react/dist/csr/Check'
import { X } from '@phosphor-icons/react/dist/csr/X'
import { GithubLogo } from '@phosphor-icons/react/dist/csr/GithubLogo'
import { ProjectPicker } from './ProjectPicker'
import { findProjects, githubSource, projectTitle, layoutProjects, projectCV, type Project } from './projects'
import { Paper, WIDTH, HEIGHT } from './Paper'
import { uid, type CV } from './model'
import {
  contextHistory,
  cvDiff,
  pdfDiff,
  thread,
  type RecordItem,
  type ChangeRef,
  type Difference,
} from './memory'
import type { Line, Preview } from './pdf'
import { cvContext, pdfContext, proposeCV, proposePDF, parseReply } from './changes'
import './assistant.css'

type Account = { key: string; label: string; connected: boolean; enabled: boolean; welcome: boolean }
type Status = { active: string | null; accounts: Account[] }
type Model = { slug: string; name: string }
type Source =
  | { mode: 'cv'; cv: CV; apply: (value: CV, ref: ChangeRef) => void }
  | {
      mode: 'pdf'
      view: Preview
      edit?: Line
      page: number
      bytes: Uint8Array
      document: string
      visited: (account: string) => void
      apply: (value: Uint8Array, ref: ChangeRef) => Promise<void>
    }
type Proposal = ({ cv: CV } | { view: Preview; bytes: Uint8Array; diff: Difference[] }) & { notes: string[] }
class WorkspaceDenied extends Error {}
async function chat<T>(action: string, args?: unknown) {
  const result = await window.forma!.chat(action, args)
  if (result.workspaceDenied) throw new WorkspaceDenied(result.error)
  if (result.error) throw Error(result.error)
  return result.value as T
}
export function Assistant(props: Source) {
  const [open, setOpen] = useState(false)
  if (!window.forma?.chat) return null
  return (
    <>
      <button title="ChatGPT ile düzenle" className="ai-trigger" onClick={() => setOpen(true)}>
        <Sparkle weight="fill" />
        ChatGPT
      </button>
      {open && createPortal(<AssistantDialog doc={props} dismiss={() => setOpen(false)} />, document.body)}
    </>
  )
}
function ImagePreview({ view }: { view: Preview }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    ref.current!.getContext('2d')!.putImageData(view.image, 0, 0)
  }, [view])
  return <canvas ref={ref} width={view.image.width} height={view.image.height} aria-label="PDF önizlemesi" />
}
function AssistantDialog({ doc, dismiss }: { doc: Source; dismiss: () => void }) {
  const modal = useRef<HTMLDialogElement>(null),
    area = useRef<HTMLDivElement>(null),
    conversation = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null)
  const [scale, setScale] = useState(0),
    [bad, setBad] = useState(false),
    [zoom, setZoom] = useState(false)
  const [status, setStatus] = useState<Status>(),
    [selected, setSelected] = useState('')
  const [models, setModels] = useState<Model[]>([]),
    [model, setModel] = useState('')
  const [busy, setBusy] = useState('status'),
    [error, setError] = useState('')
  const [loginHelp, setLoginHelp] = useState(false)
  const stoppedForHelp = useRef(false)
  const [scope, setScope] = useState(doc.mode === 'cv' ? 'all' : doc.edit ? '0' : 'page')
  const [prompt, setPrompt] = useState(''),
    [history, setHistory] = useState<RecordItem[]>([])
  const [journal, setJournal] = useState(false),
    [memoryError, setMemoryError] = useState('')
  const documentKey = doc.mode === 'cv' ? 'cv:' + doc.cv.id : doc.document
  const [pending, setPending] = useState<Proposal>(),
    [before, setBefore] = useState(false)
  const [github, setGithub] = useState<string>()
  const [draft, setDraft] = useState<Project[]>()
  const projectBox = doc.mode === 'pdf' && !doc.edit && scope === 'page' ? findProjects(doc.view) : undefined
  const target =
    doc.mode === 'cv'
      ? doc.cv.sections.find((s) => projectTitle(s.title) && (scope === 'all' || s.id === scope))
      : undefined
  const projectsAllowed = doc.mode === 'pdf' ? !!projectBox : !!target || scope === 'all'
  const heading =
    projectBox?.heading ||
    target?.title ||
    (doc.mode === 'cv' && doc.cv.sections.some((s) => s.title === 'İş deneyimi')
      ? 'Projeler'
      : 'Personal Projects')
  const canPick = github !== undefined
  const projectAddress = githubSource(prompt)
  const projectPrompt =
    !!projectAddress &&
    (/proje|project|layihə|repo|depo|git\s+ve|incele|içe aktar/i.test(prompt) || !prompt.trim().includes(' '))
  const projectHelp =
    doc.mode === 'pdf'
      ? 'Sayfanın tamamını seçin. Projeler başlığı ve bulunduğu sütun belirlenebilir olmalı.'
      : 'Tüm CV veya Projeler alanını seçin.'
  const account = status?.accounts.find((a) => a.key === status.active)
  const enabled = !!account?.connected && account.enabled && !account.welcome
  const memory = { document: documentKey, account: account?.key || '' }
  const line = doc.mode === 'pdf' ? doc.edit || doc.view.lines[Number(scope)] : undefined
  const scopeKey =
    doc.mode === 'cv'
      ? scope
      : doc.page + '/' + (line ? Math.round(line.x) + '-' + Math.round(line.y) + '-' + line.text : 'page')
  const label =
    doc.mode === 'pdf'
      ? 'Sayfa ' + (doc.page + 1) + (line ? ' · Seçili metin' : '')
      : scope === 'all'
        ? 'Tüm CV'
        : scope === 'design'
          ? 'Tasarım'
          : scope === 'profile'
            ? 'Kişisel bilgiler'
            : doc.cv.sections.find((s) => s.id === scope || s.entries.some((e) => 'entry/' + e.id === scope))
                ?.title || 'CV'
  function record(role: RecordItem['role'], text: string, local = false, diff?: Difference[]): RecordItem {
    return { role, text, local, diff, time: Date.now(), id: uid(), scope: scopeKey, label }
  }
  async function remember(...items: RecordItem[]) {
    if (!memory.account) return
    setHistory((h) => [...h, ...items])
    try {
      await thread(memory, (old) => [...old, ...items])
    } catch {
      setMemoryError('Geçmiş kaydedilemedi. Bu oturumdaki mesajlar geçici.')
    }
  }
  async function clear() {
    if (!confirm('Bu belgenin bu hesaptaki sohbeti ve değişiklik geçmişi silinsin mi? Belgeniz etkilenmez.'))
      return
    try {
      await thread(memory, () => [])
      setHistory([])
      setJournal(false)
      setMemoryError('')
    } catch {
      setMemoryError('Geçmiş silinemedi.')
    }
  }
  const live = useRef(true)
  const onCount = useCallback((_: number, overflow: boolean) => setBad(overflow), [])
  const instruction =
    doc.mode === 'pdf'
      ? 'Metni düzeltin veya sayfaya yeni bir satır ekleyin.'
      : 'Bir bölüm seçin veya tüm CV için talimat yazın.'
  const examples =
    doc.mode === 'pdf'
      ? ['Yazım hatalarını düzelt.', 'Metni İngilizceye çevir.']
      : scope === 'all'
        ? [
            'Özetimi iki cümleye indir.',
            'Tek sütunlu, lacivert bir tasarım seç.',
            'İş deneyimlerimi daha net bir dille yaz.',
          ]
        : scope === 'design'
          ? ['Kurumsal ve fotoğrafsız bir şablon seç.', 'Yazı boyutunu daha kompakt yap.']
          : ['Bu alanı İngilizceye çevir.', 'Yazımı ve noktalama işaretlerini düzelt.']
  function reset() {
    setGithub(undefined)
    setDraft(undefined)
    setJournal(false)
    setPending(undefined)
    setBefore(false)
    setError('')
    setPrompt('')
  }
  function showLoginHelp() {
    setError('')
    setLoginHelp(true)
    if (busy === 'login') {
      stoppedForHelp.current = true
      void chat('stop').catch((e) => setError(e.message))
    }
  }
  async function run(action: string, task: () => Promise<void>) {
    setBusy(action)
    setError('')
    try {
      await task()
    } catch (e) {
      if (live.current) {
        if (e instanceof WorkspaceDenied) setLoginHelp(true)
        if (!stoppedForHelp.current || action !== 'login')
          setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.')
        await chat<Status>('status')
          .then((s) => {
            setStatus(s)
            if (!s.accounts.some((a) => a.connected && a.key === s.active))
              setSelected(s.active || s.accounts.at(-1)?.key || '')
          })
          .catch(() => {})
      }
    } finally {
      if (live.current) setBusy('')
    }
  }
  async function connect(action: string, accountKey = selected) {
    stoppedForHelp.current = false
    setLoginHelp(false)
    await run(action, async () => {
      const state = await chat<Status>(action, action === 'login' ? { key: accountKey || null } : undefined)
      if (!live.current) return
      setLoginHelp(false)
      reset()
      setHistory([])
      setMemoryError('')
      setStatus(state)
      setSelected(state.active || state.accounts.at(-1)?.key || '')
      setModels([])
      setModel('')
      const current = state.accounts.find((x) => x.key === state.active)
      if (current?.enabled && !current.welcome) {
        if (doc.mode === 'pdf') doc.visited(current.key)
        try {
          const saved = await thread({ document: documentKey, account: current.key })
          if (!live.current) return
          setHistory(saved)
          if (doc.mode === 'cv') {
            const last = saved.findLast((m) => m.role === 'user' && !m.local)?.scope
            setScope(
              last &&
                (['profile', 'design', 'all'].includes(last) ||
                  doc.cv.sections.some(
                    (s) => s.id === last || s.entries.some((e) => 'entry/' + e.id === last),
                  ))
                ? last
                : 'all',
            )
          }
        } catch {
          setMemoryError('Geçmiş okunamadı.')
        }
        setBusy('models')
        const list = await chat<Model[]>('models', { key: current.key })
        setModels(list)
        setModel(list[0].slug)
      }
    })
  }
  useLayoutEffect(() => {
    live.current = true
    modal.current!.showModal()
    const el = area.current!
    const observer = new ResizeObserver(() => {
      setScale(Math.max(0.1, Math.min((el.clientWidth - 40) / WIDTH, (el.clientHeight - 40) / HEIGHT)))
    })
    observer.observe(el)
    void connect('status')
    return () => {
      live.current = false
      observer.disconnect()
      void chat('stop').catch(() => {})
    }
  }, [])
  useEffect(() => {
    if (conversation.current) conversation.current.scrollTop = conversation.current.scrollHeight
  }, [history, pending, error, busy, journal])
  async function stageProjects(items: Project[]) {
    const notes = items.map((p) => p.id + (p.private ? ' · Özel' : ''))
    if (doc.mode === 'pdf') {
      if (!projectBox) throw Error('Projeler bölümü güvenle belirlenemedi.')
      const { modify, preview } = await import('./pdf')
      const rows = await layoutProjects(projectBox, items)
      const bytes = await modify(doc.bytes, doc.page, rows, projectBox)
      const view = await preview(bytes, doc.page)
      setPending({
        bytes,
        view,
        notes,
        diff: [
          {
            field: heading,
            before: projectBox.lines.map((l) => l.text).join('\n'),
            after: rows.map((r) => r.text).join('\n'),
          },
        ],
      })
    } else setPending({ cv: projectCV(doc.cv, scope, items, heading), notes })
    setDraft(items)
    await remember(
      ...(prompt.trim() && !history.some((m) => m.local && m.text === prompt.trim())
        ? [record('user', prompt.trim(), true)]
        : []),
      record(
        'assistant',
        items.length + ' proje ve bağlantıları önizlemeye eklendi. Kaydetmeden önce kontrol edin.',
        true,
      ),
    )
    setJournal(false)
    setBefore(false)
    setGithub(undefined)
    setError('')
    setPrompt('')
  }
  function send() {
    if (!account || !enabled || !model || blocked || !prompt.trim()) return
    if (projectPrompt && !pending) {
      if (!projectsAllowed) {
        setError(projectHelp)
        return
      }
      setGithub(projectAddress)
      setError('')
      return
    }
    void run('ask', async () => {
      setJournal(false)
      const message = prompt.trim()
      const current = doc.mode === 'cv' && pending && 'cv' in pending ? pending.cv : undefined
      const context =
        doc.mode === 'cv'
          ? cvContext(current || doc.cv, scope)
          : pdfContext(doc.view, doc.page, scope, doc.edit)
      const raw = await chat<string>('ask', {
        mode: doc.mode,
        key: account.key,
        model,
        context,
        prompt: message,
        history: contextHistory(history, scopeKey),
      })
      if (!live.current) return
      const reply = parseReply(raw)
      if (reply.changes.length) {
        if (doc.mode === 'cv') {
          const result = proposeCV(current || doc.cv, scope, reply.changes)
          setPending({ ...result, notes: [...new Set([...(pending?.notes || []), ...result.notes])] })
        } else {
          const lines = proposePDF(doc.view, scope, reply.changes, doc.edit)
          const { modify, preview } = await import('./pdf')
          const bytes = await modify(doc.bytes, doc.page, lines)
          const view = await preview(bytes, doc.page)
          const notes = lines.map((l) =>
            !l.text.trim()
              ? 'Satır silinecek'
              : (!l.ids.length ? 'Ekle · ' : 'Düzenle · ') + l.text.slice(0, 100),
          )
          setPending({ view, bytes, notes, diff: pdfDiff(doc.view, lines) })
        }
        setBefore(false)
      }
      await remember(
        record('user', message),
        record('assistant', reply.message),
        ...(reply.changes.length ? [record('event', 'Öneri hazırlandı')] : []),
      )
      setPrompt('')
    })
  }
  function accept() {
    if (!pending || busy) return
    void run('apply', async () => {
      const diff = 'cv' in pending ? (doc.mode === 'cv' ? cvDiff(doc.cv, pending.cv) : []) : pending.diff
      const event = record(
        'event',
        doc.mode === 'cv' ? 'Uygulandı' : 'PDF düzenleyicide uygulandı',
        !!draft,
        diff,
      )
      const ref = { ...memory, event }
      if ('cv' in pending && doc.mode === 'cv') {
        doc.apply(pending.cv, ref)
        if (
          !['all', 'profile', 'design'].includes(scope) &&
          !pending.cv.sections.some((s) => s.id === scope || s.entries.some((e) => 'entry/' + e.id === scope))
        )
          setScope('all')
      } else if ('bytes' in pending && doc.mode === 'pdf') {
        await doc.apply(pending.bytes, ref)
        setScope('page')
      }
      await remember(event)
      reset()
    })
  }
  const limited = error.includes('sınırına')
  const usage = (
    <button
      className={limited ? 'primary' : 'link'}
      onClick={() => void chat('usage').catch((e) => setError(e.message))}
    >
      Kullanımı yönet <ArrowUpRight />
    </button>
  )
  const intro = !account?.connected || !account.enabled || account.welcome
  const active = pending && !before ? pending : undefined
  const blocked = limited || !!busy || !!(pending && doc.mode === 'pdf')
  const errorPanel = error && (
    <p role="alert" className="ai-error">
      {error}
    </p>
  )
  const stopping = ['login', 'models', 'ask'].includes(busy)
  const wait = busy && (
    <div className="row between ai-wait" role="status">
      <span>
        {busy === 'login'
          ? 'Tarayıcıda giriş bekleniyor…'
          : busy === 'ask'
            ? 'Yanıt hazırlanıyor…'
            : busy === 'models'
              ? 'Modeller alınıyor…'
              : 'Bağlanıyor…'}
      </span>
      {stopping && (
        <button className="link" onClick={() => void chat('stop')}>
          İptal et
        </button>
      )}
    </div>
  )
  return (
    <dialog
      ref={modal}
      className="assistant"
      aria-label="ChatGPT ile düzenle"
      onCancel={(e) => {
        if (busy === 'apply') e.preventDefault()
        else dismiss()
      }}
    >
      <div className="ai-top">
        <h2>
          <Sparkle weight="fill" />
          ChatGPT ile düzenle
        </h2>
        {account?.connected && (
          <div className="row end">
            <select
              aria-label="ChatGPT hesabı"
              title={account.label}
              value={account.key}
              disabled={!!busy || !!pending || canPick}
              onChange={(e) => connect('login', e.target.value)}
            >
              {status?.accounts.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
              <option value="">Başka hesap veya çalışma alanı</option>
            </select>
            <button className="link" disabled={!!busy || canPick} onClick={() => connect('logout')}>
              Çıkış yap
            </button>
          </div>
        )}
        <button className="icon" title="Asistanı kapat" disabled={busy === 'apply'} onClick={dismiss}>
          <X />
        </button>
      </div>
      <div className="ai-layout">
        <section className="ai-chat">
          {github !== undefined ? (
            <ProjectPicker
              initial={github}
              prompt={prompt}
              heading={heading}
              model={model}
              account={account?.key}
              budget={projectBox ? 130 : 210}
              mode={doc.mode}
              draft={draft}
              chat={chat}
              close={() => setGithub(undefined)}
              preview={stageProjects}
              log={(question, answer) =>
                remember(record('user', question, true), record('assistant', answer, true))
              }
            />
          ) : loginHelp ? (
            <div className="ai-intro ai-login-help">
              <h3>Çalışma alanı ve erişim</h3>
              {errorPanel}
              <p>
                Tarayıcıda <code>3p_delegated_access_policy_denied</code> görüyorsanız seçilen çalışma alanı
                bu bağlantıya izin vermiyor.
              </p>
              <p>
                <strong>Kişisel CV için</strong> kendi hesabınızla giriş yapın. OpenAI çalışma alanı seçimi
                sunarsa <b>Personal / Kişisel</b> seçeneğini kullanın. Bu işlem kişisel planınızı kullanır.
              </p>
              <p>
                <strong>Kurum planı için</strong> yöneticinizin Admin Console altında şu izni incelemesi
                gerekir.
              </p>
              <div className="ai-admin-path">
                External access → All Open Source Software (OSS) → Use ChatGPT plan
              </div>
              <button
                className="link"
                onClick={() => void chat('planHelp').catch((e) => setError(e.message))}
              >
                OpenAI izin kılavuzu <ArrowUpRight />
              </button>
              <button className="outline" disabled={!!busy} onClick={() => connect('login', '')}>
                Başka hesap veya çalışma alanı seç
              </button>
              <button
                className="link"
                disabled={!!busy}
                onClick={() => {
                  setLoginHelp(false)
                  setError('')
                }}
              >
                Geri dön
              </button>
            </div>
          ) : busy === 'login' ? (
            <div className="ai-intro">
              <h3>Tarayıcıda devam edin</h3>
              <p>
                Kendi planınızı kullanmak için varsa kişisel çalışma alanınızı seçin. Kurum planlarında
                yönetici izni gerekebilir.
              </p>
              {wait}
              <button className="outline" onClick={showLoginHelp}>
                Tarayıcıda hata aldım
              </button>
              <small>Bu seçenek bekleyen girişi durdurur ve diğer giriş seçeneklerini gösterir.</small>
            </div>
          ) : intro ? (
            <div className="ai-intro">
              <span className="ai-star">
                <Sparkle weight="fill" size={28} />
              </span>
              <h3>
                {account?.welcome
                  ? 'ChatGPT planınız bağlandı'
                  : account?.connected
                    ? 'Plan izni gerekli'
                    : doc.mode === 'cv'
                      ? 'CV’nizi kendi sözlerinizle düzenleyin'
                      : 'PDF’nizi yazarak düzenleyin'}
              </h3>
              {!account?.connected && (
                <p>
                  {doc.mode === 'cv'
                    ? 'Deneyimlerinizi yeniden yazın, yeni bir bölüm ekleyin veya tasarımı değiştirin.'
                    : 'Seçili satırı veya bu sayfadaki metinleri düzenleyin.'}{' '}
                  Önerileri uygulamadan önce belgede karşılaştırın.
                </p>
              )}
              {account?.connected && !account.enabled && (
                <p>
                  Hesabınızla giriş yaptınız. Düzenleme isteği göndermek için ChatGPT planı kullanımına ayrıca
                  izin verin.
                </p>
              )}
              <p>
                İzin verdiğinizde uygun istekler ChatGPT planınızdaki kullanım hakkından veya izin verdiğiniz
                kredilerden düşer. Limitleri ChatGPT ayarlarından yönetebilirsiniz.
              </p>
              {!account?.connected && !!status?.accounts.length && (
                <label>
                  Hesap
                  <select value={selected} disabled={!!busy} onChange={(e) => setSelected(e.target.value)}>
                    {status.accounts.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                      </option>
                    ))}
                    <option value="">Başka hesap veya çalışma alanı</option>
                  </select>
                </label>
              )}
              {account?.welcome ? (
                <button className="primary" disabled={!!busy} onClick={() => connect('welcome')}>
                  Anladım
                </button>
              ) : status ? (
                <button
                  data-oai-siwc-button=""
                  className="ai-login"
                  disabled={!!busy}
                  onClick={() => connect('login')}
                >
                  ChatGPT ile devam et
                </button>
              ) : (
                !busy && (
                  <button className="outline" onClick={() => connect('status')}>
                    Yeniden dene
                  </button>
                )
              )}
              {wait}
              {errorPanel}
              {!account?.welcome && (
                <>
                  <small>
                    Giriş tarayıcınızda açılır. Kendi planınız için varsa kişisel çalışma alanınızı seçin.
                    Girişte belge içeriği paylaşılmaz.
                  </small>
                  <button className="link" disabled={!!busy} onClick={showLoginHelp}>
                    Çalışma alanı ve giriş yardımı
                  </button>
                </>
              )}
              {usage}
            </div>
          ) : (
            <>
              <div className="ai-select">
                <label>
                  Düzenlenecek alan
                  <select
                    aria-label="Düzenlenecek alan"
                    value={scope}
                    disabled={!!busy || !!pending}
                    onChange={(e) => {
                      setScope(e.target.value)
                      reset()
                    }}
                  >
                    {doc.mode === 'cv' ? (
                      <>
                        <option value="all">Tüm CV</option>
                        <option value="profile">Kişisel bilgiler</option>
                        <option value="design">Yalnızca tasarım</option>
                        {doc.cv.sections.map((s) =>
                          s.entries.length ? (
                            <optgroup key={s.id} label={s.title}>
                              <option value={s.id}>{s.title} · Tümü</option>
                              {s.entries.map((item, i) => (
                                <option key={item.id} value={'entry/' + item.id}>
                                  {[item.org, item.title].filter(Boolean).join(' · ').slice(0, 65) ||
                                    'Kayıt ' + (i + 1)}
                                </option>
                              ))}
                            </optgroup>
                          ) : (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ),
                        )}
                      </>
                    ) : doc.edit ? (
                      <option value="0">Seçili metin</option>
                    ) : (
                      <>
                        <option value="page">Sayfa {doc.page + 1}</option>
                        {doc.view.lines.map((l, i) => (
                          <option key={i} value={i}>
                            {i + 1} · {l.text.slice(0, 50)}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </label>
                <label>
                  Model
                  <select
                    aria-label="Model"
                    value={model}
                    disabled={!!busy || !models.length}
                    onChange={(e) => setModel(e.target.value)}
                  >
                    {models.map((m) => (
                      <option key={m.slug} value={m.slug}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="ai-memory">
                <button aria-pressed={!journal} onClick={() => setJournal(false)}>
                  Sohbet
                </button>
                <button aria-pressed={journal} onClick={() => setJournal(true)}>
                  Değişiklikler
                </button>
                <button className="end" disabled={!!busy || !!pending || !history.length} onClick={clear}>
                  Geçmişi sil
                </button>
              </div>
              {memoryError && (
                <p className="ai-error" role="alert">
                  {memoryError}
                </p>
              )}
              <div className="ai-history" ref={conversation} aria-live="polite">
                {journal && !history.some((m) => m.diff) && (
                  <small>Uygulanan değişiklikler ve geri alma işlemleri burada görünür.</small>
                )}
                {!journal && !history.length && model && (
                  <div className="ai-examples">
                    <h3>Neyi değiştirelim?</h3>
                    <p>{instruction}</p>
                    {examples.map((example) => (
                      <button
                        key={example}
                        disabled={!!busy}
                        onClick={() => {
                          setPrompt(example)
                          input.current?.focus()
                        }}
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                )}
                {history
                  .filter((m) => !journal || m.diff || m.scope === 'save')
                  .map((m) => {
                    const time = new Date(m.time).toLocaleString('tr-TR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })
                    const meta = m.label + ' · ' + time
                    if (m.diff?.length)
                      return (
                        <details className="ai-log" key={m.id}>
                          <summary>
                            {m.text} · {m.diff.length} değişiklik<small>{meta}</small>
                          </summary>
                          {m.diff.map((d, i) => (
                            <section key={i}>
                              <b>{d.field}</b>
                              <small>Önce</small>
                              <p>{d.before || '—'}</p>
                              <small>Sonra</small>
                              <p>{d.after || '—'}</p>
                            </section>
                          ))}
                        </details>
                      )
                    if (m.role === 'event')
                      return (
                        <small className="ai-stamp" key={m.id}>
                          {m.text} · {meta}
                        </small>
                      )
                    return (
                      <p key={m.id} title={meta} className={'ai-' + m.role}>
                        {m.text}
                      </p>
                    )
                  })}
                {pending && (
                  <div className="ai-notes">
                    {pending.notes.map((n, i) => (
                      <div key={i}>{n}</div>
                    ))}
                  </div>
                )}
                {wait}
                {errorPanel}
                {limited && (
                  <button className="link" onClick={() => setError('')}>
                    Sınırı kontrol ettim
                  </button>
                )}
                {!model && !busy && !limited && (
                  <button className="outline" onClick={() => connect('status')}>
                    Modelleri yeniden yükle
                  </button>
                )}
              </div>
              {pending && (
                <div className="ai-accept">
                  {draft && (
                    <button className="link" style={{ marginBottom: 9 }} onClick={() => setGithub('')}>
                      Projeleri düzenle
                    </button>
                  )}
                  {bad && !before && (
                    <p className="ai-error">Bir alan sayfaya sığmıyor. Kısaltmayı deneyin.</p>
                  )}
                  <div className="row between">
                    <button
                      className="subtle"
                      disabled={!!busy}
                      onClick={() => {
                        void remember(record('event', 'Öneriden vazgeçildi', !!draft))
                        reset()
                      }}
                    >
                      Vazgeç
                    </button>
                    <button className="primary" disabled={!!busy || before || bad} onClick={accept}>
                      <Check />
                      Değişiklikleri uygula
                    </button>
                  </div>
                </div>
              )}
              {!pending && !journal && (
                <div className="gh-choose">
                  <button
                    className="link"
                    disabled={!!busy}
                    onClick={() => {
                      if (!projectsAllowed) {
                        setError(projectHelp)
                        return
                      }
                      setGithub(projectAddress)
                      setError('')
                    }}
                  >
                    <GithubLogo weight="fill" />
                    GitHub’dan proje al
                  </button>
                  {projectPrompt && projectsAllowed && <small>Önce proje seçimi</small>}
                </div>
              )}
              {!journal && (!pending || (doc.mode === 'cv' && !draft)) && (
                <div className="ai-compose">
                  <textarea
                    ref={input}
                    aria-label="Talimat"
                    placeholder={pending ? 'Öneriyi nasıl değiştirelim?' : 'Nasıl düzenlememi istersiniz?'}
                    value={prompt}
                    disabled={blocked}
                    maxLength={6000}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault()
                        send()
                      }
                    }}
                  />
                  <button
                    className="primary"
                    aria-label="Gönder"
                    title="Gönder (Ctrl+Enter)"
                    disabled={blocked || !prompt.trim() || !model}
                    onClick={send}
                  >
                    <ArrowUp weight="bold" />
                  </button>
                </div>
              )}
              <div className="ai-foot">
                <small>
                  {journal
                    ? 'Değişen alanların önceki ve sonraki hâlini görmek için bir kaydı açın. Geçmiş yalnızca bu cihazda saklanır.'
                    : projectPrompt && projectsAllowed && !pending
                      ? 'GitHub adresiyle önce herkese açık depolar listelenir. Projeleri seçmeden ChatGPT’ye istek gönderilmez.'
                      : 'Geçmiş bu cihazda saklanır. Gönderince seçili alan, talimat ve aynı alandan son 6 kayıt OpenAI ile paylaşılır. Fotoğraf ve PDF gönderilmez.'}
                </small>
                <div className="row between wrap">
                  <b>ChatGPT planı kullanılıyor</b>
                  {usage}
                </div>
              </div>
            </>
          )}
        </section>
        <section className="ai-preview">
          <div className="row between">
            {pending ? (
              <div className="row tight">
                <button aria-pressed={before} onClick={() => setBefore(true)}>
                  Önce
                </button>
                <button aria-pressed={!before} onClick={() => setBefore(false)}>
                  Öneri
                </button>
              </div>
            ) : (
              <b>{doc.mode === 'cv' ? 'CV önizlemesi' : 'PDF · Sayfa ' + (doc.page + 1)}</b>
            )}
            <button className="link" onClick={() => setZoom(!zoom)}>
              {zoom ? 'Sayfaya sığdır' : 'Yakınlaştır'}
            </button>
          </div>
          <div className={'ai-paper' + (zoom ? ' enlarged' : '')} ref={area}>
            {doc.mode === 'cv' ? (
              scale > 0 && (
                <div className="sheets">
                  <Paper
                    scale={zoom ? Math.max(0.85, scale) : scale}
                    cv={active && 'cv' in active ? active.cv : doc.cv}
                    onCount={onCount}
                    pick={() => {}}
                  />
                </div>
              )
            ) : (
              <ImagePreview view={active && 'view' in active ? active.view : doc.view} />
            )}
          </div>
        </section>
      </div>
    </dialog>
  )
}
