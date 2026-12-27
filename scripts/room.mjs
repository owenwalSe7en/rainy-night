// Carries the painting on to the left, for the part of the window the sidebar covers
// while it is open and that shows when it is closed. Each thing the old edge cut off
// (window frame, sill, desk, lamp, stack of magazines) goes on from the painting's own
// pixels, lit by the lamp and falling off away from it.
// Run in the work folder after plate2.mjs: reads plate2.rgb (1520 by 1041), writes
// room.rgb (1780 by 1041). Coordinates below are the painting's: the new part is x < 0.
import { readFileSync, writeFileSync } from 'node:fs'

const W = 1520, H = 1041, E = 260, RW = W + E
const src = readFileSync('plate2.rgb')
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t)
const scale = (a, k) => a.map(n => n * k)
const ease = t => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u) }
/** 0..span and back again, so a stretch repeats with no join. */
const fold = (v, span) => { const k = ((v % (2 * span)) + 2 * span) % (2 * span); return k <= span ? k : 2 * span - k }

// ---- the painting, without the thin border and round corners of the window it was in
const img = Float32Array.from(src)
const raw = (x, y) => { const i = (y * W + x) * 3; return [img[i], img[i + 1], img[i + 2]] }
const put = (x, y, v) => { const i = (y * W + x) * 3; img[i] = v[0]; img[i + 1] = v[1]; img[i + 2] = v[2] }
for (let y = 0; y < H; y++) { for (let x = 0; x < 4; x++) put(x, y, raw(7 - x, y)); for (let x = W - 6; x < W; x++) put(x, y, raw(2 * (W - 6) - 1 - x, y)) }
for (let x = 0; x < W; x++) for (let y = H - 3; y < H; y++) put(x, y, raw(x, 2 * (H - 3) - 1 - y))
for (let y = 0; y < 14; y++) for (let x = 0; x < 14 - y; x++) put(x, y, raw(x, 28 - y))
for (let y = H - 14; y < H; y++) for (let x = 0; x < 14 - (H - 1 - y); x++) put(x, y, raw(28 - x, y))

// Where words covered the window, their repaired strokes are a touch darker than the glass
// around them. Even out the near-black there, leaving what is lit alone.
{
  const X0 = 332, Y0 = 396, X1 = 1212, Y1 = 640, R = 16, bw = X1 - X0, bh = Y1 - Y0
  const weigh = Float32Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / 98))
  const place = i => ((Y0 + ((i / bw) | 0)) * W + X0 + (i % bw)) * 3
  const dark = Float32Array.from({ length: bw * bh }, (_, i) => { const p = place(i); return ease((44 - (img[p] * 0.3 + img[p + 1] * 0.59 + img[p + 2] * 0.11)) / 12) })
  const blur = from => [[1, 0], [0, 1]].reduce((g, [dx, dy]) => Float32Array.from(g, (_, i) => {
    const x = i % bw, y = (i / bw) | 0
    let sum = 0
    for (let r = -R; r <= R; r++) { const xx = x + r * dx, yy = y + r * dy; if (xx >= 0 && yy >= 0 && xx < bw && yy < bh) sum += weigh[r + R] * g[yy * bw + xx] }
    return sum
  }), from)
  const total = blur(dark)
  for (let c = 0; c < 3; c++) {
    const even = blur(dark.map((d, i) => d * img[place(i) + c]))
    for (let i = 0; i < dark.length; i++) {
      const x = i % bw, y = (i / bw) | 0, inside = ease(Math.min(x, y, bw - 1 - x, bh - 1 - y) / 26)
      if (total[i] > 1) img[place(i) + c] += (even[i] / total[i] - img[place(i) + c]) * dark[i] * inside * 0.85
    }
  }
}

