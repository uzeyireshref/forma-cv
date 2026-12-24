import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react'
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
  checkpoint,
  defaults,
  preferences,
  setPreferences,
  versions,
  readVersion,
  dropVersion,
  type Version,
  type Preferences,
  cvDiff,
  thread,
  type RecordItem,
  type ChangeRef,
  type Difference,
} from './memory'
import { AssistantControls } from './AssistantControls'
import { masker, outgoing, reviewCV, reviewPDF, type Choice } from './aiReview'
import { sameLine } from './pdfIdentity'
import type { Line, Preview } from './pdf'
import { cvContext, pdfContext, proposeCV, proposePDF, parseReply } from './changes'
import { languages, settings } from './preferences'
import { applicationPrompt } from './applications'

import { chat, WorkspaceDenied, type Status } from './chat'
type Model = { slug: string; name: string }
export type Source =
  | {
      mode: 'cv'
      intent?: 'create' | 'job'
      cv: CV
      restore: (value: CV) => void
      apply: (value: CV, ref: ChangeRef) => void
    }
  | {
      mode: 'pdf'
      view: Preview
      edit?: Line
      page: number
      bytes: Uint8Array
      document: string
      visited: (account: string) => void
      lineKeys: string[]
      restore: (bytes: Uint8Array) => Promise<boolean>
      apply: (value: Uint8Array, ref: ChangeRef, changed: Line[]) => Promise<void>
    }
