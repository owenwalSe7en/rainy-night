// Traces the room (raw rgb24, 1780x1041) into flat shapes of colour, one path
// a colour: the colours are clustered, the shapes cleaned, and each edge is kept
// as fine as the contrast across it deserves, so the characters go where the eye does.
// node scripts/trace.mjs <room.rgb> <out prefix> ['<settings json>']
// Writes <prefix>.body.svg, <prefix>.meta.json and <prefix>.sim.rgb (what it should look like).
import { readFileSync, writeFileSync } from 'node:fs'

// The settings the shipped scene was made with. The part the sidebar covers is drawn a
// little more loosely; the cat gets a gain and a palette of its own, as its black-on-dark
// lines would otherwise be lost.
const SHIPPED = {
  seed: 9, S: 1, pad: 24,
  rois: [[0, 0, 250, 1041, 0.65, 0], [1385, 840, 1780, 1041, 4, 9]],
  levels: [{ flat: true, sigma: 0.9, bc: 0.03, K: 46, drop: 0,
    eps: { lo: 1.2, hi: 4.5, cLo: 11, cHi: 42 },
    area: { lo: 5, hi: 140, cLo: 11, cHi: 42 } }],
}
const [, , platePath, outPrefix, cfgJson] = process.argv
const cfg = cfgJson ? JSON.parse(cfgJson) : SHIPPED
const S = cfg.S ?? 2, PAD = cfg.pad ?? 12
const LEVELS = cfg.levels
const PW = cfg.width ?? 1780, PH = cfg.height ?? 1041
const plate = readFileSync(platePath)
const w0 = Math.floor(PW / S), h0 = Math.floor(PH / S)
const w = w0 + 2 * PAD, h = h0 + 2 * PAD, n = w * h
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// ---- the target, on a grid padded by repeating its edges
const T = new Float32Array(n * 3)
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const sx = clamp(x - PAD, 0, w0 - 1), sy = clamp(y - PAD, 0, h0 - 1)
  for (let c = 0; c < 3; c++) {
    let s = 0
    for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) s += plate[((sy * S + dy) * PW + sx * S + dx) * 3 + c]
    T[(y * w + x) * 3 + c] = s / (S * S)
  }
}

function gauss(src, ch, sigma) {
  if (!(sigma > 0)) return Float32Array.from(src)
  const r = Math.max(1, Math.ceil(sigma * 3))
  const k = new Float32Array(2 * r + 1); let ks = 0
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); ks += k[i + r] }
  for (let i = 0; i < k.length; i++) k[i] /= ks
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) {
    let s = 0
    for (let d = -r; d <= r; d++) s += k[d + r] * src[(y * w + clamp(x + d, 0, w - 1)) * ch + c]
    tmp[(y * w + x) * ch + c] = s
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) {
    let s = 0
    for (let d = -r; d <= r; d++) s += k[d + r] * tmp[(clamp(y + d, 0, h - 1) * w + x) * ch + c]
    out[(y * w + x) * ch + c] = s
  }
  return out
}

const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
function toLab(img) {
  const lab = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const r = lin(img[i * 3]), g = lin(img[i * 3 + 1]), b = lin(img[i * 3 + 2])
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    lab[i * 3] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
    lab[i * 3 + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
    lab[i * 3 + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  }
  return lab
}

function bilateral(lab, passes, sc, ss) {
  let cur = lab
  for (let pass = 0; pass < passes; pass++) {
    const out = new Float32Array(n * 3)
    const k2 = sc * sc * 2
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3
      let ws = 0, L = 0, A = 0, B = 0
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const j = (yy * w + xx) * 3
        const d = (cur[j] - cur[i]) ** 2 + (cur[j + 1] - cur[i + 1]) ** 2 + (cur[j + 2] - cur[i + 2]) ** 2
        const wt = Math.exp(-d / k2 - (dx * dx + dy * dy) / ss)
        ws += wt; L += cur[j] * wt; A += cur[j + 1] * wt; B += cur[j + 2] * wt
      }
      out[i] = L / ws; out[i + 1] = A / ws; out[i + 2] = B / ws
    }
    cur = out
  }
  return cur
}

let seed = cfg.seed ?? 12345
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

