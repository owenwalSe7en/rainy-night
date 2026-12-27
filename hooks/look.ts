import type { ThemeColors, ThemeSetArgs } from 'claude-code'
import { makeColors } from './make-colors.js'

/** The scene's name, which the Backdrop hook reads as `e.props.scene`. */
export const SCENE_ID = 'rainy-night-desk'

export const ALT =
  'A painted desk by a rain-streaked window at night: an orange mushroom lamp, cups, a stack of records, books, city lights through the glass, and a black cat asleep on a cushion.'

// Every color here is sampled from the screenshot the look copies: a near-black
// sidebar, a slightly warmer black for the message box, soft white and gray text,
// and no color accent at all (its one button is plain gray). The one addition,
// asked for later, is the green of a finished session's dot.
const made = makeColors({
  label: 'Rainy night',
  only: 'dark',
  roles: {
    accent: '#bdbdbb',
    danger: '#e5484d',
    success: '#6fae6a',
    warning: '#e2a93b',
    pro: '#b48ad6',
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#101010',
        'surface-1': '#131211',
        'surface-2': '#1a1918',
        'surface-3': '#212121',
        'text-primary': '#f7f7f5',
        'text-secondary': '#d1d1d1',
        'text-muted': '#999999',
      },
    },
  },
})

/** What `makeColors` said about the palette's contrast; the tests read it. */
export const problems: readonly string[] = made.problems

const colors: ThemeColors = {
  ...made.theme,
  inputs: {
    ...made.theme.inputs,
    dark: {
      ...made.theme.inputs.dark,
      'bg-user-message': '#131211',
      'text-user-message': '#f7f7f5',
      'bg-assistant-message': '#101010',
      'text-assistant-message': '#f7f7f5',
    },
  },
}

/** The dot of a session that is done, and the dark half of its flash. */
export const DONE_GREEN = '#32d74b'
export const DONE_GREEN_DIM = '#123d19'

// The app paints that dot with its accent fill, so the fill alone is green and the
// rest of the accent stays gray. The same fill colors focus rings, ticked boxes and
// switches that are on, so those turn green with it.
const withFill = (fill: `#${string}`): ThemeColors => ({
  ...colors,
  inputs: {
    ...colors.inputs,
    dark: {
      ...colors.inputs.dark,
      'role-accent-fill': fill,
      'role-accent-fill-hover': fill,
      'role-accent-on': '#000000',
    },
  },
})

export const LOOK: ThemeSetArgs = {
  colors: withFill(DONE_GREEN),
  overrideColorScheme: 'dark',
  // The painting stays as it is behind the conversation: no blur, and only a
  // breath of the sidebar's black over it.
  backdrop: { scene: SCENE_ID, glass: { blur: 0, tint: '#101010', opacity: 0.08 } },
  style: {
    Text: { fontFamily: ['sans'] },
    // The person's words: the screenshot's message box, as a bubble.
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: '#131211f2',
      radius: 22,
      paddingX: 16,
      paddingY: 10,
      borderColor: '#434241',
      borderWidth: 1,
      shadow: { y: 2, blur: 12, color: '#00000080' },
    },
    // Claude's words sit on a soft dark card, so they read over the lamp and the lit windows.
    AssistantMessage: {
      color: 'text-assistant-message',
      backgroundColor: '#101010c7',
      radius: 18,
      paddingX: 16,
      paddingY: 12,
    },
    ToolUse: {
      backgroundColor: '#131211d9',
      radius: 10,
      paddingX: 10,
      borderColor: '#ffffff14',
      borderWidth: 1,
    },
  },
}

/** The same look with the done dot dimmed, for the other half of a flash. */
export const LOOK_DIM: ThemeSetArgs = { ...LOOK, colors: withFill(DONE_GREEN_DIM) }
