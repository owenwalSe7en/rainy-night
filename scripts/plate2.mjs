// Repaints the corner the two floating buttons covered: the cat's back and rump,
// with the red chair above it, in place of the smeared fill.
// Run in the same work folder, after plate.mjs: reads plate.rgb, writes plate2.rgb.
import { readFileSync, writeFileSync } from 'node:fs'
const W = 1520, H = 1041
const p = Buffer.from(readFileSync('plate.rgb'))
const backY = x => { // the cat's back line, carried on past where the button hid it
  const pts = [[1420, 848], [1460, 865], [1480, 881], [1496, 893], [1508, 905], [1516, 918], [1521, 932]]
  for (let i = 0; i + 1 < pts.length; i++) if (x <= pts[i + 1][0]) { const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return pts[i][1] + t * (pts[i + 1][1] - pts[i][1]) }
  return 932
}
let seed = 7
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
for (let y = 866; y < H; y++) for (let x = 1420; x < W; x++) {
  const by = backY(x)
  const d = y - by // below the line is cat
  const i = (y * W + x) * 3
  const n = (rnd() - 0.5) * 3
  const red = [80 + n, 30 + n * 0.5, 28 + n * 0.5], cat = [8 + n * 0.6, 4 + n * 0.5, 2 + n * 0.4], line = [24, 23, 20]
  let c
  if (d < -1.2) c = red
  else if (d < 1.2) c = line // the thin grey stroke along the back
  else c = cat
  // keep what the screenshot still showed outside the buttons and their glow
  const inB1 = x >= 1423 && x <= 1519 && y >= 870 && y <= 962, inB2 = x >= 1423 && x <= 1519 && y >= 959 && y <= 1041
  if (!(inB1 || inB2)) continue
  for (let k = 0; k < 3; k++) p[i + k] = Math.max(0, Math.min(255, Math.round(c[k])))
}
writeFileSync('plate2.rgb', p)
