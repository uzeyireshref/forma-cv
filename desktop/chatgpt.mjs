import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { buildRequest, readStream } from './inference.mjs'
import { repositories, GitHubError } from './github.mjs'

const issuer = 'https://auth.openai.com'
const resource = 'https://api.openai.com/v1'
const authorize = issuer + '/api/accounts/authorize'
const tokenEndpoint = issuer + '/api/accounts/oauth/token'
const scope = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct'
const dynamic = 'dynamic_agent_client'
const keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'))
const fresh = () => randomBytes(32).toString('base64url')
const direct = (s) => s?.split(/\s+/).includes('chatgpt.tokens.use.direct') === true
export class Notice extends Error {}
const policyCode = '3p_delegated_access_policy_denied'
export function isWorkspaceDenial(error) {
  return error?.code === policyCode
}
function ensure(ok, message = 'ChatGPT bağlantısı doğrulanamadı. Yeniden giriş yapın.') {
  if (!ok) throw new Notice(message)
}
function credential(t) {
  return typeof t === 'string' && t.length > 0 && t.length < 100000
}
export async function verifyIdentity(token, id, nonce, keyset = keys) {
  try {
    const { payload } = await jwtVerify(token, keyset, {
      issuer,
      audience: id,
      algorithms: ['RS256'],
      requiredClaims: ['sub', 'exp', 'iat'],
      clockTolerance: 10,
    })
    ensure(credential(payload.sub) && (!nonce || payload.nonce === nonce))
    return payload
  } catch {
    throw new Notice('OpenAI hesap doğrulaması başarısız. Lütfen yeniden giriş yapın.')
  }
}

// One short-lived listener per attempt. No callback URL, token or CV is logged.
async function authorizeInBrowser(open, host, account, signal) {
  const state = fresh(),
    nonce = fresh(),
    verifier = fresh()
  const server = createServer()
  server.on('clientError', (_, socket) => socket.destroy())
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = '127.0.0.1:' + server.address().port
  const redirect = 'http://' + address + '/auth/callback'
  try {
    signal.throwIfAborted()
    const params = new URLSearchParams({
      client_id: account?.clientId || dynamic,
      ext_agent_host_id: host,
      response_type: 'code',
      redirect_uri: redirect,
      scope,
      resource,
      state,
      nonce,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    })
    if (!account) params.set('agent_name_hint', 'Forma CV')
    else {
      if (account.session?.id_token) params.set('id_token_hint', account.session.id_token)
      if (account.session && !direct(account.session.scope)) params.set('prompt', 'consent')
    }
    return await new Promise((resolve, reject) => {
      let done = false
      server.on('request', (req, res) => {
        const reply = (code, msg) => {
          res.writeHead(code, {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
            'Content-Security-Policy': "default-src 'none'",
            Connection: 'close',
          })
          res.end(msg)
        }
        if (
          done ||
          req.method !== 'GET' ||
          req.headers.host !== address ||
          !req.url.startsWith('/auth/callback?')
        )
          return reply(404, 'Geçersiz adres.')
        const q = new URL(req.url, 'http://' + address).searchParams
        if (q.getAll('state').length !== 1 || q.get('state') !== state) return reply(400, 'Geçersiz istek.')
        done = true
        if (
          q.get('error') === policyCode ||
          q.get('error_code') === policyCode ||
          q.get('error_description')?.includes(policyCode)
        ) {
          reply(403, 'Çalışma alanı izin vermedi. Giriş seçenekleri için Forma CV’ye dönün.')
          reject(Object.assign(new Notice(), { code: policyCode }))
          return
        }
        if (q.has('error')) {
          reply(400, 'Giriş tamamlanmadı. Forma CV’ye dönebilirsiniz.')
          reject(
            new Notice(
              q.get('error') === 'access_denied' ? 'Giriş izni verilmedi.' : 'ChatGPT girişi tamamlanamadı.',
            ),
          )
          return
        }
        const clientId = q.get('client_id') ?? account?.clientId
        if (
          !clientId ||
          clientId === dynamic ||
          clientId.length > 512 ||
          !q.get('code') ||
          q.getAll('code').length !== 1 ||
          q.getAll('client_id').length > 1 ||
          (account && account.clientId !== clientId)
        ) {
          reply(400, 'Hesap eşleşmedi.')
          reject(new Notice('Giriş kaydı doğrulanamadı.'))
          return
        }
        reply(200, 'Yanıt alındı. Bu sekmeyi kapatıp Forma CV’ye dönebilirsiniz.')
        resolve({
          nonce,
          clientId,
          grant: {
            grant_type: 'authorization_code',
            code: q.get('code'),
            redirect_uri: redirect,
            code_verifier: verifier,
          },
        })
      })
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      Promise.resolve(open(authorize + '?' + params.toString())).catch(reject)
    })
  } finally {
    server.close()
    server.closeIdleConnections()
  }
}

