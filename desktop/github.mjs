import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'

const run = promisify(execFile)
const owner = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/
const name = /^(?!\.{1,2}$)[a-zA-Z0-9._-]{1,100}$/
export class GitHubError extends Error {}
const fail = (message) => {
  throw new GitHubError(message)
}
function parse(source, required = false) {
  if (typeof source !== 'string' || source.length > 210)
    fail('GitHub kullanıcı adı veya proje bağlantısı girin.')
  const parts = source
    .trim()
    .replace(/^https?:\/\/(?:www\.)?github\.com\//i, '')
    .replace(/^github\.com\//i, '')
    .replace(/\/$/, '')
    .split('/')
  if (
    parts.length > 2 ||
    !owner.test(parts[0]) ||
    ((required || parts.length === 2) && !name.test(parts[1] || ''))
  )
    fail('GitHub kullanıcı adı veya proje bağlantısı girin.')
  return parts
}
function clean(value, length) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .trim()
    .slice(0, length)
}
function excerpt(markdown) {
  const lines = []
  for (const row of markdown.slice(0, 24000).split(/\r?\n/)) {
    if (
      /^(\x60{3}|~~~|##+\s*(install|setup|usage|kurulum|yerel çalışma|getting started|geliştirme|requirements|development|deployment))/i.test(
        row.trim(),
      )
    )
      break
    const text = row
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/<[^>]+>|[*#\x60]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (!text || /https?:\/\/|api[_-]?key|secret|password|token[=:]|bearer\s|[a-zA-Z0-9_]{44,}/i.test(text))
      continue
    lines.push(text)
    if (lines.join(' ').length >= 1100) break
  }
  return clean(lines.join('\n'), 1200)
}
async function remote(path, raw, signal) {
  const response = await fetch('https://api.github.com/' + path, {
    signal,
    redirect: 'error',
    headers: {
      'User-Agent': 'Forma-CV',
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
    },
  })
  if (response.status === 404) return null
  if (response.status === 429 || response.status === 403)
    fail('GitHub erişim veya istek sınırına ulaşıldı. Daha sonra deneyin.')
  if (!response.ok) fail('GitHub yanıt vermedi. Bağlantıyı kontrol edin.')
  let size = 0
  const chunks = []
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > (raw ? 1024 * 1024 : 3500000)) fail('GitHub yanıtı çok büyük.')
    chunks.push(chunk)
  }
  const body = Buffer.concat(chunks).toString('utf8')
  return raw ? body : JSON.parse(body)
}
// The CLI stays in the desktop process. Credentials, environment and raw errors never reach the renderer.
async function authenticated(path, raw, signal) {
  try {
    const exe = join(process.env.ProgramFiles || 'C:\\Program Files', 'GitHub CLI', 'gh.exe')
    const { stdout } = await run(
      exe,
      [
        'api',
        '--hostname',
        'github.com',
        '--method',
        'GET',
        path,
        '-H',
        'Accept: ' + (raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json'),
      ],
      {
        shell: false,
        windowsHide: true,
        signal,
        timeout: 15000,
        maxBuffer: 3500000,
        env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_HOST: 'github.com' },
      },
    )
    return raw ? stdout : JSON.parse(stdout)
  } catch (error) {
    signal.throwIfAborted()
    if (error.stderr?.includes('HTTP 404')) return null
    fail('Özel depolar için bu bilgisayarda GitHub CLI ve doğru GitHub oturumu gerekiyor.')
  }
}
export async function repositories(args, signal, { publicApi = remote, privateApi = authenticated } = {}) {
  const [login, project] = parse(args.source)
  const includePrivate = args.private === true
  const api = includePrivate ? privateApi : publicApi
  if (includePrivate) {
    const active = await privateApi('user', false, signal)
    if (active?.login?.toLowerCase() !== login.toLowerCase())
      fail('Yalnızca GitHub CLI ile oturum açtığınız kendi hesabınızın özel depolarını seçebilirsiniz.')
  }
  if (args.readme === true) {
    if (!project) fail('Proje seçin.')
    const raw = await api('repos/' + login + '/' + project + '/readme', true, signal)
    return typeof raw === 'string' ? excerpt(raw) : ''
  }
  let items = []
  if (project) {
    const item = await api('repos/' + login + '/' + project, false, signal)
    if (item) items.push(item)
  } else {
    for (let i = 1; i <= 5; i++) {
      const path = includePrivate
        ? 'user/repos?affiliation=owner&visibility=all'
        : 'users/' + login + '/repos?type=owner'
      const list = await api(path + '&sort=updated&per_page=100&page=' + i, false, signal)
      if (!Array.isArray(list)) break
      items = items.concat(list)
      if (list.length < 100) break
    }
  }
  const found = items
    .filter(
      (r) =>
        r.owner?.login?.toLowerCase() === login.toLowerCase() &&
        name.test(r.name) &&
        (!project || r.name.toLowerCase() === project.toLowerCase()) &&
        (includePrivate || r.private === false),
    )
    .map((r) => ({
      id: r.owner.login + '/' + r.name,
      private: !!r.private,
      language: clean(r.language, 50),
      summary: clean(r.description, 500),
    }))
  if (!found.length)
    fail('Depo bulunamadı. Adresi kontrol edin. Özel bir depoysa GitHub CLI seçeneğini açın.')
  return found
}
