import { useEffect, useState, useRef } from 'react'
import { GithubLogo } from '@phosphor-icons/react/dist/csr/GithubLogo'
import { Sparkle } from '@phosphor-icons/react/dist/csr/Sparkle'
import { ArrowLeft } from '@phosphor-icons/react/dist/csr/ArrowLeft'
import { suggested, githubSource, projectDetails, type Repo, type Project } from './projects'
import { parseReply } from './changes'
import './projects.css'

type Props = {
  initial: string
  prompt: string
  heading: string
  model: string
  account?: string
  budget: number
  draft?: Project[]
  chat: <T>(action: string, args?: unknown) => Promise<T>
  close: () => void
  preview: (items: Project[]) => Promise<void>
  log: (question: string, answer: string) => Promise<void>
  mode: 'cv' | 'pdf'
}
export function ProjectPicker({
  initial,
  prompt,
  heading,
  model,
  account,
  budget,
  draft,
  chat,
  close,
  preview,
  log,
  mode,
}: Props) {
  const [source, setSource] = useState(initial)
  const [local, setLocal] = useState(false),
    [repos, setRepos] = useState<Repo[]>([]),
    [ids, setIds] = useState<string[]>([])
  const [items, setItems] = useState<Project[]>(draft || []),
    [edit, setEdit] = useState(!!draft)
  const [busy, setBusy] = useState(''),
    [err, setErr] = useState(''),
    [answer, setAnswer] = useState('')
  const [filter, setFilter] = useState('')
  const [instruction, setInstruction] = useState(
    prompt || 'CV’nin dilinde kısa ve net proje açıklamaları yaz.',
  )
  const [notes, setNotes] = useState<Project[]>(draft || [])
  const [approval, setApproval] = useState(false)
  const privateData = notes.some((r) => r.private)
  const active = useRef(true)
  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label)
    setErr('')
    setAnswer('')
    try {
      await fn()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Projeler alınamadı.')
    } finally {
      setBusy('')
    }
  }
  function lookup(withPrivate = local) {
    const src = githubSource(source) || source.trim()
    setRepos([])
    setFilter('')
    setIds([])
    return run('Depolar aranıyor…', async () => {
      const results = await chat<Repo[]>('github', { source: src, private: withPrivate })
      const guesses = suggested(results, src, prompt)
      setRepos(results)
      setIds(guesses)
    })
  }
  useEffect(() => {
    active.current = true
    if (initial && !draft) void lookup(false)
    return () => {
      active.current = false
    }
  }, [])
  function select() {
    void run('Proje açıklamaları alınıyor…', async () => {
      const selected: Project[] = []
      for (const id of ids) {
        if (!active.current) return
        const repo = repos.find((r) => r.id === id)!
        const existing = items.find((item) => item.id === id)
        if (existing) {
          selected.push(existing)
          continue
        }
        let text = ''
        try {
          text = await chat<string>('github', { source: id, readme: true, private: repo.private })
        } catch (e) {
          if (!repo.summary) throw e
        }
        const title = repo.id
          .split('/')[1]
          .replace(/[-_]+/g, ' ')
          .replace(/^./, (c) => c.toUpperCase())
        selected.push({
          ...repo,
          title,
          summary: [repo.summary, text].filter(Boolean).join('\n').slice(0, 1400),
        })
      }
      setItems(selected)
      setNotes(selected)
      setEdit(true)
      setApproval(false)
    })
  }
  function update(index: number, key: 'title' | 'summary', value: string) {
    const next = items.map((r, i) => (i === index ? { ...r, [key]: value } : r))
    setItems(next)
    setNotes(next)
    setApproval(false)
    setAnswer('')
    setErr('')
  }
  const ready = items.length > 0 && items.every((r) => r.title.trim() && r.summary.trim())
  async function polish() {
    if (!account || !model || !ready || (privateData && !approval)) return
    await run('ChatGPT açıklamaları düzenliyor…', async () => {
      const response = await chat<string>('ask', {
        key: account,
        model,
        mode,
        history: [],
        prompt: instruction.trim() || 'Kısa proje açıklamaları yaz.',
        context: { scope: 'githubProjects', heading, charactersPerProject: budget, repositories: notes },
      })
      const result = parseReply(response)
      if (result.changes.length) {
        const polished = projectDetails(notes, result.changes)
        setItems(polished)
        setNotes(polished)
        setApproval(false)
      }
      setAnswer(result.message)
      await log(instruction.trim() || 'Kısa proje açıklamaları yaz.', result.message)
    })
  }
  const matches = repos
    .filter((r) => r.id.toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id)))
  return (
    <div className="gh-panel">
      <div className="row gh-bar">
        <button
          className="icon"
          title="Geri"
          disabled={!!busy}
          onClick={() => {
            if (edit && repos.length) {
              setEdit(false)
              setErr('')
              setAnswer('')
            } else close()
          }}
        >
          <ArrowLeft />
        </button>
        <h3>
          <GithubLogo weight="fill" />
          GitHub projeleri
        </h3>
        <span className="end">{edit ? '2 / 2' : '1 / 2'}</span>
      </div>
      {!edit ? (
        <>
          <div className="gh-input">
            <label>
              GitHub profili veya depo adresi
              <div className="row">
                <input
                  aria-label="GitHub adresi"
                  value={source}
                  disabled={!!busy}
                  placeholder="github.com/kullanıcı"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && source.trim()) void lookup()
                  }}
                  onChange={(e) => {
                    setSource(e.target.value)
                    setRepos([])
                    setIds([])
                    setErr('')
                  }}
                />
                <button className="outline" disabled={!!busy || !source.trim()} onClick={() => void lookup()}>
                  Bul
                </button>
              </div>
            </label>
            <label className="row gh-checkbox">
              <input
                type="checkbox"
                checked={local}
                disabled={!!busy}
                onChange={(e) => {
                  setLocal(e.target.checked)
                  setRepos([])
                  setItems([])
                  setIds([])
                  if (source.trim()) void lookup(e.target.checked)
                }}
              />
              Özel depolarımı da göster
            </label>
            <small>
              {local
                ? 'Bu bilgisayardaki GitHub CLI oturumuyla yalnızca size ait depolar listelenir.'
                : 'Herkese açık projeler için GitHub’a yalnızca profil veya depo adresi gönderilir.'}
            </small>
            {!!repos.length && (
              <input
                type="search"
                value={filter}
                aria-label="Depolarda ara"
                placeholder={repos.length + ' depo içinde ara'}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
          </div>
          <div className="gh-content">
            {matches.map((r) => (
              <button
                key={r.id}
                aria-pressed={ids.includes(r.id)}
                className="gh-repo"
                disabled={!!busy || (!ids.includes(r.id) && ids.length >= 6)}
                onClick={() => setIds(ids.includes(r.id) ? ids.filter((id) => id !== r.id) : [...ids, r.id])}
              >
                <span>{ids.includes(r.id) ? ids.indexOf(r.id) + 1 : ''}</span>
                <div>
                  <b>{r.id.split('/')[1]}</b>
                  <small>{[r.language, r.private ? 'Özel' : 'Açık'].filter(Boolean).join(' · ')}</small>
                </div>
              </button>
            ))}
            {!!repos.length && !matches.length && <p>Eşleşen depo yok.</p>}
          </div>
        </>
      ) : (
        <div className="gh-content gh-review" key="review">
          <p>
            <b>{heading}</b> alanındaki projeler değişecek. Başlık ve metinleri düzenleyebilirsiniz. Her
            bağlantı ilgili GitHub deposuna gider.
          </p>
          {items.map((r, i) => (
            <div key={r.id} className="gh-card">
              <b>
                {i + 1}. {r.id}
              </b>
              {r.private && (
                <small className="gh-private">Özel · Bağlantı yalnızca erişimi olanlarda açılır.</small>
              )}
              <input
                value={r.title}
                aria-label={'Proje adı ' + (i + 1)}
                disabled={!!busy}
                maxLength={90}
                onChange={(e) => update(i, 'title', e.target.value)}
              />
              <textarea
                aria-label={'Proje açıklaması ' + (i + 1)}
                value={r.summary}
                maxLength={1600}
                disabled={!!busy}
                placeholder="Açıklama bulunamadı. Kısa bir proje özeti girin."
                onChange={(e) => update(i, 'summary', e.target.value)}
              />
              <small>
                {r.summary.length} karakter · Önerilen en fazla {budget}
              </small>
            </div>
          ))}
          {account && model && (
            <>
              <label>
                ChatGPT için talimat
                <textarea
                  value={instruction}
                  disabled={!!busy}
                  onChange={(e) => setInstruction(e.target.value)}
                  maxLength={6000}
                />
              </label>
              <small>
                ChatGPT ile düzenlerseniz yalnızca yukarıdaki proje bilgileri, bölüm başlığı ve talimatınız
                OpenAI’ye gider. ChatGPT planınız kullanılır.
              </small>
              {privateData && (
                <label className="row gh-checkbox">
                  <input
                    type="checkbox"
                    checked={approval}
                    disabled={!!busy}
                    onChange={(e) => setApproval(e.target.checked)}
                  />
                  Özel proje bilgilerinin de ChatGPT’ye gönderilmesine izin veriyorum.
                </label>
              )}
              <button
                className="outline"
                disabled={!ready || !!busy || (privateData && !approval)}
                onClick={() => void polish()}
              >
                <Sparkle />
                ChatGPT ile düzenle
              </button>
            </>
          )}
        </div>
      )}
      <div className="gh-foot">
        {err && (
          <p className="ai-error" role="alert">
            {err}
          </p>
        )}
        {answer && <small role="status">{answer}</small>}
        {busy && (
          <div className="row between" role="status">
            {busy}
            {busy.startsWith('ChatGPT') && (
              <button className="link" onClick={() => void chat('stop')}>
                İptal et
              </button>
            )}
          </div>
        )}
        {!edit ? (
          <>
            <small>
              Seçtiğiniz sırayla eklenir. Sonraki adımda yalnızca seçilen depoların README özetleri alınır.
            </small>
            <button className="primary" disabled={!!busy || !ids.length} onClick={select}>
              {ids.length ? ids.length + ' projeyi incele' : 'Proje seçin'}
            </button>
          </>
        ) : (
          <button
            className="primary"
            disabled={!!busy || !ready}
            onClick={() => void run('Önizleme hazırlanıyor…', () => preview(items))}
          >
            Belgede önizle
          </button>
        )}
      </div>
    </div>
  )
}
