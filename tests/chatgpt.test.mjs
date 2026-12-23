import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { generateKeyPair, SignJWT } from 'jose'
import { ChatGPT, publicError, verifyIdentity, Notice, isWorkspaceDenial } from '../desktop/chatgpt.mjs'
import { readStream } from '../desktop/inference.mjs'

const issuer = 'https://auth.openai.com'
const resource = 'https://api.openai.com/v1'
const json = (data, status = 200) => Response.json(data, { status })
const granted = 'openid offline_access resource.invoke chatgpt.tokens.use.direct'
const client = 'test_issued_client'
const storage = {
  isEncryptionAvailable: () => true,
  encryptString: (text) => Buffer.from(text),
  decryptString: (buf) => buf.toString(),
}
const prompt = {
  mode: 'cv',
  model: 'approved',
  context: { scope: 'design' },
  history: [],
  prompt: 'Rengi değiştir',
}
const event = (e) => 'data: ' + JSON.stringify(e) + '\r\n\r\n'
const stream =
  event({ type: 'response.output_text.delta', delta: 'Öneri' }) +
  event({ type: 'response.completed', response: { status: 'completed' } })
async function fixture() {
  await mkdir('tmp', { recursive: true })
  const path = await mkdtemp(resolve('tmp', 'test-siwc-'))
  const state = { scope: granted, remaining: 600, logins: [], calls: [], client, sub: 'abc' }
  const open = async (url) => {
    const dest = new URL(url),
      q = dest.searchParams
    if (dest.hostname === 'chatgpt.com') {
      assert.equal(url, 'https://chatgpt.com/settings/usage')
      state.settings = true
      return
    }
    assert.equal(dest.origin + dest.pathname, issuer + '/api/accounts/authorize')
    assert.equal(q.get('resource'), resource)
    assert.equal(q.get('code_challenge_method'), 'S256')
    assert.ok(q.get('nonce'))
    state.logins.push(q)
    const cb = new URL(q.get('redirect_uri'))
    assert.equal(cb.hostname, '127.0.0.1')
    assert.equal(cb.pathname, '/auth/callback')
    cb.searchParams.set('state', 'unrelated')
    assert.equal((await fetch(cb)).status, 400)
    cb.searchParams.set('state', q.get('state'))
    if (state.policy) {
      cb.searchParams.set('error', 'access_denied')
      cb.searchParams.set('error_code', '3p_delegated_access_policy_denied')
    } else if (state.denied) cb.searchParams.set('error', 'access_denied')
    else {
      cb.searchParams.set('code', 'single-use-code')
      if (state.client) cb.searchParams.set('client_id', state.client)
    }
    await fetch(cb)
  }
  const request = async (url, o) => {
    state.calls.push(url)
    assert.equal(o.redirect, 'error')
    if (url === issuer + '/api/accounts/oauth/token') {
      const b = o.body
      assert.equal(b.get('client_id'), client)
      assert.equal(b.get('resource'), resource)
      assert.equal(b.has('client_secret'), false)
      const refresh = b.get('grant_type') === 'refresh_token'
      if (refresh) {
        assert.equal(b.get('refresh_token'), 'refresh-a')
        assert.equal(b.has('scope'), false)
        if (state.expired) return json({ error: 'invalid_grant' }, 400)
      } else {
        assert.equal(b.get('code'), 'single-use-code')
        assert.equal(b.get('redirect_uri'), state.logins.at(-1).get('redirect_uri'))
        assert.equal(
          createHash('sha256').update(b.get('code_verifier')).digest('base64url'),
          state.logins.at(-1).get('code_challenge'),
        )
      }
      state.latest = refresh ? 'b' : 'a'
      return json({
        id_token: 'identity',
        access_token: 'access-' + state.latest,
        token_type: 'Bearer',
        refresh_token: 'refresh-' + state.latest,
        scope: state.scope,
        expires_in: refresh ? 1200 : state.remaining,
      })
    }
    if (url === issuer + '/.well-known/openid-configuration')
      return json({ issuer, revocation_endpoint: issuer + '/api/accounts/oauth/revoke' })
    if (url === issuer + '/api/accounts/oauth/revoke') {
      assert.equal(o.body.get('token'), 'refresh-' + state.latest)
      assert.equal(o.body.get('client_id'), client)
      assert.equal(o.body.get('token_type_hint'), 'refresh_token')
      state.revoked = true
      return new Response('')
    }
    assert.equal(o.headers.Authorization, 'Bearer access-' + state.latest)
    if (url === resource + '/models')
      return json({
        models: [
          { slug: 'hidden', visibility: 'hide' },
          { slug: 'approved', display_name: 'Test model', visibility: 'list' },
        ],
      })
    assert.equal(url, resource + '/responses')
    state.sent = JSON.parse(o.body)
    if (state.limit)
      return json(
        { error: { code: 'subscription_sharing_usage_limit_exceeded', message: 'private error' } },
        429,
      )
    return new Response(stream)
  }
  const verify = async (token, id, nonce) => {
    assert.equal(token, 'identity')
    assert.equal(id, client)
    assert.equal(nonce, state.logins.at(-1).get('nonce'))
    return { sub: state.sub, email: 'demo@example.com' }
  }
  const opts = { storage, open, request, verify, path }
  return { chat: new ChatGPT(opts), opts, state }
}
test('loopback registration, authorized model, rotation, restart and logout', async () => {
  const { chat, state, opts } = await fixture()
  state.remaining = 30
  const result = await chat.action('login', { key: null })
  const key = result.active
  assert.ok(key && result.accounts[0].welcome)
  assert.doesNotMatch(JSON.stringify(result), /identity|refresh-|access-/)
  const login = state.logins[0]
  assert.equal(login.get('client_id'), 'dynamic_agent_client')
  assert.equal(login.get('agent_name_hint'), 'Forma CV')
  await chat.action('welcome')
  const reopened = new ChatGPT(opts)
  assert.equal((await reopened.action('status')).accounts[0].welcome, false)
  assert.deepEqual(await reopened.action('models', { key }), [{ slug: 'approved', name: 'Test model' }])
  assert.equal(state.latest, 'b')
  await assert.rejects(reopened.action('ask', { ...prompt, key, model: 'hidden' }))
  assert.equal(await reopened.action('ask', { ...prompt, key }), 'Öneri')
  assert.equal(state.sent.store, false)
  assert.equal(state.sent.stream, true)
  assert.equal(state.sent.model, 'approved')
  assert.equal(state.sent.input.at(-1).content, prompt.prompt)
  assert.equal(state.sent.tools, undefined)
  state.limit = true
  await assert.rejects(
    reopened.action('ask', { ...prompt, key }),
    (error) => publicError(error).includes('sınırına') && !publicError(error).includes('private'),
  )
  await reopened.action('usage')
  assert.ok(state.settings)
  const ended = await reopened.action('logout')
  assert.ok(state.revoked)
  assert.equal(ended.active, null)
  assert.equal(ended.accounts[0].connected, false)
  state.client = null
  await reopened.action('login', { key })
  const next = state.logins.at(-1)
  assert.equal(next.get('client_id'), client)
  assert.equal(next.get('ext_agent_host_id'), login.get('ext_agent_host_id'))
  assert.notEqual(next.get('state'), login.get('state'))
  assert.equal(next.has('agent_name_hint'), false)
})
test('identity only cannot use the plan, explicit new permission enables it', async () => {
  const { chat, state } = await fixture()
  state.scope = 'openid email profile'
  const { active: key, accounts } = await chat.action('login', { key: null })
  assert.equal(accounts[0].enabled, false)
  await assert.rejects(chat.action('models', { key }), /izni/)
  await assert.rejects(chat.action('ask', { ...prompt, key }), /izni/)
  assert.equal(state.calls.length, 1)
  state.scope = granted
  await chat.action('login', { key })
  assert.equal(state.logins[1].get('prompt'), 'consent')
  assert.equal(state.logins[1].get('id_token_hint'), 'identity')
  state.client = 'other'
  await assert.rejects(chat.action('login', { key }), /doğrulanamadı/)
  state.client = client
  state.sub = 'other'
  await assert.rejects(chat.action('login', { key }), /eşleşmedi/)
  assert.equal((await chat.action('status')).active, key)
})
test('declining or cancelling login does not attempt a token exchange', async () => {
  const { chat, state } = await fixture()
  state.denied = true
  await assert.rejects(chat.action('login', { key: null }), /verilmedi/)
  chat.open = () => chat.action('stop')
  await assert.rejects(chat.action('login', { key: null }), { name: 'AbortError' })
  assert.equal(state.calls.length, 0)
})
test('expired refresh redirects back to sign-in', async () => {
  const { chat, state } = await fixture()
  state.remaining = 1
  state.expired = true
  const { active: key } = await chat.action('login', { key: null })
  await assert.rejects(chat.action('models', { key }), /yeniden giriş/)
  assert.equal((await chat.action('status')).accounts[0].connected, false)
})
test('policy refusal preserves the active account and never exchanges the denied grant', async () => {
  const { chat, state } = await fixture()
  const previous = await chat.action('login', { key: null })
  const count = state.calls.length
  state.policy = true
  await assert.rejects(
    chat.action('login', { key: null }),
    (e) => isWorkspaceDenial(e) && publicError(e).includes('çalışma alanı'),
  )
  assert.equal(state.calls.length, count)
  assert.deepEqual(await chat.action('status'), previous)
  assert.equal(state.logins[1].has('id_token_hint'), false)
  assert.equal(state.logins[1].get('client_id'), 'dynamic_agent_client')
})
test('policy restrictions in HTTP error bodies are reported without passing remote error text to the UI', async () => {
  const { chat } = await fixture()
  const { active: key } = await chat.action('login', { key: null })
  chat.request = async () =>
    json({ detail: { error_code: '3p_delegated_access_policy_denied', message: 'sensitive' } }, 403)
  await assert.rejects(
    chat.action('models', { key }),
    (e) => isWorkspaceDenial(e) && !publicError(e).includes('sensitive'),
  )
})
test('SSE preserves split Turkish bytes and rejects incomplete output', async () => {
  const chunks = new ReadableStream({
    start(c) {
      for (const byte of Buffer.from(stream)) c.enqueue(Uint8Array.of(byte))
      c.close()
    },
  })
  assert.equal(await readStream(new Response(chunks), Error, Notice), 'Öneri')
  await assert.rejects(
    readStream(new Response(event({ type: 'response.output_text.delta', delta: 'partial' })), Error, Notice),
    /tamamlanmadı/,
  )
})
test('local signing fixture checks ID token identity, nonce, audience and expiry', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const issue = (exp) =>
    new SignJWT({ nonce: 'first' })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setSubject('test')
      .setAudience(client)
      .setIssuedAt()
      .setExpirationTime(exp)
      .sign(privateKey)
  const id = await issue('2m')
  assert.equal((await verifyIdentity(id, client, 'first', publicKey)).sub, 'test')
  await assert.rejects(verifyIdentity(id, client, 'other', publicKey))
  await assert.rejects(verifyIdentity(id, 'other', 'first', publicKey))
  await assert.rejects(verifyIdentity(await issue(1), client, 'first', publicKey))
})
