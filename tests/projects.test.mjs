import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { repositories } from '../desktop/github.mjs'
import { buildRequest } from '../desktop/inference.mjs'
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { githubSource, suggested, projectCV, projectDetails, findProjects } =
  await vite.ssrLoadModule('/src/projects.ts')
const { sample } = await vite.ssrLoadModule('/src/model.ts')
await vite.close()
const source = 'demo'
const fixture = ['camera', 'tracker', 'photo-bot', 'other'].map((name, i) => ({
  name,
  owner: { login: source },
  private: i === 2,
  description: 'A test app.',
  language: 'TypeScript',
}))
const signal = new AbortController().signal
const data = fixture
  .slice(0, 3)
  .map((r) => ({
    id: 'demo/' + r.name,
    title: r.name,
    summary: r.description,
    language: r.language,
    private: r.private,
  }))
test('GitHub source accepts only GitHub links and orders the matching projects', () => {
  const prompt = 'Projeleri github.com/demo adresinden Tracker, camera ve photo-bot ile değiştir.'
  assert.equal(githubSource(prompt), source)
  assert.equal(githubSource('https://github.com/demo/camera/tree/main'), 'demo/camera')
  assert.equal(githubSource('https://notgithub.com/demo'), '')
  assert.deepEqual(suggested(data, source, prompt), ['demo/tracker', 'demo/camera', 'demo/photo-bot'])
})
test('GitHub client limits requests to public owner repositories until private access is requested', async () => {
  const calls = []
  const publicApi = async (path) => {
    calls.push(path)
    return fixture
  }
  const privateApi = async (path) => {
    calls.push(path)
    return path === 'user' ? { login: 'demo' } : fixture
  }
  const result = await repositories({ source }, signal, { publicApi, privateApi })
  assert.equal(result.length, 3)
  assert.ok(result.every((r) => !r.private))
  assert.equal(calls.length, 1)
  assert.ok(calls[0].startsWith('users/demo/repos?'))
  const all = await repositories({ source, private: true }, signal, { publicApi, privateApi })
  assert.equal(all.length, 4)
  await assert.rejects(
    repositories({ source: 'someone', private: true }, signal, { publicApi, privateApi }),
    /kendi hesabınız/,
  )
  const count = calls.length
  for (const bad of [
    '../user',
    'https://example.com/a',
    'demo/..',
    'demo/user?token=secret',
    '--help',
    'demo/repo/path',
    'demo/foo#test',
  ]) {
    await assert.rejects(repositories({ source: bad }, signal, { publicApi, privateApi }))
  }
  assert.equal(calls.length, count)
})
test('README snippets skip images, setup notes, code and credential-like lines', async () => {
  const r = await repositories({ source: 'demo/camera', readme: true }, signal, {
    publicApi: async (path, raw) => {
      assert.equal(path, 'repos/demo/camera/readme')
      assert.equal(raw, true)
      return '# Camera\n![Photo](https://example.org/file.png)\nPhoto selection.\napi_key=private\n## Installation\nsetup text'
    },
  })
  assert.match(r, /Photo selection/)
  assert.doesNotMatch(r, /example.org|private|setup text/)
})
test('project replies can only edit titles and descriptions for the approved source set', () => {
  const changes = [
    {
      op: 'projects',
      items: data.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.summary,
        url: 'https://wrong.example',
      })),
    },
  ]
  const updated = projectDetails(data, changes)
  assert.deepEqual(updated, data)
  assert.throws(() => projectDetails(data, [{ op: 'projects', items: changes[0].items.slice(0, 2) }]))
  const cv = sample()
  const result = projectCV(cv, 'all', updated, 'Personal Projects')
  assert.equal(result.sections.length, cv.sections.length + 1)
  assert.ok(result.sections.at(-1).entries[0].text.includes('https://github.com/demo/camera'))
  assert.equal(projectCV(result, 'all', updated, 'Personal Projects').sections.length, result.sections.length)
  assert.throws(() => projectCV(result, 'jobs', updated, 'Personal Projects'))
  const body = JSON.parse(
    buildRequest({
      model: 'test',
      mode: 'pdf',
      prompt: 'Write summaries',
      history: [],
      context: { scope: 'githubProjects', repositories: data },
    }),
  )
  assert.match(body.instructions, /verified GitHub/)
  assert.doesNotMatch(body.instructions, /"op":"line"/)
})
test('two-column PDF detects the project region and preserves the following section', () => {
  const line = (x, y, text, size = 9) => ({
    x,
    y,
    text,
    size,
    width: 195,
    color: '#222',
    bold: size > 10,
    ids: [y],
  })
  const view = {
    width: 595,
    height: 842,
    lines: [
      line(310, 360, 'PERSONAL PROJECTS ', 14),
      line(28, 390, 'Unrelated'),
      line(310, 390, 'old project'),
      line(310, 540, 'LANGUAGES', 14),
      line(310, 576, 'English'),
    ],
  }
  const box = findProjects(view)
  assert.deepEqual(
    box.lines.map((l) => l.text),
    ['old project'],
  )
  assert.ok(box.top > 360 && box.bottom < 540)
  assert.equal(findProjects({ ...view, rotated: true }), undefined)
  assert.equal(findProjects({ ...view, lines: [...view.lines, line(310, 710, 'Projects', 14)] }), undefined)
})
