// The pale book leaning at the front of the records, at the room's left. A jar hides one
// side of it in the painting, so the traced one is missing an edge. This is the whole
// book, painted over it: four straight sides, in the room's own colors and coordinates.
const shape = (fill, d) => `<path fill="${fill}" d="${d}"/>`

export const BOOK =
  `<g style="filter:blur(.8px)">` +
  shape('#0d0b09', 'M134 531h15l8 82h-14z') + // the window, where the traced book stuck out
  shape('#3b2519', 'M150 729l26-3 17 4 12 7-9 4 3 5-21 3-30 3z') + // its shadow on the desk
  shape('#281c15', 'M140 730l28-5 12 5 9 6-8 4 2 5-34 6z') +
  shape('#18120f', 'M118 742l36-11 12-1 7 6-6 5 1 4-14 4-36 3z') +
  shape('#221e1b', 'M87 547l10-5 32 199-9 3-15-88z') + // its thickness, on the dark side
  shape('#322e27', 'M90 552l5-2 12 66-3 9-6-29z') +
  shape('#7b6852', 'M97 542l37-9 31 192-36 16z') + // the cover
  shape('#83735b', 'M100 556l11-5 5 3 19-6 9 55-7 3 3 12-9 4-6-5-13 4z') + // paler in the light
  shape('#93836d', 'M116 560l12-3 5 31-6 4 2 11-7 2z') +
  shape('#70573e', 'M101 562l5 1 8 44-2 8-4-1z') + // worn along the spine
  shape('#6d614b', 'M112 633l9-6 7 3 5-8 9 4 6-3 17 102-36 16-9-55 6-4z') + // darker toward the desk
  shape('#7b6852', 'M135 640l8-2 7 41-6 6-4-14z') +
  shape('#5c5448', 'M121 691l8-9 6 3 4-9 10 5 8-4 8 48-36 16z') +
  shape('#51493c', 'M126 716l10-5 5 4 11-8 5 21-28 13z') +
  shape('#93836d', 'M97 542l37-9 1 4-14 4-9 1-14 5z') + // the lit top edge
  `<path fill="none" stroke="#a27e5a" stroke-width="1.2" stroke-linecap="round" d="M134.8 538l29.6 183"/>` + // and the side by the lamp
  `</g>`
