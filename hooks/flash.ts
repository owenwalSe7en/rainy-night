// A finished session's dot flashes green. The app draws that dot and a mod can't
// animate it, so the flash is the theme set again with the accent fill dim, then
// bright. Each session runs its own copy of this and sets only its own theme, so
// the one that finished leaves a note in the store, which every session shares, and
// whichever session the person has open sees it and flashes.

/** The store key holding when a turn last ended with an answer, in any session. */
export const FINISHED_KEY = 'finished'
/** How often a session looks for that note. */
export const POLL_MS = 1000
/** Half a flash: one flash a second, well under the three that troubles eyes. */
export const FRAME_MS = 500
/** Six flashes, ending on the bright green, which then stays. */
export const FRAMES = 12
/** A note older than this is old news, such as one found after the computer slept. */
export const STALE_MS = 10_000

/** Whether this step of a flash shows the dim green. The last is always bright. */
export const isDimFrame = (frame: number): boolean => frame < FRAMES && frame % 2 === 1
