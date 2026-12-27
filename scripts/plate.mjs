// Lifts the painting out of the screenshot: crops the pane, then paints over
// the heading, the composer, the two floating buttons and the rounded corners.
// Run in a work folder that holds shot.rgb: the screenshot as raw rgb24, 2000x1307
// (ffmpeg -i screenshot.webp -f rawvideo -pix_fmt rgb24 shot.rgb). Writes plate.rgb.
import { readFileSync, writeFileSync } from 'node:fs'
const SW = 2000
const src = readFileSync('shot.rgb')
const X0 = 401, Y0 = 165, W = 1520, H = 1041
const img = new Float32Array(W * H * 3)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) img[(y * W + x) * 3 + c] = src[((y + Y0) * SW + x + X0) * 3 + c]
const hole = new Uint8Array(W * H) // 1 = to be painted in by diffusion

const mark = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) hole[y * W + x] = 1 }

// rounded corners of the pane (radius about 14)
const R = 15
for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
  const out = (R - x - 0.5) ** 2 + (R - y - 0.5) ** 2 > (R - 1.5) ** 2
  if (out) { hole[y * W + x] = 1; hole[y * W + (W - 1 - x)] = 1; hole[(H - 1 - y) * W + x] = 1; hole[(H - 1 - y) * W + (W - 1 - x)] = 1 }
}
// the pane's own edge: a 1px lighter line all round
mark(0, 0, W, 1); mark(0, H - 1, W, H); mark(0, 0, 1, H); mark(W - 1, 0, W, H)

// the heading: bright text on dark glass
const lum = i => 0.299 * img[i * 3] + 0.587 * img[i * 3 + 1] + 0.114 * img[i * 3 + 2]
{
  const x0 = 985 - X0 - 12, x1 = 1345 - X0 + 14, y0 = 505 - Y0, y1 = 562 - Y0
  const text = new Uint8Array(W * H)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (lum(y * W + x) > 70) text[y * W + x] = 1
  for (let y = y0 - 4; y < y1 + 4; y++) for (let x = x0 - 4; x < x1 + 4; x++) {
    let near = 0
    for (let dy = -3; dy <= 3 && !near; dy++) for (let dx = -3; dx <= 3; dx++) if (text[(y + dy) * W + x + dx]) { near = 1; break }
    if (near) hole[y * W + x] = 1
  }
}
function diffuse() {
  let todo = []
  for (let i = 0; i < W * H; i++) if (hole[i]) todo.push(i)
  // onion-peel: fill from the rim inward with the mean of known neighbours
  const known = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) known[i] = hole[i] ? 0 : 1
  while (todo.length) {
    const next = [], fill = []
    for (const i of todo) {
      const x = i % W, y = (i / W) | 0
      let k = 0; const o = [0, 0, 0]
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
        const j = yy * W + xx
        if (known[j]) { o[0] += img[j * 3]; o[1] += img[j * 3 + 1]; o[2] += img[j * 3 + 2]; k++ }
      }
      if (k >= 3) fill.push([i, o[0] / k, o[1] / k, o[2] / k]); else next.push(i)
    }
    if (!fill.length) break
    for (const [i, r, g, b] of fill) { img[i * 3] = r; img[i * 3 + 1] = g; img[i * 3 + 2] = b; known[i] = 1 }
    todo = next
  }
}
diffuse()
// the composer panel (with its 1px edge) and the two floating buttons
const PX0 = 733 - X0, PY0 = 587 - Y0, PX1 = 1600 - X0, PY1 = 783 - Y0
mark(PX0, PY0, PX1, PY1)
mark(1834 - X0, 1046 - Y0, 1912 - X0, 1122 - Y0)
mark(1834 - X0, 1129 - Y0, 1912 - X0, 1205 - Y0)

// ---- the panel: the low tones by interpolation, then cloned glass texture
// Each column runs from the glass just above the panel to the sill just below it.
{
  const top = PY0 - 1, bot = PY1
  const avgRow = (x, y, n) => { const o = [0, 0, 0]; let k = 0; for (let d = 0; d < n; d++) for (let dx = -2; dx <= 2; dx++) { const xx = Math.min(W - 1, Math.max(0, x + dx)); const i = ((y + d) * W + xx) * 3; o[0] += img[i]; o[1] += img[i + 1]; o[2] += img[i + 2]; k++ } return o.map(v => v / k) }
  for (let x = PX0; x < PX1; x++) {
    const a = avgRow(x, top - 8, 8), b = avgRow(x, bot, 6)
    for (let y = PY0; y < PY1; y++) {
      const t = (y - PY0) / (PY1 - PY0)
      // glass keeps the tone above it for most of the way, then meets what stands on the sill
      const s = t < 0.84 ? 0 : ((t - 0.84) / 0.16) ** 2
      const dark = 1 - 0.12 * Math.sin(Math.PI * Math.min(1, t / 0.84))
      const i = (y * W + x) * 3
      for (let c = 0; c < 3; c++) img[i + c] = (a[c] * dark) * (1 - s) + b[c] * s
    }
  }
  // texture: the fine detail (rain streaks, grain) of the glass above, laid over the fill
  const band = PY1 - PY0
  const srcTop = PY0 - band - 6
  const blurAt = (x, y, r) => { const o = [0, 0, 0]; let k = 0; for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) { const yy = Math.min(H - 1, Math.max(0, y + dy)), xx = Math.min(W - 1, Math.max(0, x + dx)); const i = (yy * W + xx) * 3; o[0] += orig[i]; o[1] += orig[i + 1]; o[2] += orig[i + 2]; k++ } return o.map(v => v / k) }
  var orig = Float32Array.from(img)
  for (let y = PY0; y < PY1; y++) for (let x = PX0; x < PX1; x++) {
    const sy = srcTop + (y - PY0)
    const t = (y - PY0) / band
    const fade = t < 0.84 ? 1 : Math.max(0, 1 - (t - 0.84) / 0.14)
    const lo = blurAt(x, sy, 6)
    const i = (y * W + x) * 3, j = (sy * W + x) * 3
    for (let c = 0; c < 3; c++) {
      const detail = orig[j + c] - lo[c]
      img[i + c] = Math.max(0, img[i + c] + detail * 0.85 * fade)
    }
    hole[y * W + x] = 0
  }
  // soften the seam along the panel's edges
  for (const [ex0, ey0, ex1, ey1] of [[PX0 - 3, PY0 - 3, PX1 + 3, PY0 + 3], [PX0 - 3, PY1 - 3, PX1 + 3, PY1 + 3], [PX0 - 3, PY0, PX0 + 3, PY1], [PX1 - 3, PY0, PX1 + 3, PY1]]) mark(ex0, ey0, ex1, ey1)
}

diffuse()
const out = Buffer.alloc(W * H * 3)
for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(img[i])))
writeFileSync('plate.rgb', out)
console.log('plate', W, H)