type Proposal = (
  | { cv: CV; raw?: CV }
  | { view: Preview; bytes: Uint8Array; diff: Difference[]; lines?: Line[]; raw?: Line[] }
) & { notes: string[]; choices?: Choice[]; excluded?: number[] }
function ImagePreview({ view }: { view: Preview }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    ref.current!.getContext('2d')!.putImageData(view.image, 0, 0)
  }, [view])
  return <canvas ref={ref} width={view.image.width} height={view.image.height} aria-label="PDF önizlemesi" />
}
export default function AssistantDialog({
  doc,
  dismiss,
}: {
  doc: Source
  dismiss: (hasConversation?: boolean) => void
}) {
  const creating = doc.mode === 'cv' && doc.intent === 'create'
  const targeting = doc.mode === 'cv' && doc.intent === 'job'
  const [language, setLanguage] = useState(
    () => (doc.mode === 'cv' && doc.cv.language) || settings().language,
  )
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
  const [draftId] = useState(() => uid())
  const initialScope =
    doc.mode === 'cv'
      ? 'all'
      : doc.edit
        ? doc.lineKeys[doc.view.lines.findIndex((l) => sameLine(l, doc.edit!))] || draftId
        : 'page'
  const [scope, setScope] = useState(initialScope)
  const [prefs, setPrefs] = useState(defaults)
  const [panel, setPanel] = useState<'data' | 'versions'>()
  const [notice, setNotice] = useState('')
  const [terms, setTerms] = useState('')
  const [entries, setEntries] = useState<Version[]>([])
  const [protectedIds, protect] = useState<string[]>([])
  const [limit, setLimit] = useState(30)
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
    !targeting &&
    !creating &&
    (/proje|project|layihə|repo|depo|git\s+ve|incele|içe aktar/i.test(prompt) || !prompt.trim().includes(' '))
  const projectHelp =
    doc.mode === 'pdf'
      ? 'Sayfanın tamamını seçin. Projeler başlığı ve bulunduğu sütun belirlenebilir olmalı.'
      : 'Tüm CV veya Projeler alanını seçin.'
  const account = status?.accounts.find((a) => a.key === status.active)
  const enabled = !!account?.connected && account.enabled && !account.welcome
  const memory = { document: documentKey, account: account?.key || '' }
  const index = doc.mode === 'pdf' ? doc.lineKeys.indexOf(scope) : -1
  const pdfScope = doc.mode === 'pdf' && doc.edit ? '0' : scope === 'page' ? 'page' : String(index)
  const line = doc.mode === 'pdf' ? doc.edit || doc.view.lines[index] : undefined
  const scopeKey = doc.mode === 'cv' ? scope : doc.page + '/' + scope
  const current = doc.mode === 'cv' && pending && 'cv' in pending ? pending.cv : undefined
  const valid =
    doc.mode === 'cv'
      ? ['all', 'profile', 'design'].includes(scope) ||
        (current || doc.cv).sections.some(
          (s) => s.id === scope || s.entries.some((e) => 'entry/' + e.id === scope),
        )
      : !!line || scope === 'page'
  const mask = masker(doc.mode === 'cv' ? doc.cv : undefined, terms)
  const request =
    enabled && valid && (!projectPrompt || pending)
      ? outgoing(
          doc.mode === 'cv'
            ? { ...cvContext(current || doc.cv, scope), ...(creating ? { creation: language } : {}) }
            : pdfContext(doc.view, doc.page, pdfScope, doc.edit),
          prompt,
          history,
          scopeKey,
          prefs,
          mask,
        )
      : undefined
  const visible = journal ? history.filter((m) => m.diff || m.scope === 'save') : history
  const rows =
    doc.mode === 'pdf'
      ? line
        ? [{ key: scope, text: line.text }]
        : doc.view.lines.map((l, i) => ({ key: doc.lineKeys[i], text: l.text }))
      : undefined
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
    return {
      role,
      text,
      local,
      noContext: prefs.mask,
      diff,
      time: Date.now(),
      id: uid(),
      scope: scopeKey,
      label,
    }
  }
  async function remember(...items: RecordItem[]) {
    if (!memory.account) return
    setHistory((h) => [...h, ...items])
    if (!prefs.logging) return
    try {
      await thread(memory, (old) => [...old, ...items])
    } catch {
      setMemoryError('Geçmiş kaydedilemedi. Bu oturumdaki mesajlar geçici.')
    }
  }
  async function clear() {
    if (
      !confirm(
        'Bu belgenin bu hesaptaki sohbeti ve değişiklik geçmişi silinsin mi? Belge ve kayıtlı sürümler korunur.',
      )
    )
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
  const instruction = creating
    ? 'Adını, hedeflediğin işi ve deneyimlerini anlat. Eksik kalanları birlikte tamamlayalım.'
    : targeting
      ? 'İlan ve hedef dil talimata eklendi. Göndermeden önce metni kontrol et.'
      : doc.mode === 'pdf'
        ? 'Metni düzeltin veya sayfaya yeni bir satır ekleyin.'
        : 'Bir bölüm seçin veya tüm CV için talimat yazın.'
  const examples = creating
    ? ['Bana tek tek sorular sorarak başla.', 'Deneyimlerimi kendi sözlerimle anlatacağım.']
    : targeting
      ? []
      : doc.mode === 'pdf'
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
    setPanel(undefined)
    setNotice('')
    setLimit(30)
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
            if (s.active !== status?.active) {
              reset()
              setHistory([])
              setModel('')
              setEntries([])
              setTerms('')
              protect([])
              setScope(initialScope)
            }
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
      if (targeting && doc.mode === 'cv' && doc.cv.application)
        setPrompt(applicationPrompt(doc.cv.application))
      setHistory([])
      setPrefs(defaults)
      setEntries([])
      setTerms('')
      protect([])
      setScope(initialScope)
      setMemoryError('')
      setStatus(state)
      setSelected(state.active || state.accounts.at(-1)?.key || '')
      setModels([])
      setModel('')
      const current = state.accounts.find((x) => x.key === state.active)
      if (current?.enabled && !current.welcome) {
        if (doc.mode === 'pdf') doc.visited(current.key)
        try {
          const id = { document: documentKey, account: current.key }
          const config = await preferences(id)
          const [saved, list] = await Promise.all([
            config.logging ? thread(id) : Promise.resolve([]),
            versions(id),
          ])
          if (!live.current) return
          setPrefs(config)
          setHistory(saved)
          setEntries(list)
          const last = saved.findLast(
            (m) => m.role === 'user' && !m.local && (doc.mode === 'cv' || m.scope.startsWith(doc.page + '/')),
          )?.scope
          if (!targeting && !creating && last && doc.mode === 'cv') setScope(last)
          else if (last && doc.mode === 'pdf' && !doc.edit) setScope(last.slice(last.indexOf('/') + 1))
        } catch {
          setPrefs({ ...defaults, logging: false, mask: true, shareHistory: false })
          setMemoryError('Geçmiş okunamadı. Ayarları ve gönderilecekleri kontrol edin.')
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
    if (conversation.current && !['prefs', 'preview'].includes(busy))
      conversation.current.scrollTop = conversation.current.scrollHeight
  }, [history, !!pending, error, journal])
  async function changePrefs(next: Preferences) {
    if (busy || pending) return
    await run('prefs', async () => {
      setPrefs(next)
      if (next.logging !== prefs.logging) {
        setHistory(next.logging ? await thread(memory) : [])
        setLimit(30)
      }
      await setPreferences(memory, next).catch(() => {
        setMemoryError('Tercihler bu oturumda geçerli. Cihaza kaydedilemedi.')
      })
    })
  }
  function restore(v: Version) {
    void run('restore', async () => {
      const original = await readVersion(memory, v)
      if (original?.mode === 'pdf' && doc.mode === 'pdf') {
        const saved = await doc.restore(new Uint8Array(await original.data.arrayBuffer()))
        setNotice(saved ? 'PDF kopyası kaydedildi.' : '')
      } else if (original?.mode === 'cv' && doc.mode === 'cv') {
        doc.restore(original.cv)
        dismiss()
      } else throw Error('Bu sürüm bulunamadı.')
    })
  }
  function removeVersion(v: Version) {
    if (!confirm('Bu sürüm silinsin mi? Belge ve sohbet korunur.')) return
    void run('version', async () => {
      await dropVersion(memory, v)
      setEntries((old) => old.filter((item) => item.id !== v.id))
      setNotice('')
    })
  }
  async function preparePDF(raw: Line[], excluded: number[] = []) {
    if (doc.mode !== 'pdf') return
    const protectedRows = doc.view.lines.filter((_, i) => protectedIds.includes(doc.lineKeys[i]))
    const result = reviewPDF(doc.view, raw, prefs, mask, protectedRows, excluded)
    const { modify, preview } = await import('./pdf')
    const bytes = result.lines.length ? await modify(doc.bytes, doc.page, result.lines) : doc.bytes
    const view = bytes === doc.bytes ? doc.view : await preview(bytes, doc.page)
    setPending({ ...result, view, bytes, notes: [] })
  }
  function toggleChoice(index: number) {
    if (!pending || busy || !pending.choices || pending.choices[index]?.locked) return
    const previous = pending.excluded || []
    const excluded = previous.includes(index) ? previous.filter((i) => i !== index) : [...previous, index]
    setBefore(false)
    if ('cv' in pending && doc.mode === 'cv' && pending.raw) {
      setPending({ ...reviewCV(doc.cv, pending.raw, prefs, mask, excluded), notes: [] })
    } else if ('view' in pending && pending.raw) {
      const raw = pending.raw
      void run('preview', () => preparePDF(raw, excluded))
    }
  }
  async function stageProjects(items: Project[]) {
    const notes = items.map((p) => p.id + (p.private ? ' · Özel' : ''))
    if (doc.mode === 'pdf') {
      if (!projectBox) throw Error('Projeler bölümü güvenle belirlenemedi.')
      const { modify, preview } = await import('./pdf')
      const rows = await layoutProjects(projectBox, items)
      const cleaned = reviewPDF(
        doc.view,
        [...projectBox.lines.map((l) => ({ ...l, text: '' })), ...rows],
        prefs,
        mask,
        doc.view.lines.filter((_, i) => protectedIds.includes(doc.lineKeys[i])),
      )
      if (cleaned.choices.some((c) => c.locked))
        throw Error('Proje alanında korunan bilgiler var. Kilitleri kontrol edin.')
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
    } else {
      const result = reviewCV(doc.cv, projectCV(doc.cv, scope, items, heading), prefs, mask)
      if (result.choices.some((c) => c.locked))
        throw Error('Proje alanında korunan bilgiler var. Kilitleri kontrol edin.')
      setPending({ cv: result.cv, notes })
    }
    setPanel(undefined)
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
      if (!request) return
      const raw = await chat<string>('ask', { mode: doc.mode, key: account.key, model, ...request })
      if (!live.current) return
      setPanel(undefined)
      const reply = parseReply(raw)
      if (reply.changes.length) {
        if (doc.mode === 'cv') {
          const result = proposeCV(current || doc.cv, scope, reply.changes)
          setPending({ ...reviewCV(doc.cv, result.cv, prefs, mask), notes: [] })
        } else {
          const lines = proposePDF(doc.view, pdfScope, reply.changes, doc.edit)
          await preparePDF(lines)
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
    if (!pending || busy || noneSelected) return
    if (
      creating &&
      'cv' in pending &&
      !Object.values(pending.cv.profile).some((v) => v.trim()) &&
      !pending.cv.sections.some((s) => s.text.trim() || s.entries.length)
    ) {
      setError('Önce CV için bilgi ekleyin veya önerilen içeriklerden birini seçin.')
      return
    }
    void run('apply', async () => {
      const diff = 'cv' in pending ? (doc.mode === 'cv' ? cvDiff(doc.cv, pending.cv) : []) : pending.diff
      const event = record(
        'event',
        doc.mode === 'cv' ? 'Uygulandı' : 'PDF düzenleyicide uygulandı',
        !!draft,
        diff,
      )
      const version = !creating && prefs.snapshots ? { id: uid(), label, time: Date.now() } : undefined
      if (version) {
        try {
          await checkpoint(
            memory,
            version,
            doc.mode === 'cv'
              ? { mode: 'cv', cv: doc.cv }
              : { mode: 'pdf', data: new Blob([new Uint8Array(doc.bytes)], { type: 'application/pdf' }) },
          )
        } catch {
          throw Error('Önceki sürüm kaydedilemedi. Belge değişmedi. Yer açın veya sürüm kaydını kapatın.')
        }
        event.version = version.id
      }
      const ref = { ...memory, event }
      try {
        if ('cv' in pending && doc.mode === 'cv') {
          doc.apply(creating ? { ...pending.cv, language } : pending.cv, ref)
        } else if ('bytes' in pending && doc.mode === 'pdf') {
          await doc.apply(pending.bytes, ref, pending.lines || [])
        }
      } catch (e) {
        if (version) await dropVersion(memory, version).catch(() => setEntries((old) => [version, ...old]))
        throw e
      }
      if (version) setEntries((old) => [version, ...old])
      await remember(event)
      reset()
      if (creating || targeting) dismiss(true)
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
  const noneSelected = !!pending?.choices && !pending.choices.some((c) => c.checked)
  const blocked = !valid || limited || !!busy || !!(pending && doc.mode === 'pdf')
  const errorPanel = error && (
    <p role="alert" className="ai-error">
      {error}
    </p>
  )
  const stopping = ['login', 'models', 'ask'].includes(busy)
  const wait = busy && (
    <div className="row between ai-wait" role="status">
      <span>
        {['preview', 'prefs', 'restore', 'version', 'apply'].includes(busy)
          ? 'İşleniyor…'
          : busy === 'login'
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
        else dismiss(history.length > 0 && prefs.logging)
      }}
    >
      <div className="ai-top">
        <h2>
          <Sparkle weight="fill" />
          {creating ? 'AI ile CV oluştur' : targeting ? 'İlana özel CV' : 'ChatGPT ile düzenle'}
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
        <button
          className="icon"
          title="Asistanı kapat"
          disabled={busy === 'apply'}
          onClick={() => dismiss(history.length > 0 && prefs.logging)}
        >
          <X />
        </button>
      </div>
      <div className="ai-layout">
        <section className="ai-chat">
          {github !== undefined ? (
            <ProjectPicker
              initial={github}
              prompt={prefs.mask ? mask(prompt) : prompt}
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
                      ? creating
                        ? 'Sohbet ederek CV oluşturun'
                        : 'CV’nizi kendi sözlerinizle düzenleyin'
                      : 'PDF’nizi yazarak düzenleyin'}
              </h3>
              {!account?.connected && (
                <p>
                  {doc.mode === 'cv'
                    ? creating
                      ? 'Kendinizi anlatın. ChatGPT eksik bilgileri sorup düzenlenebilir bir CV hazırlasın.'
                      : 'Deneyimlerinizi yeniden yazın, yeni bir bölüm ekleyin veya tasarımı değiştirin.'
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
                {creating ? (
                  <label>
                    CV dili
                    <select
                      disabled={!!busy || !!pending}
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as typeof language)}
                    >
                      {Object.entries(languages).map(([key, l]) => (
                        <option key={key} value={key}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label>
                    Düzenlenecek alan
                    <select
                      aria-label="Düzenlenecek alan"
                      value={scope}
                      disabled={!!busy || !!pending}
                      onChange={(e) => {
                        setScope(e.target.value)
                        setJournal(false)
                        setError('')
                        setLimit(30)
                      }}
                    >
                      {!valid && (
                        <option value={scope} disabled>
                          Yeniden seçin
                        </option>
                      )}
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
                        <option value={scope}>Seçili metin</option>
                      ) : (
                        <>
                          <option value="page">Sayfa {doc.page + 1}</option>
                          {doc.view.lines.map((l, i) => (
                            <option key={i} value={doc.lineKeys[i]}>
                              {i + 1} · {l.text.slice(0, 50)}
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </label>
                )}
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
              {!valid && (
                <p className="ai-error" role="alert">
                  Önceki alan güvenle eşleşmedi. Göndermek için yeniden seçim yapın.
                </p>
              )}
              {!creating && (
                <div className="ai-memory">
                  <button
                    aria-pressed={!journal && panel !== 'versions'}
                    onClick={() => {
                      setLimit(30)
                      setJournal(false)
                      setPanel(undefined)
                    }}
                  >
                    Sohbet
                  </button>
                  <button
                    aria-pressed={journal && panel !== 'versions'}
                    onClick={() => {
                      setLimit(30)
                      setJournal(true)
                      setPanel(undefined)
                    }}
                  >
                    Değişiklikler
                  </button>
                  <button
                    aria-pressed={panel === 'versions'}
                    disabled={!!busy || !!pending}
                    onClick={() => {
                      setNotice('')
                      setPanel(panel === 'versions' ? undefined : 'versions')
                    }}
                  >
                    Sürümler
                  </button>
                  <button
                    className="end"
                    disabled={!!busy || !!pending || (!history.length && prefs.logging)}
                    onClick={clear}
                  >
                    Geçmişi sil
                  </button>
                </div>
              )}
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
                    <h3>
                      {creating
                        ? 'Biraz kendinden bahset'
                        : targeting
                          ? 'Önerileri birlikte inceleyelim'
                          : 'Neyi değiştirelim?'}
                    </h3>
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
                {visible.length > limit && (
                  <button
                    className="link earlier"
                    onClick={() => {
                      const el = conversation.current
                      const top = el ? el.scrollHeight - el.scrollTop : 0
                      setLimit(limit + 30)
                      requestAnimationFrame(() => {
                        if (el) el.scrollTop = el.scrollHeight - top
                      })
                    }}
                  >
                    Daha eski kayıtlar · {visible.length - limit}
                  </button>
                )}
                {visible.slice(-limit).map((m) => {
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
                    {pending.choices && (
                      <>
                        <b>
                          {pending.choices.filter((c) => c.checked).length} / {pending.choices.length}{' '}
                          değişiklik seçildi
                        </b>
                        {pending.choices.map((c, i) => (
                          <div key={i} className="ai-change">
                            <label className="ai-check">
                              <input
                                type="checkbox"
                                disabled={!!c.locked || !!busy}
                                checked={c.checked}
                                onChange={() => toggleChoice(i)}
                              />
                              {c.field}
                            </label>
                            {c.locked && <small>Kilitli · {c.locked}</small>}
                            <details>
                              <summary>{c.after.slice(0, 64) || 'Silinecek'}</summary>
                              <small>Önce</small>
                              <p>{c.before || '—'}</p>
                              <small>Sonra</small>
                              <p>{c.after || '—'}</p>
                            </details>
                          </div>
                        ))}
                      </>
                    )}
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
                    <button
                      className="primary"
                      disabled={!!busy || before || bad || noneSelected}
                      onClick={accept}
                    >
                      <Check />
                      {creating ? 'CV’yi oluştur' : 'Değişiklikleri uygula'}
                    </button>
                  </div>
                </div>
              )}
              {!journal && (!pending || (doc.mode === 'cv' && !draft)) && (
                <div className="gh-choose">
                  {!pending && !creating && !targeting && (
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
                  )}
                  <button
                    className="link ai-share"
                    aria-pressed={panel === 'data'}
                    disabled={!!busy}
                    onClick={() => setPanel(panel === 'data' ? undefined : 'data')}
                  >
                    Gönderilecekler
                  </button>
                </div>
              )}
              {!journal && (!pending || (doc.mode === 'cv' && !draft)) && (
                <div className="ai-compose">
                  {doc.mode === 'cv' && doc.cv.application && scope === 'all' && !pending && !prompt && (
                    <button
                      className="link job-prompt"
                      type="button"
                      title="İlan metni sadece Gönder düğmesine bastığınızda paylaşılır"
                      onClick={() => {
                        setPrompt(applicationPrompt(doc.cv.application!))
                        input.current?.focus()
                      }}
                    >
                      İlana göre öneri hazırla
                    </button>
                  )}
                  <textarea
                    ref={input}
                    aria-label="Talimat"
                    placeholder={
                      pending
                        ? 'Öneriyi nasıl değiştirelim?'
                        : creating
                          ? 'Örneğin, iki yıldır arayüz tasarımcısıyım…'
                          : 'Nasıl düzenlememi istersiniz?'
                    }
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
                      : creating && (!prefs.shareHistory || prefs.mask)
                        ? 'Mesaj geçmişi paylaşılmıyor. Bilgileri tek mesajda verin. Talimat ve taslak OpenAI ile paylaşılır.'
                        : (prefs.logging ? 'Yerel geçmiş açık. ' : 'Geçmiş bu oturumla sınırlı. ') +
                          (prefs.mask ? 'Maskeleme açık. ' : '') +
                          'OpenAI ile talimat, seçili alan ve ' +
                          (request?.history.length || 0) +
                          ' kayıt paylaşılır.'}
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
          {enabled && panel && !canPick && (
            <AssistantControls
              panel={panel}
              close={() => setPanel(undefined)}
              prefs={prefs}
              update={changePrefs}
              busy={!!busy}
              frozen={!!pending}
              terms={terms}
              changeTerms={setTerms}
              request={request}
              entries={entries}
              restore={restore}
              remove={removeVersion}
              notice={panel === 'versions' ? notice : ''}
              rows={rows}
              protectedIds={protectedIds}
              protect={protect}
            />
          )}
          <div className="row between" inert={!!panel && !canPick}>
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
            {(!creating || active) && (
              <button className="link" onClick={() => setZoom(!zoom)}>
                {zoom ? 'Sayfaya sığdır' : 'Yakınlaştır'}
              </button>
            )}
          </div>
          <div className={'ai-paper' + (zoom ? ' enlarged' : '')} ref={area} inert={!!panel && !canPick}>
            {creating && !active ? (
              <div className="creation-guide">
                <Sparkle weight="duotone" size={38} />
                <h3>CV önizlemen burada görünecek</h3>
                <p>
                  Bilgilerini tek seferde veya sohbet ederek paylaş. Hazır olduğunda taslağı inceleyip
                  dilediğin alanları değiştir.
                </p>
              </div>
            ) : doc.mode === 'cv' ? (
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