// k-means over the listed pixels; returns the centres, and writes each pixel's cluster into label
function kmeans(lab, idx, K, label) {
  const cent = new Float32Array(K * 3)
  const step = Math.max(1, Math.floor(idx.length / 40000))
  const sample = []
  for (let s = 0; s < idx.length; s += step) sample.push(idx[s])
  const d2 = new Float32Array(sample.length).fill(Infinity)
  let pick = sample[Math.floor(rnd() * sample.length)]
  for (let k = 0; k < K; k++) {
    cent[k * 3] = lab[pick * 3]; cent[k * 3 + 1] = lab[pick * 3 + 1]; cent[k * 3 + 2] = lab[pick * 3 + 2]
    let total = 0
    for (let s = 0; s < sample.length; s++) {
      const i = sample[s]
      const d = (lab[i * 3] - cent[k * 3]) ** 2 + (lab[i * 3 + 1] - cent[k * 3 + 1]) ** 2 + (lab[i * 3 + 2] - cent[k * 3 + 2]) ** 2
      if (d < d2[s]) d2[s] = d
      total += d2[s] ** 1.5
    }
    let r = rnd() * total
    for (let s = 0; s < sample.length; s++) { r -= d2[s] ** 1.5; if (r <= 0) { pick = sample[s]; break } }
  }
  for (let it = 0; it < 16; it++) {
    const sum = new Float64Array(K * 3), cnt = new Uint32Array(K)
    for (let s = 0; s < idx.length; s++) {
      const i = idx[s]
      let best = 0, bd = Infinity
      const L = lab[i * 3], A = lab[i * 3 + 1], B = lab[i * 3 + 2]
      for (let k = 0; k < K; k++) { const d = (L - cent[k * 3]) ** 2 + (A - cent[k * 3 + 1]) ** 2 + (B - cent[k * 3 + 2]) ** 2; if (d < bd) { bd = d; best = k } }
      label[i] = best; sum[best * 3] += L; sum[best * 3 + 1] += A; sum[best * 3 + 2] += B; cnt[best]++
    }
    for (let k = 0; k < K; k++) if (cnt[k]) { cent[k * 3] = sum[k * 3] / cnt[k]; cent[k * 3 + 1] = sum[k * 3 + 1] / cnt[k]; cent[k * 3 + 2] = sum[k * 3 + 2] / cnt[k] }
  }
  return cent
}

// connected components of equal label (4-connected); calls back with each component's pixels
function components(label, visit) {
  const seen = new Uint8Array(n), stack = new Int32Array(n)
  for (let start = 0; start < n; start++) {
    if (seen[start]) continue
    const me = label[start]
    let top = 0; stack[top++] = start; seen[start] = 1
    const members = [start]
    while (top) {
      const i = stack[--top], x = i % w, y = (i / w) | 0
      if (x > 0 && !seen[i - 1] && label[i - 1] === me) { seen[i - 1] = 1; stack[top++] = i - 1; members.push(i - 1) }
      if (x < w - 1 && !seen[i + 1] && label[i + 1] === me) { seen[i + 1] = 1; stack[top++] = i + 1; members.push(i + 1) }
      if (y > 0 && !seen[i - w] && label[i - w] === me) { seen[i - w] = 1; stack[top++] = i - w; members.push(i - w) }
      if (y < h - 1 && !seen[i + w] && label[i + w] === me) { seen[i + w] = 1; stack[top++] = i + w; members.push(i + w) }
    }
    visit(me, members)
  }
}
const touchesEdge = members => { for (const i of members) { const x = i % w, y = (i / w) | 0; if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return true } return false }