class RemoteError extends Error {
  constructor(status, body, requestId) {
    super('OpenAI request failed')
    this.status = status
    this.code = [
      body?.error,
      body?.error_code,
      body?.error?.code,
      body?.code,
      body?.detail?.code,
      body?.detail?.error_code,
    ].includes(policyCode)
      ? policyCode
      : typeof body?.error === 'string'
        ? body.error
        : (body?.error?.code ?? body?.code)
    this.requestId = requestId
    this.shape = body?.detail ? 'detail' : body?.error ? 'error' : 'other'
  }
}
export function publicError(error) {
  if (error instanceof GitHubError) return error.message
  if (isWorkspaceDenial(error))
    return 'Seçili çalışma alanı, Forma CV’nin ChatGPT planını kullanmasına izin vermiyor.'
  if (error instanceof Notice) return error.message
  if (error?.name === 'AbortError') return 'İşlem iptal edildi.'
  if (error?.name === 'TimeoutError') return 'İstek zaman aşımına uğradı. Yeniden deneyin.'
  if (error instanceof RemoteError) {
    const { code, status, requestId } = error
    let msg = 'OpenAI isteği tamamlanamadı.'
    if (status === 429 || code === 'subscription_sharing_usage_limit_exceeded')
      msg = 'Plan veya uygulama sınırına ulaşıldı. ChatGPT kullanım ayarlarını kontrol edin.'
    else if (code === 'subscription_sharing_user_not_eligible')
      msg = 'Bu hesap veya çalışma alanı plan kullanımına uygun değil.'
    else if (status === 401 || code === 'invalid_grant')
      msg = 'Oturum doğrulanamadı. ChatGPT ile yeniden giriş yapın.'
    else if (status === 403) msg = 'Bu hesapta plan iznini ve çalışma alanı ayarlarını kontrol edin.'
    else if (status >= 500) msg = 'ChatGPT şu anda yanıt veremiyor. Biraz sonra yeniden deneyin.'
    else if (status === 400)
      msg = 'İstek kabul edilmedi. Modeli, metni veya bağlantı izinlerini kontrol edin.'
    return (
      msg +
      ' (' +
      status +
      (/^[\w-]{1,72}$/.test(code || '') ? ' · ' + code : '') +
      (/^[\w-]{1,90}$/.test(requestId || '') ? ' · ' + requestId : '') +
      ')'
    )
  }
  return 'Bağlantı kurulamadı. İnternet bağlantısını kontrol edin ve tekrar deneyin.'
}