/** The painting at a point between pixels. */
function at(x, y) {
  const cx = clamp(x, 0, W - 1.001), cy = clamp(y, 0, H - 1.001), x0 = Math.floor(cx), y0 = Math.floor(cy), fx = cx - x0, fy = cy - y0
  return mix(mix(raw(x0, y0), raw(x0 + 1, y0), fx), mix(raw(x0, y0 + 1), raw(x0 + 1, y0 + 1), fx), fy)
}
/** The average colour of a stretch of a row. */
const row = (x0, x1, y) => { const s = [0, 0, 0]; for (let x = x0; x < x1; x++) raw(x, clamp(Math.round(y), 0, H - 1)).forEach((n, c) => (s[c] += n)); return scale(s, 1 / (x1 - x0)) }

// ---- smooth noise, the same every run
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647 - 58); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
function noise(x, y, s) {
  const x0 = Math.floor(x), y0 = Math.floor(y), u = ease(x - x0), v = ease(y - y0)
  const a = hash(x0, y0, s) * (1 - u) + hash(x0 + 1, y0, s) * u, b = hash(x0, y0 + 1, s) * (1 - u) + hash(x0 + 1, y0 + 1, s) * u
  return a * (1 - v) + b * v
}
/** Brushy noise around 0, about -1 to 1. */
const brush = (x, y, s) => (noise(x, y, s) * 0.65 + noise(x * 2.3 + 9, y * 2.3 + 4, s + 1) * 0.35) * 2 - 1

// ---- the new part, back to front
const out = new Float32Array(RW * H * 3)
const get = (x, y) => { const i = (y * RW + x + E) * 3; return [out[i], out[i + 1], out[i + 2]] }
const set = (x, y, v) => { const i = (y * RW + x + E) * 3; out[i] = v[0]; out[i + 1] = v[1]; out[i + 2] = v[2] }
/** How much of the lamp's light reaches a point left of the painting. */
const lampAt = x => Math.exp(x / 125)

// The glass: the right-hand window, turned about, as a pane of the same row of windows.
const FRAME = 46
function glass(x, y) {
  const sx = 1116 + (-FRAME - 1 - x)
  let sy = y - 5
  if (sy > 430) sy = 300 + fold(sy - 300, 130)
  sy = Math.max(sy, 0)
  let v = at(sx, sy)
  // Its lit window sits in plain view on the right, so here the wall is dark instead.
  const inside = Math.min(sx - 1216, 1298 - sx, sy - 198, 268 - sy)
  if (inside > 0) v = mix(v, at(sx - 4, sy + 72), ease(inside / 6))
  return v
}
for (let y = 0; y < 640; y++) for (let x = -E; x < -FRAME; x++) set(x, y, glass(x, y))
// Two others are lit, one above the other.
for (const [cx, cy, fx, fy, k] of [[-176, 236, 1363, 315, 0.95], [-176, 330, 1363, 400, 0.8]]) {
  for (let y = -40; y <= 40; y++) for (let x = -34; x <= 34; x++) {
    const t = ease((30 - Math.abs(x)) / 9) * ease((38 - Math.abs(y)) / 9) * k
    if (t > 0) set(cx + x, cy + y, get(cx + x, cy + y).map((n, c) => Math.max(n, n + (at(fx - x, fy + y)[c] - n) * t)))
  }
}
// The foot of the pane, and the warm light that reaches the glass beside the frame.
for (let y = 626; y < 640; y++) for (let x = -E; x < -FRAME; x++) set(x, y, mix(get(x, y), row(720, 880, y - 1), ease((y - 625) / 6)))

// The upright between the two windows: the painting shows its right half.
for (let y = 0; y < 640; y++) for (let x = -FRAME; x < 0; x++) {
  const m = -1 - x
  let v
  if (y < 376 || y > 552) v = at(m, y)
  else { const t = clamp((y - 376) / 140, 0, 1); v = mix(at(m, 375 - fold(y - 376, 40)), at(m, 553 + fold(552 - y, 60)), t) }
  set(x, y, mix(v, get(-FRAME - 1, y), x < -FRAME + 2 ? 0.4 : 0))
}

