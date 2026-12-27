// Finds the small bright marks the flat shapes miss (raindrops and streaks on the
// glass, glints) and writes them as short strokes.
// node scripts/marks.mjs <room.rgb> <prefix> [count] [threshold]
// Reads <prefix>.sim.rgb from scripts/trace.mjs and writes <prefix>.marks.svg.
import { readFileSync, writeFileSync } from 'node:fs'
const [, , platePath, prefix, countArg = '400', tArg = '12'] = process.argv
const W = 1780, H = 1041, N = W * H
const plate = readFileSync(platePath), sim = readFileSync(`${prefix}.sim.rgb`)
const lum = (b, i) => 0.3 * b[i * 3] + 0.59 * b[i * 3 + 1] + 0.11 * b[i * 3 + 2]
// the plate, lightly smoothed so the dotted overlay does not read as drops
const L = new Float32Array(N)
for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; L[i] = (4 * lum(plate, i) + lum(plate, i - 1) + lum(plate, i + 1) + lum(plate, i - W) + lum(plate, i + W)) / 8 }
const T = Number(tArg)
const mask = new Uint8Array(N)
for (let i = 0; i < N; i++) if (L[i] - lum(sim, i) > T) mask[i] = 1
// keep clear of the repaired places, where there is nothing true to find
const skip = (x, y) => (x > 580 && x < 1470 && y > 410 && y < 630) || (x > 1675 && y > 860)
const seen = new Uint8Array(N), marks = []
for (let s = 0; s < N; s++) {
  if (!mask[s] || seen[s]) continue
  const stack = [s]; seen[s] = 1
  const px = []
  while (stack.length) {
    const i = stack.pop(); px.push(i)
    const x = i % W, y = (i / W) | 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
      const j = yy * W + xx
      if (mask[j] && !seen[j]) { seen[j] = 1; stack.push(j) }
    }
  }
  if (px.length < 2 || px.length > 70) continue
  let x0 = W, x1 = 0, y0 = H, y1 = 0, e = 0, r = 0, g = 0, b = 0
  for (const i of px) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; e += L[i] - lum(sim, i); r += plate[i * 3]; g += plate[i * 3 + 1]; b += plate[i * 3 + 2] }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1
  if (bw > 7 && bh > 7) continue // a patch, not a mark
  if (skip((x0 + x1) / 2, (y0 + y1) / 2)) continue
  // ends: the mean x of the top rows and of the bottom rows (or left and right, for a flat mark)
  const tall = bh >= bw
  const end = first => { let sx = 0, sy = 0, c = 0; for (const i of px) { const x = i % W, y = (i / W) | 0; const t = tall ? (first ? y - y0 : y1 - y) : (first ? x - x0 : x1 - x); if (t <= Math.max(0, (tall ? bh : bw) * 0.2)) { sx += x; sy += y; c++ } } return [sx / c + 0.5, sy / c + 0.5] }
  const a = end(true), z = end(false)
  const len = Math.hypot(z[0] - a[0], z[1] - a[1])
  const width = Math.max(1, Math.min(3, px.length / (len + 1)))
  marks.push({ a, z, width, e, col: [r / px.length, g / px.length, b / px.length], n: px.length })
}
marks.sort((p, q) => q.e - p.e)
const keep = marks.slice(0, Number(countArg))
// a few colours, two widths
const KC = 8
const cent = []
for (let k = 0; k < KC; k++) cent.push(keep[Math.floor((k + 0.5) * keep.length / KC)].col.slice())
const assign = new Int32Array(keep.length)
for (let it = 0; it < 12; it++) {
  const sum = cent.map(() => [0, 0, 0, 0])
  keep.forEach((m, i) => { let best = 0, bd = Infinity; cent.forEach((c, k) => { const d = (c[0] - m.col[0]) ** 2 + (c[1] - m.col[1]) ** 2 + (c[2] - m.col[2]) ** 2; if (d < bd) { bd = d; best = k } }); assign[i] = best; const t = sum[best]; t[0] += m.col[0]; t[1] += m.col[1]; t[2] += m.col[2]; t[3]++ })
  sum.forEach((t, k) => { if (t[3]) cent[k] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]] })
}
const classes = new Map()
keep.forEach((m, i) => {
  const c = cent[assign[i]].map(v => Math.min(255, Math.round(v * 1.12))) // a little lifted: the stroke is thin
  const key = [c[0], c[1], c[2], m.width > 1.7 ? 2 : 1].join(',')
  if (!classes.has(key)) classes.set(key, []); classes.get(key).push(m)
})
let out = '', count = 0
const hex = v => Math.round(v).toString(16).padStart(2, '0')
for (const [key, list] of classes) {
  const [r, g, b, wd] = key.split(',').map(Number)
  list.sort((p, q) => p.a[0] - q.a[0] || p.a[1] - q.a[1])
  let d = '', cx = 0, cy = 0
  for (const m of list) {
    const ax = Math.round(m.a[0]), ay = Math.round(m.a[1])
    let dx = Math.round(m.z[0]) - ax, dy = Math.round(m.z[1]) - ay
    if (dx === 0 && dy === 0) dy = 1
    const mx = ax - cx, my = ay - cy
    d += (d ? 'm' : 'M') + mx + (my < 0 ? '' : ' ') + my + (dx === 0 ? 'v' + dy : dy === 0 ? 'h' + dx : 'l' + dx + (dy < 0 ? '' : ' ') + dy)
    cx = ax + dx; cy = ay + dy; count++
  }
  out += `<path stroke="#${hex(r)}${hex(g)}${hex(b)}" stroke-width="${wd === 2 ? 2.2 : 1.3}" d="${d}"/>`
}
const svg = `<g fill="none" stroke-linecap="round" opacity=".85">${out}</g>`
writeFileSync(`${prefix}.marks.svg`, svg)
console.log(JSON.stringify({ found: marks.length, kept: count, classes: classes.size, chars: svg.length }))