export class ChatGPT {
  constructor({ path, storage, open, request = fetch, verify = verifyIdentity }) {
    this.file = join(path, 'forma-chatgpt.bin')
    this.storage = storage
    this.open = open
    this.request = request
    this.verify = verify
    this.catalog = []
  }
  async load() {
    if (this.data) return
    ensure(this.storage.isEncryptionAvailable(), 'Güvenli oturum deposu kullanılamıyor.')
    try {
      const encrypted = await readFile(this.file)
      this.data = JSON.parse(this.storage.decryptString(encrypted))
    } catch (e) {
      if (e.code !== 'ENOENT') throw new Notice('Şifreli oturum bu Windows profilinde açılamadı.')
      this.data = { host: 'urn:uuid:' + randomUUID(), profiles: [], active: null }
      await this.persist()
    }
  }
  async persist() {
    try {
      const blob = this.storage.encryptString(JSON.stringify(this.data))
      const tmp = this.file + '.tmp'
      await writeFile(tmp, blob, { mode: 0o600 })
      await rename(tmp, this.file)
    } catch {
      throw new Notice('Oturum güvenli şekilde kaydedilemedi.')
    }
  }
  get active() {
    return this.data.profiles.find((a) => a.key === this.data.active)
  }
  status() {
    return {
      active: this.active?.key || null,
      accounts: this.data.profiles.map((a, i) => ({
        key: a.key,
        label: (a.email || a.name || 'ChatGPT hesabı') + ' · ' + (i + 1),
        connected: !!a.session,
        enabled: direct(a.session?.scope),
        welcome: !!a.session && direct(a.session.scope) && !a.welcomed,
      })),
    }
  }
  async http(url, options = {}, signal) {
    const response = await this.request(url, {
      ...options,
      redirect: 'error',
      signal: signal || AbortSignal.timeout(18000),
    })
    if (!response.ok)
      throw new RemoteError(
        response.status,
        await response.json().catch(() => null),
        response.headers.get('x-request-id'),
      )
    return response
  }
  async exchange(account, grant) {
    const r = await this.http(tokenEndpoint, {
      method: 'POST',
      body: new URLSearchParams({ ...grant, client_id: account.clientId, resource }),
    })
    const tokens = await r.json()
    const previous = grant.grant_type === 'refresh_token' ? account.session : undefined
    const granted = tokens.scope ?? previous?.scope
    ensure(typeof granted === 'string' && Number.isFinite(tokens.expires_in) && tokens.expires_in > 0)
    if (direct(granted)) ensure(credential(tokens.access_token))
    if (previous) ensure(credential(tokens.refresh_token), 'Yenileme tamamlanamadı. Yeniden giriş yapın.')
    return {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      id_token: tokens.id_token ?? previous?.id_token,
      scope: granted,
      expires: Date.now() + tokens.expires_in * 1000,
    }
  }
  async login(key, signal) {
    const old = this.data.profiles.find((a) => a.key === key)
    ensure(key === null || old)
    const { nonce, clientId, grant } = await authorizeInBrowser(this.open, this.data.host, old, signal)
    let account = old || this.data.profiles.find((a) => a.clientId === clientId)
    if (!account) {
      account = { key: randomUUID(), clientId }
      this.data.profiles.push(account)
      await this.persist()
    }
    const session = await this.exchange(account, grant)
    ensure(credential(session.id_token))
    const identity = await this.verify(session.id_token, clientId, nonce)
    ensure(
      !account.subject || account.subject === identity.sub,
      'Seçilen hesapla giriş yapılan hesap eşleşmedi.',
    )
    signal.throwIfAborted()
    Object.assign(account, { subject: identity.sub, email: identity.email, name: identity.name, session })
    this.data.active = account.key
    this.catalog = []
    await this.persist()
  }
  async logout() {
    const account = this.active
    if (!account) return
    const token = account.session?.refresh_token
    let confirmed = !token
    for (let attempt = 0; !confirmed && attempt < 2; attempt++) {
      try {
        const meta = await (
          await this.http(issuer + '/.well-known/openid-configuration', {}, AbortSignal.timeout(5000))
        ).json()
        ensure(meta.issuer === issuer && meta.revocation_endpoint === issuer + '/api/accounts/oauth/revoke')
        const response = await this.http(
          meta.revocation_endpoint,
          {
            method: 'POST',
            body: new URLSearchParams({
              token,
              token_type_hint: 'refresh_token',
              client_id: account.clientId,
            }),
          },
          AbortSignal.timeout(5000),
        )
        confirmed = response.status === 200
      } catch (e) {
        if (e.status && e.status < 500) break
        if (attempt === 0) await delay(500)
      }
    }
    delete account.session
    this.data.active = null
    this.catalog = []
    await this.persist()
    ensure(
      confirmed,
      'Yerel oturum kapandı. Uzaktaki iptal doğrulanamadı. ChatGPT ayarlarından bağlantıyı kontrol edin.',
    )
  }
  async bearer(key) {
    const account = this.active
    ensure(account && account.key === key && account.session, 'Önce ChatGPT ile giriş yapın.')
    ensure(direct(account.session.scope), 'ChatGPT planı için kullanım izni gerekiyor.')
    if (Date.now() + 90000 >= account.session.expires) {
      try {
        if (!account.session.refresh_token) throw new RemoteError(401, { error: 'invalid_refresh_token' })
        const next = await this.exchange(account, {
          grant_type: 'refresh_token',
          refresh_token: account.session.refresh_token,
        })
        if (next.id_token !== account.session.id_token) {
          const claims = await this.verify(next.id_token, account.clientId)
          ensure(account.subject === claims.sub)
        }
        account.session = next
        await this.persist()
      } catch (e) {
        if (
          [
            'invalid_grant',
            'invalid_refresh_token',
            'token_expired',
            'refresh_token_expired',
            'refresh_token_invalidated',
            'refresh_token_reused',
          ].includes(e.code)
        ) {
          delete account.session
          this.catalog = []
          await this.persist()
          throw new Notice('Oturum süresi doldu. ChatGPT ile yeniden giriş yapın.')
        }
        throw e
      }
    }
    ensure(direct(account.session.scope) && credential(account.session.access_token))
    return 'Bearer ' + account.session.access_token
  }
  async action(name, args = {}) {
    if (name === 'stop') {
      this.controller?.abort()
      return
    }
    if (name === 'usage') {
      await this.open('https://chatgpt.com/settings/usage')
      return
    }
    if (name === 'planHelp') {
      await this.open(
        'https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites',
      )
      return
    }
    ensure(!this.controller, 'Önce devam eden işlemi tamamlayın.')
    this.controller = new AbortController()
    const signal = AbortSignal.any([
      this.controller.signal,
      AbortSignal.timeout(name === 'login' ? 300000 : 120000),
    ])
    try {
      if (name === 'github')
        return await repositories(args, AbortSignal.any([signal, AbortSignal.timeout(25000)]))
      await this.load()
      if (name === 'login') await this.login(args.key, signal)
      else if (name === 'logout') await this.logout()
      else if (name === 'welcome' && this.active) {
        this.active.welcomed = true
        await this.persist()
      } else if (name === 'models' || name === 'ask') {
        const authorization = await this.bearer(args.key)
        const headers = { Authorization: authorization }
        if (name === 'models') {
          this.catalog = []
          const result = await (await this.http(resource + '/models', { headers }, signal)).json()
          this.catalog = (result.models || [])
            .filter((m) => m.visibility === 'list' && credential(m.slug))
            .map((m) => ({ slug: m.slug, name: m.display_name || m.slug }))
          ensure(this.catalog.length, 'Bu hesap için kullanılabilir model bulunamadı.')
          return this.catalog
        }
        ensure(
          this.catalog.some((m) => m.slug === args.model),
          'Kullanılabilir bir model seçin.',
        )
        const body = buildRequest(args)
        ensure(body && body.length <= 190000, 'Metin çok uzun. Daha küçük bir bölüm seçin.')
        const r = await this.http(
          resource + '/responses',
          {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
            body,
          },
          signal,
        )
        return await readStream(r, RemoteError, Notice)
      } else ensure(name === 'status')
      return this.status()
    } finally {
      this.controller = null
    }
  }
}
