import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'pr-checks',
  component: 'AbovePrompt',
  requestId: 'pr-checks',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const START = { cwd: '/repo', surface: 'desktop', isInteractive: true } as const
const URL = 'https://github.com/acme/app/pull/12'

// Where every badge is drawn on the icon.
const BADGE = '<circle cx="17" cy="17"'

type Output = { exitCode: number; stdout: string; stderr: string }

// The command could not start at all.
const NOT_INSTALLED = null

const ok = (value: unknown): Output => ({ exitCode: 0, stdout: JSON.stringify(value), stderr: '' })
const fail = (stderr: string): Output => ({ exitCode: 1, stdout: '', stderr })
const buckets = (...names: string[]) =>
  ok(names.map((bucket, index) => ({ name: `${bucket}-${index}`, bucket })))

/** Stands for the engine and for gh; `world` is what gh answers right now. */
function setUp(on: On, checks: Output, view: Output | null = ok({ number: 12, url: URL, state: 'OPEN' })) {
  const world = { checks, view, calls: 0 }

  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.repo', () => ({
    value: { root: '/repo', remote: null, internal: false, name: null },
  }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.render', ($, e) => $.ui.resolve(e).Box({}))
  on('process.run', (_, e) => {
    const isView = e.argv[2] === 'view'
    if (isView) world.calls += 1
    const output = isView ? world.view : world.checks
    if (output === NOT_INSTALLED) return { deny: 'spawn gh ENOENT' }

    return { value: { ...output, isStdoutTruncated: false, isStderrTruncated: false } }
  })

  return world
}

const STATES = [
  ['running', ['pass', 'pending', 'pending'], 'Checks running, 1 of 3 done', 'warning'],
  ['failed', ['pass', 'fail'], '1 check failed: fail-1', 'error'],
  ['failed while others run', ['fail', 'pending'], '1 check failed: fail-0 (1 still running)', 'error'],
  ['canceled', ['pass', 'cancel'], '1 check failed: cancel-1', 'error'],
  ['many failed', ['fail', 'fail', 'fail'], '3 checks failed: fail-0, fail-1 and 1 more', 'error'],
  ['passed', ['pass', 'pass', 'skipping'], 'All 2 checks passed', 'success'],
  ['skipped', ['skipping'], 'All checks skipped', 'suggestion'],
] as const

for (const [name, given, words, color] of STATES) {
  test(`${name}: says so on every surface`, async ($, on) => {
    const clock = mock.clock(on)
    setUp(on, buckets(...given))
    await $.session.start(START)
    await clock.settle()

    for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
      const ui = await $.ui.mount({ ...BAND, surface })
      const text = await ui.find({ type: 'Text', text: words })
      expect(text?.text).toBe(words)
      expect(text?.props.color).toBe(color)
      expect((await ui.find({ type: 'Link' }))?.text).toBe('PR #12')
      const icons = await ui.findAll({ type: 'Svg' })
      expect(icons.length).toBe(surface === 'terminal' ? 0 : 1)
      for (const icon of icons) expect(String(icon.props.source)).toContain(BADGE)
      await ui.unmount()
    }
  })
}

test('a PR with no checks says so', async ($, on) => {
  const clock = mock.clock(on)
  setUp(on, fail("no checks reported on the 'topic' branch"))
  await $.session.start(START)
  await clock.settle()

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'No checks' })).toBeDefined()
  expect(String((await ui.find({ type: 'Svg' }))?.props.source)).toContain(BADGE)
  await ui.unmount()
})

for (const [name, view] of [
  ['no PR', fail('no pull requests found for branch "main"')],
  ['a merged PR', ok({ number: 12, url: URL, state: 'MERGED' })],
  ['gh missing', NOT_INSTALLED],
] as const) {
  test(`${name}: draws nothing`, async ($, on) => {
    const clock = mock.clock(on)
    setUp(on, buckets('pass'), view)
    await $.session.start(START)
    await clock.settle()

    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await ui.find({ type: 'Link' })).toBeUndefined()
    await ui.unmount()
  })
}

test('every state has an icon and a color of its own', async ($, on) => {
  const clock = mock.clock(on)
  const world = setUp(on, buckets('pending'))
  await $.session.start(START)
  await clock.settle()

  const desktop = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const terminal = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const icons = new Set<string>()
  const glyphs = new Set<string>()
  const iconColors = new Set<string>()
  const textColors = new Set<string>()
  for (const checks of [
    buckets('pending'),
    buckets('fail'),
    buckets('pass'),
    buckets('skipping'),
    fail("no checks reported on the 'topic' branch"),
  ]) {
    world.checks = checks
    await clock.advance(60_000)
    const source = String((await desktop.find({ type: 'Svg' }))?.props.source)
    const glyph = await terminal.find({ type: 'Text' })
    icons.add(source)
    glyphs.add(String(glyph?.text))
    iconColors.add(String(/stroke="(#\w+)"/.exec(source)?.[1]))
    textColors.add(String(glyph?.props.color))
  }

  expect(icons.size).toBe(5)
  expect(glyphs.size).toBe(5)
  expect(iconColors.size).toBe(5)
  expect(textColors.size).toBe(5)
  await desktop.unmount()
  await terminal.unmount()
})

test('follows checks from running to passed, then polls slowly', async ($, on) => {
  const clock = mock.clock(on)
  const world = setUp(on, buckets('pending'))
  await $.session.start(START)
  await clock.settle()
  expect(world.calls).toBe(1)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ text: /Checks running/ })).toBeDefined()

  world.checks = buckets('pass')
  await clock.advance(15_000)
  expect(world.calls).toBe(2)
  expect(await ui.find({ text: '1 check passed' })).toBeDefined()

  await clock.advance(45_000)
  expect(world.calls).toBe(2)
  await clock.advance(15_000)
  expect(world.calls).toBe(3)
  await ui.unmount()
})

test('keeps the last result through an outage and marks it', async ($, on) => {
  const clock = mock.clock(on)
  const world = setUp(on, buckets('pass', 'pass'))
  await $.session.start(START)
  await clock.settle()

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ text: /not updating/ })).toBeUndefined()

  world.view = fail('error connecting to api.github.com')
  await clock.advance(60_000)
  expect(await ui.find({ text: 'All 2 checks passed' })).toBeDefined()
  expect(await ui.find({ text: /not updating/ })).toBeDefined()

  world.view = ok({ number: 12, url: URL, state: 'OPEN' })
  await clock.advance(60_000)
  expect(await ui.find({ text: /not updating/ })).toBeUndefined()
  await ui.unmount()
})