function modeFilter(label, passes) {
  for (let pass = 0; pass < passes; pass++) {
    const out = Int16Array.from(label)
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, me = label[i]
      if (me < 0) continue
      let same = 0
      const nb = [label[i - 1], label[i + 1], label[i - w], label[i + w], label[i - w - 1], label[i - w + 1], label[i + w - 1], label[i + w + 1]]
      for (const l of nb) if (l === me) same++
      if (same > 1) continue
      let best = me, bv = 0
      for (let a = 0; a < 8; a++) { if (nb[a] < 0) continue; let v = 0; for (let b = 0; b < 8; b++) if (nb[b] === nb[a]) v++; if (v > bv) { bv = v; best = nb[a] } }
      if (bv >= 3) out[i] = best
    }
    label.set(out)
  }
}
// small same-colour pieces join the nearest-coloured neighbour; with none, keep() decides
function foldSpecks(label, cent, minArea, keep, areaFor) {
  for (let round = 0; round < 6; round++) {
    let changed = 0
    components(label, (me, members) => {
      if (me < 0 || members.length >= minArea) return
      const size = members.length
      const tally = new Map()
      for (const i of members) {
        const x = i % w, y = (i / w) | 0
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && label[j] !== me && label[j] >= 0) tally.set(label[j], (tally.get(label[j]) ?? 0) + 1)
      }
      let best = -1, bd = Infinity
      for (const [l, c] of tally) { const d = (cent[l * 3] - cent[me * 3]) ** 2 + (cent[l * 3 + 1] - cent[me * 3 + 1]) ** 2 + (cent[l * 3 + 2] - cent[me * 3 + 2]) ** 2; const score = d / Math.sqrt(c); if (score < bd) { bd = score; best = l } }
      if (best >= 0) { if (areaFor && size >= areaFor(me, best, members[0])) return; for (const i of members) label[i] = best; changed++ }
      else if (keep && !keep(members)) { for (const i of members) label[i] = -1; changed++ }
    })
    if (!changed) break
  }
}