// Rail, sill and desk. Beside the join they are the painting turned about, which joins
// it exactly; further out, stretches of the same rail, sill and desk from elsewhere in
// it, shaded to the light at that distance.
const lum = v => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11
const near = [], far = []
for (let y = 0; y < H; y++) {
  near[y] = y < 702 ? row(3, 30, y) : row(4, 13, y)
  far[y] = row(720, 880, y > 740 ? y + 3 : y)
}
// The lamp's foot and the glints beside it are not the desk's own colour.
for (let y = 709; y < 777; y++) near[y] = mix(near[708], [107, 71, 49], ease((y - 708) / 50))
const EDGE_AT = x => 777 + 0.013 * x // the desk's front edge runs very slightly downhill
for (let y = 640; y < 800; y++) for (let x = -E; x < 0; x++) {
  const k = lampAt(x), m = -1 - x
  let v
  if (y < 700) {
    // Rail and sill, from just right of the lamp's stem.
    const sx = 97 + fold(-x - FRAME, 27), g = at(sx, y), mean = lum(row(97, 125, y))
    v = scale(mix(far[y], near[y], k), clamp(lum(g) / Math.max(8, mean), 0.6, 1.5) * (1 + 0.1 * brush(x / 30, y / 7, 3)))
    if (y > 688) v = mix(v, scale(mix(far[700], near[700], k), 1), ease((y - 688) / 12))
  } else {
    const sx = 152 + fold(-x + 30, 172), sy = Math.max(748, y + EDGE_AT(sx) - EDGE_AT(x))
    const bx = 722 + fold(-x + 20, 154), by = clamp(y, 704, 752), front = ease((y - 742) / 14)
    const grain = lum(at(bx, by)) / Math.max(6, lum(row(720, 880, by))) * (1 - front) + lum(at(sx, sy)) / Math.max(6, lum(row(152, 324, sy))) * front
    const base = mix(far[Math.min(y, 773)], near[Math.min(y, 773)], k)
    v = scale(base, clamp(1 + 0.9 * (grain - 1), 0.62, 1.7) * (1 + 0.1 * brush(x / 40, y / 6, 8)))
    // The lit front edge and the dark under it.
    const under = y - EDGE_AT(x)
    if (under > -4) v = mix(v, scale(at(sx, sy), mix([0.62], [1.05], k)[0]), ease((under + 4) / 3))
  }
  // The painting itself, turned about, for the first stretch.
  const clear = y < 686 ? 44 : y < 709 ? 44 - (y - 686) * 1.3 : y < 718 ? (718 - y) * 1.6 : y < 738 ? 0 : y < 754 ? 9 : 40
  if (clear) v = mix(at(Math.min(m, clear), y), v, clear > 20 ? ease((m - clear + 16) / 15) : ease(m / (clear + 8)))
  set(x, y, v)
}

// Under the desk: the dark cabinet the painting shows on the stack's other side.
for (let y = 780; y < H; y++) for (let x = -E; x < 0; x++) {
  const v = at(246 + fold(-x - 128, 80), y), t = ease((y - 784) / 14)
  const beside = mix(at(Math.min(-1 - x, 40), y), v, y < 800 ? ease((-x - 2) / 34) : 1)
  set(x, y, mix(get(x, y), scale(beside, 1 + 0.06 * brush(x / 30, y / 30, 21)), t))
}

