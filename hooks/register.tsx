import type { EngineInterface, Register, ThemeResult, ThemeSetArgs, Timer } from 'claude-code'
import { FINISHED_KEY, FRAMES, FRAME_MS, POLL_MS, STALE_MS, isDimFrame } from './flash'
import { ALT, LOOK, LOOK_DIM, SCENE_ID } from './look'
import { SCENE, SCENE_MOBILE } from './scene'

/** Sets the look; an app too old for message styles gets it without them. */
async function show($: EngineInterface, look: ThemeSetArgs): Promise<ThemeResult> {
  try {
    return await $.theme.set(look)
  } catch (error) {
    $.ui.log(`Rainy night without message styles: ${String(error)}`, { to: 'debug' })
    const { style: _style, ...rest } = look

    return $.theme.set(rest)
  }
}

// What this session has seen and the timers it runs. A reload starts them over.
let seen = 0
let watching: Timer | undefined
let flashing: Timer | undefined

function flash($: EngineInterface): void {
  flashing?.cancel()
  let frame = 0
  const timer = $.clock.every(FRAME_MS, () => {
    frame += 1

    if (frame >= FRAMES) {
      timer.cancel()
    }

    void show($, isDimFrame(frame) ? LOOK_DIM : LOOK).catch(error => {
      $.ui.log(`Rainy night could not flash: ${String(error)}`, { to: 'debug' })
    })
  })
  flashing = timer
}

/** Flashes if a turn has finished, in any session, since this one last looked. */
async function lookForFinished($: EngineInterface): Promise<void> {
  const at = await $.store.get(FINISHED_KEY)

  if (typeof at !== 'number' || at <= seen) {
    return
  }

  seen = at

  if ((await $.clock.now()) - at <= STALE_MS) {
    $.ui.log('a session finished: flashing its dot', { to: 'debug' })
    flash($)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await show($, LOOK)
    } catch (error) {
      $.ui.log(`Rainy night was not set: ${String(error)}`)
    }

    try {
      // What finished before this session opened is not news to it.
      const at = await $.store.get(FINISHED_KEY)
      seen = typeof at === 'number' ? at : 0
      watching?.cancel()
      watching = $.clock.every(POLL_MS, () => {
        void lookForFinished($).catch(error => {
          $.ui.log(`Rainy night could not look for finished sessions: ${String(error)}`, { to: 'debug' })
        })
      })
    } catch (error) {
      $.ui.log(`Rainy night will not flash: ${String(error)}`, { to: 'debug' })
    }

    return next(e)
  })

  // A turn that ended with an answer, in the main conversation: not a subagent's,
  // and not one the person stopped.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined && e.reason === 'answer') {
      try {
        await $.store.set(FINISHED_KEY, await $.clock.now())
      } catch (error) {
        $.ui.log(`Rainy night could not note a finished turn: ${String(error)}`, { to: 'debug' })
      }
    }

    return next(e)
  })

  // The painting is a still picture, so it is drawn as an image: nothing moves.
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    const isOurs = e.props.plugin === $.plugin.name && e.props.scene === SCENE_ID

    if (!isOurs || (e.surface !== 'desktop' && e.surface !== 'mobile')) {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return <Svg source={e.surface === 'mobile' ? SCENE_MOBILE : SCENE} alt={ALT} />
  })
}