// ---- boundaries of a label map as simplified rings, one path per label
function tracePaths(label, K, palHex, eps, pal, under) {
  const VW = w + 1
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : label[y * w + x])
  const cnt = new Uint32Array(K)
  for (let i = 0; i < n; i++) if (label[i] >= 0) cnt[label[i]]++
  const order = [...Array(K).keys()].filter(k => cnt[k] > 0).sort((a, b) => cnt[b] - cnt[a])
  const rank = new Float64Array(K).fill(Infinity); order.forEach((k, i) => { rank[k] = i })
  const Hc = new Uint8Array(VW * (h + 1)), Vc = new Uint8Array(VW * (h + 1))
  for (let y = 0; y <= h; y++) for (let x = 0; x < w; x++) if (at(x, y - 1) !== at(x, y)) Hc[y * VW + x] = 1
  for (let y = 0; y < h; y++) for (let x = 0; x <= w; x++) if (at(x - 1, y) !== at(x, y)) Vc[y * VW + x] = 1
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]
  const hasCrack = (x, y, d) => (d === 0 ? x < w && Hc[y * VW + x] : d === 1 ? y < h && Vc[y * VW + x] : d === 2 ? x > 0 && Hc[y * VW + x - 1] : y > 0 && Vc[(y - 1) * VW + x])
  const degree = (x, y) => (hasCrack(x, y, 0) ? 1 : 0) + (hasCrack(x, y, 1) ? 1 : 0) + (hasCrack(x, y, 2) ? 1 : 0) + (hasCrack(x, y, 3) ? 1 : 0)
  const sides = (x, y, d) => (d === 0 ? [at(x, y), at(x, y - 1)] : d === 1 ? [at(x - 1, y), at(x, y)] : d === 2 ? [at(x - 1, y - 1), at(x - 1, y)] : [at(x, y - 1), at(x - 1, y - 1)])
  const used = new Uint8Array(VW * (h + 1) * 2)
  const crackId = (x, y, d) => (d === 0 ? (y * VW + x) * 2 : d === 1 ? (y * VW + x) * 2 + 1 : d === 2 ? (y * VW + x - 1) * 2 : ((y - 1) * VW + x) * 2 + 1)
  const arcs = []
  function walk(x, y, d) {
    const [right, left] = sides(x, y, d)
    const pts = [x, y], firstDir = d
    let cx = x, cy = y, cd = d
    for (;;) {
      used[crackId(cx, cy, cd)] = 1
      cx += DX[cd]; cy += DY[cd]
      pts.push(cx, cy)
      if (cx === x && cy === y) return { pts, right, left, closed: true, firstDir, lastDir: cd }
      if (degree(cx, cy) !== 2) return { pts, right, left, closed: false, firstDir, lastDir: cd }
      let nd = -1
      for (const t of [cd, (cd + 1) & 3, (cd + 3) & 3]) if (hasCrack(cx, cy, t)) { nd = t; break }
      cd = nd
    }
  }
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) {
    const deg = degree(x, y)
    if (deg === 0 || deg === 2) continue
    for (let d = 0; d < 4; d++) if (hasCrack(x, y, d) && !used[crackId(x, y, d)]) arcs.push(walk(x, y, d))
  }
  for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) for (let d = 0; d < 2; d++) if (hasCrack(x, y, d) && !used[crackId(x, y, d)]) arcs.push(walk(x, y, d))

  function rdp(pts, e) {
    const m = pts.length / 2
    if (m <= 2) return pts
    const keep = new Uint8Array(m); keep[0] = keep[m - 1] = 1
    const stack = [[0, m - 1]]
    while (stack.length) {
      const [a, b] = stack.pop()
      const ax = pts[a * 2], ay = pts[a * 2 + 1], dx = pts[b * 2] - ax, dy = pts[b * 2 + 1] - ay, len = Math.hypot(dx, dy)
      let far = -1, fd = e
      for (let i = a + 1; i < b; i++) {
        const px = pts[i * 2] - ax, py = pts[i * 2 + 1] - ay
        const d = len === 0 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / len
        if (d > fd) { fd = d; far = i }
      }
      if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]) }
    }
    const out = []
    for (let i = 0; i < m; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1])
    return out
  }
  function simplifyClosed(pts, e) {
    const m = pts.length / 2 - 1
    if (m <= 3) return pts
    let far = 0, fd = -1
    for (let i = 1; i < m; i++) { const d = (pts[i * 2] - pts[0]) ** 2 + (pts[i * 2 + 1] - pts[1]) ** 2; if (d > fd) { fd = d; far = i } }
    const a = rdp(pts.slice(0, far * 2 + 2), e), b = rdp(pts.slice(far * 2), e)
    return a.concat(b.slice(2))
  }
  const sideColor = (k, raw) => {
    if (k >= 0) return [pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2]]
    const o = [0, 0, 0]; let c = 0
    const m = raw.length / 2, step = Math.max(1, Math.floor(m / 12))
    for (let i = 0; i < m; i += step) { const j = (clamp(raw[i * 2 + 1], 0, h - 1) * w + clamp(raw[i * 2], 0, w - 1)) * 3; o[0] += under[j]; o[1] += under[j + 1]; o[2] += under[j + 2]; c++ }
    return o.map(v => v / c)
  }
  const epsFor = arc => {
    if (typeof eps === 'number') return eps
    const a = sideColor(arc.right, arc.raw), b = sideColor(arc.left, arc.raw)
    const mid = (arc.raw.length >> 2) << 1
    const c = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * imp[clamp(arc.raw[mid + 1], 0, h - 1) * w + clamp(arc.raw[mid], 0, w - 1)]
    const t = clamp((c - eps.cLo) / (eps.cHi - eps.cLo), 0, 1)
    return eps.hi + (eps.lo - eps.hi) * t
  }
  for (const arc of arcs) { arc.raw = arc.pts; const e = epsFor(arc); arc.pts = arc.closed ? simplifyClosed(arc.pts, e) : rdp(arc.pts, e) }

  const startAt = new Map()
  const vid = (x, y) => y * VW + x
  const push = (v, use) => { const l = startAt.get(v); if (l) l.push(use); else startAt.set(v, [use]) }
  arcs.forEach((arc, id) => {
    arc.id = id
    if (arc.closed) return
    const p = arc.raw, m = p.length
    push(vid(p[0], p[1]), { arc, rev: false })
    push(vid(p[m - 2], p[m - 1]), { arc, rev: true })
  })
  const useFirstDir = u => (u.rev ? (u.arc.lastDir + 2) & 3 : u.arc.firstDir)
  const useLastDir = u => (u.rev ? (u.arc.firstDir + 2) & 3 : u.arc.lastDir)
  const useRight = u => (u.rev ? u.arc.left : u.arc.right)
  const useEnd = u => { const p = u.arc.raw, m = p.length; return u.rev ? vid(p[0], p[1]) : vid(p[m - 2], p[m - 1]) }
  const taken = new Set()
  const rings = Array.from({ length: K }, () => [])
  function ringFrom(use) {
    const k = useRight(use), uses = []
    let u = use
    for (;;) {
      taken.add(u.arc.id * 2 + (u.rev ? 1 : 0))
      uses.push(u)
      const v = useEnd(u), d = useLastDir(u)
      let next = null
      for (const t of [(d + 1) & 3, d, (d + 3) & 3]) {
        for (const c of startAt.get(v) ?? []) if (useFirstDir(c) === t && useRight(c) === k && !taken.has(c.arc.id * 2 + (c.rev ? 1 : 0))) { next = c; break }
        if (next) break
      }
      if (!next) break
      u = next
    }
    return uses
  }
  const ringPts = (uses, key) => {
    const out = []
    for (const u of uses) {
      const p = u.arc[key], m = p.length / 2
      if (u.rev) for (let i = m - 1; i > 0; i--) out.push(p[i * 2], p[i * 2 + 1])
      else for (let i = 0; i < m - 1; i++) out.push(p[i * 2], p[i * 2 + 1])
    }
    return out
  }
  const area2 = p => { let s = 0; const m = p.length / 2; for (let i = 0; i < m; i++) { const j = (i + 1) % m; s += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1] } return s }
  for (const arc of arcs) {
    if (arc.closed) {
      if (arc.right >= 0) rings[arc.right].push([{ arc, rev: false }])
      if (arc.left >= 0) rings[arc.left].push([{ arc, rev: true }])
      continue
    }
    const p = arc.raw, m = p.length
    for (const rev of [false, true]) {
      if (taken.has(arc.id * 2 + (rev ? 1 : 0))) continue
      const real = startAt.get(rev ? vid(p[m - 2], p[m - 1]) : vid(p[0], p[1])).find(c => c.arc === arc && c.rev === rev)
      const k = useRight(real)
      if (k < 0) { taken.add(arc.id * 2 + (rev ? 1 : 0)); continue }
      rings[k].push(ringFrom(real))
    }
  }
  // lowest draw rank inside a hole; bare ground inside counts as lowest of all
  function minRankInside(raw, self) {
    const m = raw.length / 2, rows = new Map()
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m
      const x0 = raw[i * 2], y0 = raw[i * 2 + 1], x1 = raw[j * 2], y1 = raw[j * 2 + 1]
      if (x0 !== x1) continue
      for (let y = Math.min(y0, y1); y < Math.max(y0, y1); y++) { const l = rows.get(y); if (l) l.push(x0); else rows.set(y, [x0]) }
    }
    let min = Infinity
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = xs[i]; x < xs[i + 1]; x++) { const l = label[y * w + x]; if (l < 0) return -1; if (l !== self && rank[l] < min) min = rank[l] }
    }
    return min
  }
  let points = 0
  function ringPath(p) {
    const m = p.length / 2
    let d = `M${p[0]} ${p[1]}`, px = p[0], py = p[1], last = 'M'
    for (let i = 1; i < m; i++) {
      const dx = p[i * 2] - px, dy = p[i * 2 + 1] - py
      px = p[i * 2]; py = p[i * 2 + 1]
      if (dx === 0 && dy === 0) continue
      if (dy === 0) { d += (last === 'h' ? (dx < 0 ? '' : ' ') : 'h') + dx; last = 'h' }
      else if (dx === 0) { d += (last === 'v' ? (dy < 0 ? '' : ' ') : 'v') + dy; last = 'v' }
      else { d += (last === 'l' ? (dx < 0 ? '' : ' ') : 'l') + dx + (dy < 0 ? '' : ' ') + dy; last = 'l' }
      points++
    }
    return d + 'z'
  }
  const paths = []
  for (const k of order) {
    let d = ''
    for (const uses of rings[k]) {
      const raw = ringPts(uses, 'raw')
      if (area2(raw) < 0 && minRankInside(raw, k) > rank[k]) continue
      const p = ringPts(uses, 'pts')
      if (p.length < 6) continue
      d += ringPath(p)
    }
    if (d) paths.push(`<path fill="${palHex[k]}" stroke="${palHex[k]}" d="${d}"/>`)
  }
  return { paths, points }
}