// ---- the stack of magazines, whose left half the old edge cut off
// The cover on top is a slanted rectangle, so its missing half is the half that shows,
// turned right round. Both halves are dark along the join, so they meet unseen.
const top = x => 800.5 + 0.083 * x // the back edge of the cover on top
const lip = x => 902 + 0.083 * x // its front edge
const BACK = -46, CORNER = -152 // where the cover's far corner and left corner are
const leftOf = y => BACK + (CORNER - BACK) * clamp((y - top(BACK)) / (lip(CORNER) - top(BACK)), 0, 1)
function cover(x, y) {
  const wx = 3 * brush(x / 22, y / 14, 61), wy = 3 * brush(x / 22, y / 14, 71)
  const turned = at(-x + 1 + wx, clamp(1702 - y + wy, 802, 901))
  // Its paint is a little duller, being further from the lamp, and its white is smaller.
  const l = lum(turned), dull = scale(mix(turned, [l, l, l * 0.94], 0.18), l > 90 ? 0.74 : 0.9)
  // The spot of orange the edge cut through is rounded off; the rest carries straight on.
  const spot = Math.abs(y - 839) < 16 && x > -10 ? 1 / Math.sqrt(Math.max(0.05, 1 - (x / 10) ** 2)) : 1
  const own = spot > 1 ? at(2, 839 + clamp((y - 839) * spot, -16, 16)) : at(fold(-1 - x, 9), y - 0.083 * x)
  return mix(own, dull, ease((-x - 1) / 20))
}
/** The front of the stack: long level edges, so the short stretch that shows is drawn out. */
function layers(x, y) {
  const sx = 2 + 40 * ease(clamp(-x / 175, 0, 1) * 0.5) * 2
  return at(clamp(sx, 0, 42), clamp(y - 0.07 * (x - 0) + 0.02 * sx + 1.6 * brush(x / 38, y / 60, 91) * ease(-x / 30), 0, H - 1))
}
const ends = [] // each magazine ends where it was dropped
for (let y = 890, i = 0; y < H + 20; i++) { const tall = 6 + 9 * hash(i, 3, 17); ends.push([y, y + tall, CORNER + 3 + 15 * (hash(i, 5, 41) - 0.55) - 0.03 * (y - 890)]); y += tall }
for (let y = 780; y < H; y++) for (let x = -E; x < 0; x++) {
  if (y < top(x) - 1) continue
  if (y < lip(x)) {
    const inside = x - leftOf(y)
    if (inside < 0) continue
    const rim = Math.min(inside / 1.4, y - top(x), lip(x) - y)
    const v = mix([92, 87, 74], cover(x, y), ease((rim - 0.1) / 2.2))
    // Beside the join the painting has its own edges.
    set(x, y, mix(get(x, y), mix(cover(x, y), v, ease((-x - 2) / 14)), ease(inside / 1.5) * ease(y - top(x) + 1)))
    continue
  }
  const u = y - 0.083 * x, slab = ends.find(e => u < e[1]) ?? ends[ends.length - 1]
  const inside = x - slab[2] - 2 * brush(1, y / 3, 13)
  if (inside < 0) continue
  const shade = 0.66 + 0.34 * Math.exp(x / 90)
  let v = scale(layers(x, y), shade * (1 + 0.22 * brush(x / 24, y / 3, 51) * ease(-x / 24)))
  if (inside < 4 && hash(slab[0] | 0, 1, 7) > 0.35) v = mix([58, 54, 46], v, inside / 4)
  if (y - lip(x) < 5) v = mix(v, scale(v, 0.5 + 0.1 * (y - lip(x))), ease(-x / 12))
  set(x, y, mix(get(x, y), v, ease(inside / 1.5)))
}

