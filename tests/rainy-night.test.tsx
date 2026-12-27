import type { On, ThemeSetArgs } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { FINISHED_KEY, FRAMES, FRAME_MS, POLL_MS } from '../hooks/flash'
import { ALT, DONE_GREEN, DONE_GREEN_DIM, LOOK, SCENE_ID, problems } from '../hooks/look'
import { checkColors } from '../hooks/make-colors.js'
import { BAND, SCENE, SCENE_MOBILE } from '../hooks/scene'

const GLASS = { blur: 0, tint: '#101010', opacity: 0.08 } as const

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

/** Stands for the engine beneath the mod: a theme that records each set. */
function engine(on: On, refuseStyle = false, stored: Record<string, unknown> = {}) {
  const themes: ThemeSetArgs[] = []
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.store(on, stored)
  on('ui.log', () => ({ value: undefined }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('theme.set', (_, e) => {
    if (refuseStyle && e.style !== undefined) {
      throw new Error('style is not taken here')
    }
    themes.push(e)

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  return Object.assign(themes, { clock })
}

const fillOf = (theme: ThemeSetArgs | undefined) => theme?.colors?.inputs.dark?.['role-accent-fill']

const TURN = { answer: 'done', durationMs: 10, isAborted: false, turnId: 't1', reason: 'answer' } as const

const sceneOf = (theme: ThemeSetArgs | undefined) =>
  theme?.backdrop !== undefined && 'scene' in theme.backdrop ? theme.backdrop : undefined

test('every session starts in the look: dark, its palette, the painting under clear glass', async ($, on) => {
  const themes = engine(on)
  await $.session.start(START)

  expect(themes).toHaveLength(1)
  expect(themes[0]?.overrideColorScheme).toBe('dark')
  expect(themes[0]?.colors?.label).toBe('Rainy night')
  expect(themes[0]?.colors?.inputs.light).toBeUndefined()
  expect(sceneOf(themes[0])?.scene).toBe(SCENE_ID)
  expect(sceneOf(themes[0])?.glass).toEqual(GLASS)
  expect(themes[0]?.style?.UserMessage).toBeDefined()
  expect(themes[0]?.style?.AssistantMessage).toBeDefined()
})

test('an app that takes no message styles still gets the colors and the scene', async ($, on) => {
  const themes = engine(on, true)
  await $.session.start(START)

  expect(themes).toHaveLength(1)
  expect(themes[0]?.style).toBeUndefined()
  expect(sceneOf(themes[0])?.scene).toBe(SCENE_ID)
})

test('the backdrop draws the painting as a still picture, fitted to each surface', async ($, on) => {
  engine(on)

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({
      plugin: 'rainy-night',
      surface,
      component: 'Backdrop',
      requestId: 'backdrop',
      props: { scene: SCENE_ID, plugin: 'rainy-night', glass: GLASS },
    })
    const svg = await ui.find({ type: 'Svg' })
    expect(svg?.props.alt).toBe(ALT)
    // A still picture: drawn as an image, with nothing that moves.
    expect(svg?.props.isInteractive).toBeUndefined()
    expect(String(svg?.props.source)).not.toMatch(/@keyframes|<animate/)
    // The desktop gets the band the sidebar sits on; a phone gets the painting alone.
    expect(svg?.props.source).toBe(surface === 'desktop' ? SCENE : SCENE_MOBILE)
    await ui.unmount()
  }
})

test("the backdrop leaves another mod's scene alone", async ($, on) => {
  engine(on)

  const ui = await $.ui.mount({
    plugin: 'rainy-night',
    surface: 'desktop',
    component: 'Backdrop',
    requestId: 'backdrop',
    props: { scene: SCENE_ID, plugin: 'someone-else', glass: false },
  })
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await ui.unmount()
})

test('the palette paints on Desktop and the scene stays within what the app will draw', () => {
  expect(problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  // A name the design system does not have paints nothing and says nothing.
  expect(checkColors(LOOK.colors).filter(line => line.includes("isn't a theme color name"))).toEqual([])

  for (const scene of [SCENE, SCENE_MOBILE]) {
    // The app writes a still scene out again and leaves it blank past 131,072 characters.
    expect(scene.replace(/<([a-zA-Z]+)([^<>]*)\/>/g, '<$1$2></$1>').length).toBeLessThan(130_000)
    expect(scene).not.toMatch(/<image|href|data:|base64|foreignObject|@import|@font-face/)
    // No backslash, no bare ampersand, no comment: each can get a scene refused.
    expect(scene).not.toMatch(/[\\&]|<!--/)
    expect(scene.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="')).toBe(true)
    expect(scene.endsWith('</svg>')).toBe(true)
  }
})

test('the desktop scene draws more of the room where the sidebar sits', () => {
  expect(SCENE).toContain(`viewBox="0 0 ${BAND + 1520} 1041" preserveAspectRatio="xMinYMid slice"`)
  // One picture across both, so no join can show where the painting begins.
  expect(SCENE.match(/<svg /g)).toHaveLength(2)
  expect(SCENE).toContain(`<svg width="${BAND + 1520}" height="1041"`)
  expect(SCENE_MOBILE).toContain(`viewBox="${BAND} 0 1520 1041" preserveAspectRatio="xMidYMid slice"`)
})

test("a finished session's dot is green while the rest of the accent stays gray", async ($, on) => {
  const themes = engine(on)
  await $.session.start(START)

  expect(fillOf(themes[0])).toBe(DONE_GREEN)
  expect(themes[0]?.colors?.inputs.dark?.['role-accent-300']).toMatch(/^#([0-9a-f]{2})\1[0-9a-f]{2}$/)
})

test('a finished turn flashes the dot six times and leaves it bright green', async ($, on) => {
  const themes = engine(on)
  await $.session.start(START)
  await $.turn.complete(TURN)
  await themes.clock.advance(POLL_MS + FRAMES * FRAME_MS)

  const flashed = themes.slice(1).map(fillOf)
  expect(flashed).toHaveLength(FRAMES)
  expect(flashed.filter(fill => fill === DONE_GREEN_DIM)).toHaveLength(6)
  expect(flashed[0]).toBe(DONE_GREEN_DIM)
  expect(flashed.at(-1)).toBe(DONE_GREEN)

  // The same finish is not flashed again.
  await themes.clock.advance(30_000)
  expect(themes).toHaveLength(1 + FRAMES)
})

test('what finished before this session opened does not flash', async ($, on) => {
  const themes = engine(on, false, { [FINISHED_KEY]: 999_000 })
  await $.session.start(START)
  await themes.clock.advance(30_000)

  expect(themes).toHaveLength(1)
})

test("a stopped turn and a subagent's turn do not flash", async ($, on) => {
  const themes = engine(on)
  await $.session.start(START)
  await $.turn.complete({ ...TURN, reason: 'aborted', isAborted: true })
  await $.turn.complete({ ...TURN, agentId: 'helper' })
  await themes.clock.advance(30_000)

  expect(themes).toHaveLength(1)
})