// where the eye goes first counts for more: contrast there is read as greater
const imp = new Float32Array(n).fill(1)
for (const [x0, y0, x1, y1, gain] of cfg.rois ?? []) for (let y = Math.floor(y0 / S) + PAD; y < Math.min(h, Math.ceil(y1 / S) + PAD); y++) for (let x = Math.floor(x0 / S) + PAD; x < Math.min(w, Math.ceil(x1 / S) + PAD); x++) imp[y * w + x] = gain

// ---- the levels
const labT = toLab(T)
const canvas = new Float32Array(n * 3) // what has been painted so far
const groups = []
const report = []
const hex2 = v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')
const errNow = () => { let se = 0, c = 0; for (let y = PAD; y < h - PAD; y++) for (let x = PAD; x < w - PAD; x++) for (let ch = 0; ch < 3; ch++) { const d = canvas[(y * w + x) * 3 + ch] - T[(y * w + x) * 3 + ch]; se += d * d; c++ } return 10 * Math.log10(255 * 255 / (se / c)) }

LEVELS.forEach((lv, li) => {
  const label = new Int16Array(n).fill(-1)
  let cent
  if (li === 0 && !lv.flat) {
    const soft = gauss(T, 3, lv.smooth ?? lv.sigma)
    const idx = new Int32Array(n); for (let i = 0; i < n; i++) idx[i] = i
    cent = kmeans(toLab(soft), idx, lv.K, label)
    modeFilter(label, 2)
    foldSpecks(label, cent, lv.minArea, null)
  } else if (lv.flat) {
    const src = lv.space === 'lab' ? labT : T.map(v => v / 255)
    const smooth = bilateral(src, lv.bilateral ?? 2, lv.bc ?? 0.03, 4.5)
    // regions with a palette of their own (the cat) are clustered apart from the rest
    const own = new Int16Array(n).fill(-1)
    const special = (cfg.rois ?? []).map((r, ri) => ({ r, ri })).filter(o => o.r[5] > 0)
    for (const { r, ri } of special) for (let y = Math.floor(r[1] / S) + PAD; y < Math.min(h, Math.ceil(r[3] / S) + PAD); y++) for (let x = Math.floor(r[0] / S) + PAD; x < Math.min(w, Math.ceil(r[2] / S) + PAD); x++) own[y * w + x] = ri
    const rest = []; for (let i = 0; i < n; i++) if (own[i] < 0) rest.push(i)
    const Ktotal = lv.K + special.reduce((a, o) => a + o.r[5], 0)
    cent = new Float32Array(Ktotal * 3)
    cent.set(kmeans(smooth, Int32Array.from(rest), lv.K, label))
    let off = lv.K
    for (const { r, ri } of special) {
      const list = []; for (let i = 0; i < n; i++) if (own[i] === ri) list.push(i)
      const tmp = new Int16Array(n)
      const c2 = kmeans(smooth, Int32Array.from(list), r[5], tmp)
      // a colour the rest of the picture already has takes that one, so no seam shows
      const map = []
      for (let k = 0; k < r[5]; k++) {
        let best = -1, bd = (lv.snap ?? 0.02) ** 2
        for (let j = 0; j < lv.K; j++) { const d = (c2[k * 3] - cent[j * 3]) ** 2 + (c2[k * 3 + 1] - cent[j * 3 + 1]) ** 2 + (c2[k * 3 + 2] - cent[j * 3 + 2]) ** 2; if (d < bd) { bd = d; best = j } }
        map.push(best >= 0 ? best : off + k)
        cent.set(c2.subarray(k * 3, k * 3 + 3), (off + k) * 3)
      }
      for (const i of list) label[i] = map[tmp[i]]
      off += r[5]
    }
    lv.K = Ktotal
    modeFilter(label, lv.mode ?? 2)
    const scale = lv.space === 'lab' ? 255 * 1.6 : 255
    const A = lv.area
    foldSpecks(label, cent, A.hi, null, (me, best, at) => {
      const c = imp[at] * scale * Math.hypot(cent[me * 3] - cent[best * 3], cent[me * 3 + 1] - cent[best * 3 + 1], cent[me * 3 + 2] - cent[best * 3 + 2])
      const t = clamp((c - A.cLo) / (A.cHi - A.cLo), 0, 1)
      return A.hi + (A.lo - A.hi) * t
    })
    if (lv.drop > 0) {
      const e = new Float32Array(n)
      for (let i = 0; i < n; i++) e[i] = Math.hypot(T[i * 3] - canvas[i * 3], T[i * 3 + 1] - canvas[i * 3 + 1], T[i * 3 + 2] - canvas[i * 3 + 2])
      const es = gauss(e, 1, 1.2)
      const gone = []
      components(label, (me, members) => {
        let s = 0, mx = 0; for (const i of members) { const v = es[i] * imp[i]; s += v; if (v > mx) mx = v }
        if (s / members.length < lv.drop && mx < lv.drop * (lv.dropPeak ?? 2.5)) gone.push(members)
      })
      for (const members of gone) for (const i of members) label[i] = -1
    }
  } else {
    // where the painting so far is still off
    const e = new Float32Array(n)
    for (let i = 0; i < n; i++) e[i] = Math.hypot(T[i * 3] - canvas[i * 3], T[i * 3 + 1] - canvas[i * 3 + 1], T[i * 3 + 2] - canvas[i * 3 + 2])
    const es = gauss(e, 1, lv.errSmooth ?? 0.7)
    const mask = new Int16Array(n)
    for (let i = 0; i < n; i++) mask[i] = es[i] > lv.tau || e[i] > lv.tau * (lv.peak ?? 2.2) ? 1 : 0
    // drop weak crumbs, close pinholes
    components(mask, (me, members) => {
      if (me === 1 && members.length < lv.minArea) {
        let s = 0; for (const i of members) s += e[i]
        if (members.length < (lv.minDot ?? 2) || s / members.length < lv.tau * (lv.dotGain ?? 2)) for (const i of members) mask[i] = 0
      }
    })
    components(mask, (me, members) => { if (me === 0 && members.length < (lv.hole ?? lv.minArea * 2) && !touchesEdge(members)) for (const i of members) mask[i] = 1 })
    const list = []
    for (let i = 0; i < n; i++) if (mask[i]) list.push(i)
    cent = kmeans(labT, Int32Array.from(list), lv.K, label)
    modeFilter(label, 1)
    foldSpecks(label, cent, lv.minPiece ?? Math.max(2, Math.round(lv.minArea / 2)), members => {
      let s = 0; for (const i of members) s += e[i]
      return members.length >= (lv.minDot ?? 2) && s / members.length >= lv.tau * (lv.dotGain ?? 2)
    })
  }
  // each colour is the mean of what it covers in the painting itself
  const sum = new Float64Array(lv.K * 3), cnt = new Uint32Array(lv.K)
  for (let i = 0; i < n; i++) { const k = label[i]; if (k < 0) continue; sum[k * 3] += T[i * 3]; sum[k * 3 + 1] += T[i * 3 + 1]; sum[k * 3 + 2] += T[i * 3 + 2]; cnt[k]++ }
  const pal = new Float32Array(lv.K * 3), palHex = []
  for (let k = 0; k < lv.K; k++) { for (let c = 0; c < 3; c++) pal[k * 3 + c] = cnt[k] ? Math.round(sum[k * 3 + c] / cnt[k]) : 0; palHex.push('#' + hex2(pal[k * 3]) + hex2(pal[k * 3 + 1]) + hex2(pal[k * 3 + 2])) }
  const { paths, points } = tracePaths(label, lv.K, palHex, lv.eps, pal, canvas)
  // paint it onto the canvas as the app will: flat colour, blurred, laid over
  const layer = new Float32Array(n * 4)
  let covered = 0
  for (let i = 0; i < n; i++) { const k = label[i]; if (k < 0) continue; covered++; layer[i * 4] = pal[k * 3]; layer[i * 4 + 1] = pal[k * 3 + 1]; layer[i * 4 + 2] = pal[k * 3 + 2]; layer[i * 4 + 3] = 1 }
  const soft = gauss(layer, 4, lv.sigma)
  for (let i = 0; i < n; i++) { const a = soft[i * 4 + 3]; for (let c = 0; c < 3; c++) canvas[i * 3 + c] = soft[i * 4 + c] + canvas[i * 3 + c] * (1 - a) }
  const body = paths.join('')
  groups.push({ sigma: lv.sigma, body, sw: lv.stroke ?? 0.5 })
  report.push({ level: li, sigma: lv.sigma, chars: body.length, points, covered: +(covered / n).toFixed(3), psnr: +errNow().toFixed(2) })
})

let defs = '', out = ''
groups.forEach((g, i) => {
  out += `<g stroke-width="${g.sw}" stroke-linejoin="round"${g.sigma > 0 ? ` style="filter:blur(${g.sigma}px)"` : ''}>${g.body}</g>`
})
const svgBody = out
writeFileSync(`${outPrefix}.body.svg`, svgBody)
writeFileSync(`${outPrefix}.meta.json`, JSON.stringify({ w, h, w0, h0, PAD, S }))
const sim = Buffer.alloc(w0 * h0 * 3)
for (let y = 0; y < h0; y++) for (let x = 0; x < w0; x++) for (let c = 0; c < 3; c++) sim[(y * w0 + x) * 3 + c] = Math.round(clamp(canvas[((y + PAD) * w + x + PAD) * 3 + c], 0, 255))
writeFileSync(`${outPrefix}.sim.rgb`, sim)
for (const r of report) console.log(JSON.stringify(r))
console.log('total chars', svgBody.length)