// ---- the records leaning at the far right, turned about, against this end of the desk
const SLEEVES = [[1380, 533], [1369, 581], [1381, 594], [1390, 602], [1384, 632], [1380, 651], [1371, 685], [1364, 724], [1385, 740], [1410, 740], [1492, 740], [1509, 745], [1521, 745], [1521, 505], [1509, 502], [1435, 493], [1430, 505], [1422, 509], [1407, 517], [1397, 524], [1390, 530]]
function within(x, y, poly) {
  let hit = false, near2 = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [x1, y1] = poly[j], [x2, y2] = poly[i]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) hit = !hit
    const t = clamp(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2), 0, 1)
    near2 = Math.min(near2, Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)))
  }
  return hit ? near2 : -near2
}
for (let y = 728; y < 766; y++) for (let x = -E; x < -84; x++) { // their shadow on the desk
  const k = ease((766 - y) / 24) * ease((y - 728) / 14) * ease((-84 - x) / 34)
  set(x, y, scale(get(x, y), 1 - 0.66 * k))
}
// A jar stands in front of them in the painting; where it did, the sleeve goes on.
const WHOLE = SLEEVES.filter(([x, y]) => x > 1392 || y < 590 || y > 680)
for (let y = 488; y < 750; y++) for (let x = -E; x < -90; x++) {
  const sx = W - 6 - (x + E), d = within(sx, y, WHOLE)
  if (d <= -1) continue
  const own = within(sx, y, SLEEVES)
  let v = at(sx, y)
  if (own < 2 && y > 581 && y < 690) {
    // The pale sleeve carries on down behind the grey one, from the stretch above it.
    const up = 580 - fold(y - 581, 36), side = sx - (1369 - (y - 581) * 0.028)
    v = mix(scale(at(1383 - (up - 533) * 0.25 + side, up), 0.96 - (y - 581) * 0.0032), v, ease(own / 2))
  }
  set(x, y, mix(get(x, y), v, ease((d + 1) / 2)))
}

// ---- the lamp
const STEM = 71
/** A smooth curve through points. */
function curve(points, steps = 10) {
  const made = []
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      made.push([0, 1].map(c => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3)))
    }
  }
  return [...made, points[points.length - 1]]
}
// The shade's right side as painted; its left is the same, turned about the stem.
const SIDE = [[120, 383.5], [142, 385], [158, 389], [176, 397], [194, 411], [209, 428], [221, 447], [228, 465], [231, 482], [228, 497], [218, 507], [202, 512.5], [180, 515.5], [150, 517.5], [120, 518.5]]
const SHADE = curve(SIDE)
for (let y = 380; y <= 522; y++) for (let x = -100; x < 0; x++) {
  const mx = 2 * STEM - x, d = within(mx, y, SHADE)
  if (d <= -1) continue
  // The shade's own right side, short of its bright rim, stretched over the left.
  const t = clamp(-x / 90, 0, 1), sx = 142 + t * 58, sy = 450 + (y - 450) * (1 - 0.1 * t)
  const v = scale(mix(at(fold(-1 - x, 14), y), at(sx, clamp(sy, 392, 511)), ease(-x / 62)), 1 - 0.05 * t * t)
  const low = clamp((y - 500) / 18, 0, 1), rounded = scale(v, 1 - 0.1 * low * t - 0.2 * ease((9 - d) / 10) * t)
  set(x, y, mix(get(x, y), rounded, ease((d + 1) / 2)))
}
// The tip of its foot, which was cut off, with the dark rim under it and its shadow.
const FOOT = curve([[12, 715.5], [4, 716.6], [-4, 718.6], [-10, 721.4], [-12.5, 724.4], [-10, 727], [-4, 729], [4, 730.6], [12, 731.4]])
const RIM = curve([[12, 726], [0, 725], [-11, 724.6], [-11.5, 727.6], [-7, 731.6], [2, 735], [12, 737.4]])
for (let y = 712; y < 750; y++) for (let x = -44; x < 0; x++) {
  const shadow = ease((1.3 - Math.hypot((x - 10) / 44, (y - 737) / 6)) / 0.9) * ease((y - 727) / 6)
  let v = scale(get(x, y), 1 - 0.42 * shadow * ease(-x / 7))
  const r = within(x, y, RIM), d = within(x, y, FOOT)
  if (r > -1) v = mix(v, at(6, clamp(y + 2, 733, 735)), ease((r + 1) / 2))
  if (d > -1) v = mix(v, at(5, clamp(y, 720, 728)), ease((d + 1) / 2))
  set(x, y, v)
}

// ---- both together
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(x, y, raw(x, y))
writeFileSync('room.rgb', Buffer.from(Uint8Array.from(out, v => clamp(Math.round(v), 0, 255))))
