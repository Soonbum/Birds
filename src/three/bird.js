import * as THREE from 'three';
import { Cards, PAT, featherMaterial, lin } from './feathers.js';
import { painter } from './paint.js';
import { shape } from './shape.js';
import { add, clamp, cross, dot, grid, hash, lerp, limb, loft, lum, mix, rgb, ss, unit, vnoise } from './util.js';

const BONES = ['body', 'n1', 'n2', 'head', 'jaw', 'tail', 'wl', 'wr', 'hl', 'hr', 'll', 'lr', 'fl', 'fr', 'lidl', 'lidr'];
const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
const skinOf = (B) => Object.entries(B).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, w]) => [BI[k], w]);

// 부리, 다리, 볏처럼 깃이 없는 부분을 색과 뼈를 달아 한 덩어리로 모은다
class Solid {
  constructor() { Object.assign(this, { pos: [], nor: [], col: [], si: [], sw: [], idx: [], n: 0 }); }
  add(g, color, bone, { at = [0, 0, 0], s = 1, rot, flip } = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), rot instanceof THREE.Quaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    const P = g.attributes.position, U = g.attributes.uv, v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), b = Array.isArray(bone) ? bone : [[BI[bone], 1]];
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const c = typeof color === 'function' ? color(v, U ? U.getX(i) : 0, U ? U.getY(i) : 0) : color; v.applyMatrix4(m); n.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize();
      this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.col.push(...lin(c)); for (let k = 0; k < 4; k++) { this.si.push(b[k]?.[0] ?? 0); this.sw.push(b[k]?.[1] ?? 0); }
    }
    const I = g.index ? g.index.array : [...Array(P.count).keys()], neg = m.determinant() < 0 !== !!flip;
    for (let i = 0; i < I.length; i += 3) this.idx.push(this.n + I[i], this.n + I[i + (neg ? 2 : 1)], this.n + I[i + (neg ? 1 : 2)]);
    this.n += P.count; g.dispose();
  }
  raw(m, colors, skins) { m.P.forEach((p, i) => { this.pos.push(...p); this.nor.push(...m.N[i]); this.col.push(...lin(colors[i])); for (let k = 0; k < 4; k++) { this.si.push(skins[i][k]?.[0] ?? 0); this.sw.push(skins[i][k]?.[1] ?? 0); } }); for (const i of m.I) this.idx.push(this.n + i); this.n += m.P.length; }
  build() { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('skinWeight', this.sw, 4); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.idx); return g; }
}
const ball = (w = 18, h = 12) => new THREE.SphereGeometry(1, w, h);
const plate = (pts, t) => { const s = new THREE.Shape(); pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); const g = new THREE.ExtrudeGeometry(s, { depth: t * 0.4, bevelEnabled: true, bevelThickness: t * 0.3, bevelSize: t * 0.35, bevelSegments: 2, steps: 1 }); g.translate(0, 0, -t * 0.2); g.rotateY(-Math.PI / 2); return g; };

export function sculptBird(look, stage = 'adult', q = 1) {
  const F = shape(look, stage), { B, P, ax, up, H, hr, N0, N1, N2, L, R, m, k, tx, foot, knee, hy } = F;
  const chick = stage === 'chick', adult = stage === 'adult', pen = k === 'penguin', fly = k === 'eagle' || k === 'gull', water = k === 'duck' || k === 'goose', hen = k === 'chicken';
  const paint = painter(look, F), solid = new Solid(), gloss = new Solid(), con = new Cards(pen ? 2 : 3, 3), van = new Cards(3, 7), dow = new Cards(3, 3);
  const col = look.c, hex = (x) => rgb(x), at = (h) => [h[0] * hr, H[1] + h[1] * hr, H[2] + h[2] * hr], off = adult ? 1 : 0;

  // ── 몸 바탕 ──
  const mesh = B.mesh(q > 0.8 ? 0.042 : 0.052), info = mesh.P.map((p) => B.at(p));
  solid.raw(mesh, mesh.P.map((p, i) => { const o = paint(p, mesh.N[i], info[i]); return o.bare > 0.5 ? o.bc : o.c.map((v) => v * (chick ? 0.92 : 0.8 + 0.12 * lum(o.c))); }), info.map((i) => skinOf(i.B)));

  // ── 눈 자리 ──
  const er = hr * (chick ? 0.2 : { chicken: 0.18, duck: 0.155, goose: 0.15, penguin: 0.15, pigeon: 0.185, sparrow: 0.175, eagle: 0.17, gull: 0.16 }[k]) * (look.cm < 30 && k !== 'sparrow' ? 1.1 : 1);
  const ed = unit([0.84, 0.17, water ? 0.4 : 0.44]), ec = at([0, 0, 0]), et = B.ray(ec, ed, hr * 1.6), eye = add(ec, ed, et), en = B.n(...eye);
  const billBase = at([0, water ? -0.12 : -0.08, 0.82]);

  // ── 몸깃 ──
  const fluffy = chick || (look.fluffy && !chick), body = fluffy ? dow : con, dens = (q > 0.8 ? 1 : 1.28) * (chick ? 0.92 : 1);
  const nv = add(N2, N1, -1), nl = dot(nv, nv);
  const gap = (p) => { const h = Math.hypot(p[0], p[1] - H[1], p[2] - H[2]) / hr, w = clamp(((p[1] - N1[1]) * nv[1] + (p[2] - N1[2]) * nv[2]) / nl), nd = Math.hypot(p[0], p[1] - N1[1] - nv[1] * w, p[2] - N1[2] - nv[2] * w) / 0.1, s = Math.min(ss(1.0, 2.6, h), 0.25 + 0.75 * ss(0.8, 2.0, nd)); return dens * lerp(pen && !chick ? 0.017 : k === 'sparrow' && !chick ? 0.0165 : 0.022, pen ? (chick ? 0.036 : 0.024) : k === 'sparrow' ? 0.04 : 0.047, s) * (fluffy ? 0.86 : 1); };
  let id = 0;
  for (const p of B.scatter(mesh, gap)) {
    id++; const n = B.n(...p), I = B.at(p), g = gap(p) / dens, hd = I.W.head ?? 0;
    if (hd > 0.3 && (Math.hypot(Math.abs(p[0]) - eye[0], p[1] - eye[1], p[2] - eye[2]) < er * (chick ? 1.35 : 1.55) || Math.hypot(p[0], p[1] - billBase[1], p[2] - billBase[2]) < hr * (water ? 0.42 : chick ? 0.44 : 0.3) * m.bill)) continue;
    const o = paint(p, n, I, (hash(id, 3) - 0.5) * (pen ? 0.4 : 2)); if (o.bare > 0.45) continue;
    let f = I.flow; if (hd > 0.25) f = mix(f, unit([p[0] - billBase[0], p[1] - billBase[1] + 0.02, p[2] - billBase[2]]), hd); f = [f[0] + (hash(id, 5) - 0.5) * 0.35, f[1] + (hash(id, 6) - 0.5) * 0.25, f[2]];
    const dn = dot(f, n), d = unit(f.map((v, i) => v - dn * n[i])), nk = (I.W.n1 ?? 0) + (I.W.n2 ?? 0), tone = 0.95 + hash(id, 9) * 0.1, down = fluffy || o.tuft;
    const hack = hen && adult ? nk : 0, len = g * (down ? 2.7 : pen ? 2.0 : lerp(2.35, 3.4, hack)) * dens, wd = g * (down ? 1.0 : lerp(0.92, 0.62, hack)) * dens;
    let D = d, U = down ? 0.3 + hash(id, 2) * 0.22 : pen ? 0.09 : 0.13 + hash(id, 2) * 0.09, ln = len; if (look.frizz && adult && hd < 0.4 && nk < 0.5) { U = 0.14 + hash(id, 2) * 0.32; ln = len * 1.6; D = unit([d[0] + (hash(id, 12) - 0.5) * 1.2, d[1] - 1.1, d[2] + (hash(id, 13) - 0.5)]); const z = dot(D, n); D = unit(D.map((v, i) => v - z * n[i])); }
    (down ? dow : body).lay({ p, n, d: D, len: ln * (0.88 + hash(id, 1) * 0.24), wd, lift: 0.003 + hash(id, 4) * 0.006, up: U, k: 2.2, bend: look.frizz && adult ? -5 : 1.6, color: o.c.map((v) => v * tone), edge: down ? undefined : o.e, skin: skinOf(I.B), taper: hack * 0.35 });
  }
  const PT = (key, base) => { const t = look.pat ?? {}, u = key in t ? t[key] : t.all; return u ? [...hex(u[1]), PAT[u[0]]] : [...mix(base, lum(base) < 0.3 ? [170, 175, 180] : lum(base) > 0.75 ? [170, 164, 156] : [26, 24, 24], 0.4), 0.45]; };
  const young = (c) => (stage === 'teen' ? mix(c, [150, 134, 112], lum(c) > 0.75 ? 0.2 : 0.4) : c);
  const jit = (c, i) => c.map((v) => v * (0.94 + hash(i, 17) * 0.12));

  // ── 접은 날개 ──
  const shoulders = [-1, 1].map((s) => (pen ? P(0.27 * L, -0.01, s * R * 0.86) : P(0.2 * L, 0.1, s * R * 0.72)));
  if (!pen && !fly) {
    const [u0, v0, u1, v1, hw] = m.wing.map((v, i) => (chick ? v * [1, 1, 0.55, 1, 0.55][i] : i === 2 && !adult ? v * 0.8 : v)), sL = L, nP = 26, nQ = 12, X = [];
    const uv = (p, t) => { const w = Math.pow(Math.sin(Math.PI * Math.pow(clamp(p * 0.94 + 0.045), 0.62)), 0.62), W = hw * (R / 0.28) * w; return [lerp(u0, u1, p) * sL, lerp(v0, v1, p) + (t - 0.5) * 2 * W + (1 - p) * 0.01]; };
    for (let i = 0; i <= nP; i++) { X.push([]); for (let j = 0; j <= nQ; j++) { const [u, v] = uv(i / nP, j / nQ), o = P(u, v), x = B.ray([0, o[1], o[2]], [1, 0, 0], 0.8); X[i].push(Math.max(x + 0.02, 0.035 + 0.05 * (1 - i / nP), i ? X[i - 1][j] * 0.86 : 0)); } }
    for (let r = 0; r < 3; r++) for (let i = 0; i <= nP; i++) for (let j = 0; j <= nQ; j++) { let s = 0, n = 0; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = X[i + a]?.[j + b]; if (e !== undefined) { s += e; n++; } } X[i][j] = Math.max(s / n, X[i][j] * 0.93); }
    for (const s of [-1, 1]) {
      const S = (p, t, lift = 0) => { const a = clamp(p) * nP, b = clamp(t) * nQ, i = Math.min(nP - 1, Math.floor(a)), j = Math.min(nQ - 1, Math.floor(b)), f = a - i, g = b - j, x = lerp(lerp(X[i][j], X[i + 1][j], f), lerp(X[i][j + 1], X[i + 1][j + 1], f), g), [u, v] = uv(p, t), o = P(u, v); return [s * (x + lift + 0.014 * Math.sin(Math.PI * clamp(t)) - 0.012 * ss(0.12, 0, p)), o[1], o[2]]; };
      const sk = [[BI[s < 0 ? 'wl' : 'wr'], 1]], base = young(hex(col.w ?? col.back ?? col.b)), sec = young(hex(col.se ?? col.w ?? col.b)), pri = young(hex(col.p ?? col.se ?? col.w ?? col.b)), spc = col.sp && adult ? hex(col.sp) : null, bars = look.bars ? hex(look.bars) : null;
      if (chick) { for (let i = 0; i < 46; i++) { const p = hash(i, 1) * 0.72, t = 0.1 + hash(i, 2) * 0.8, a = S(p, t, 0.014), b = S(p + 0.05, t, 0.014), n = unit([s, 0.15, 0]), o = paint(a, n, { W: { body: 1 } }), d0 = b.map((v, z) => v - a[z]), z = dot(d0, n); dow.lay({ p: a, n, d: unit(d0.map((v, y) => v - z * n[y])), len: 0.09, wd: 0.045, up: 0.25, k: 1, color: o.c.map((v) => v * 0.93), skin: sk }); } continue; }
      let w = s * 100;
      const row = (C, p0, len, n, wq, kind, lift, a, b, ed) => { for (let i = 0; i < n; i++) { w++; const t = lerp(a, b, n > 1 ? i / (n - 1) : 0.5), mid = p0 + len * 0.6; let c = kind === 'p' ? pri : kind === 's' ? sec : base, e = PT(kind === 'c' || (kind === 's' && look.pat?.w && !look.pat.se) ? 'w' : kind === 's' ? 'se' : 'p', c); if (kind === 's' && look.pat?.w && !look.pat.se && e[3] < 4) e[3] = 0.95;
        if (kind === 'c' && look.pat?.w === undefined && look.pat?.all === undefined) e[3] = 0.45;
        if (spc && kind === 's' && t < 0.42 && i > 1) { c = spc; e = [240, 238, 230, 0.7]; } if (hen && spc && kind === 's' && t < 0.55) c = spc;
        if (bars && kind !== 'p' && (Math.abs(mid - (0.5 + (t - 0.4) * 0.16)) < 0.026 || Math.abs(mid - (0.68 + (t - 0.4) * 0.16)) < 0.03) && t < 0.86) { c = bars; e = [...bars, 0]; }
        C.param(S, { p: p0, q: t, len: len * (0.94 + hash(w, 2) * 0.1), wq, lift: lift + hash(w, 5) * 0.003, up: kind === 'c' ? 0.016 : 0.007, side: s, slant: (0.5 - t) * 0.12, color: jit(c, w), edge: e, skin: sk }); } };
      const bold = ['lace', 'tip', 'bar'].includes((look.pat?.w ?? look.pat?.all)?.[0]), tuck = hen ? 0.42 : 0.5;
      for (let i = 0; i < 6; i++) row(van, tuck + i * 0.012, 0.5 - i * 0.04, 1, 0.13, 'p', 0.002 + i * 0.002, 0.42 + i * 0.07, 0, 0);
      row(van, 0.42, 0.36, 8, 0.1, 's', 0.016, 0.08, 0.9); row(van, 0.34, 0.3, 8, 0.095, 's', 0.02, 0.06, 0.94);
      row(con, 0.3, 0.2, 9, 0.085, 'c', 0.024, 0.06, 0.94);
      for (let i = 0, p = 0.24; p > 0; i++, p -= bold ? 0.058 : 0.034) row(con, p, bold ? 0.16 : 0.145, bold ? 8 : 10, bold ? 0.088 : 0.075, 'c', 0.028, 0.06, 0.94);
      const under = grid(8, 16, (a, b) => S(b * 0.8 + 0.02, 0.07 + a * 0.86, -0.014)); solid.add(under, base.map((v) => v * 0.82), s < 0 ? 'wl' : 'wr', { flip: s > 0 });
    }
  }
  if (pen) for (const s of [-1, 1]) { // 지느러미 날개
    const S0 = shoulders[s < 0 ? 0 : 1], ln = 0.56 * L * (chick ? 0.75 : 1), out = chick ? kidc() : hex(col.b), inn = chick ? out : [236, 234, 228];
    function kidc() { return hex(look.chick[1]); }
    const g = grid(20, 16, (a, b) => { const t = a * Math.PI * 2, w = 0.092 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(b * 0.93 + 0.07), 0.72)), 0.55) * (1 - 0.35 * b) * (R / 0.265), th = 0.019 * (1 - b * 0.6); return [S0[0] + s * (0.02 + 0.16 * b * L - 0.05 * b * b) + Math.sin(t) * th, S0[1] - b * ln, S0[2] + Math.cos(t) * w - 0.1 * b * b]; });
    solid.add(g, (v, a) => { const o = Math.sin(a * Math.PI * 2) * s; return o > -0.12 && !(!chick && o < 0.35 && Math.cos(a * Math.PI * 2) < -0.8) ? jit(out, Math.round(v.y * 60)) : inn; }, s < 0 ? 'wl' : 'wr', { flip: true });
    if (chick) for (let i = 0; i < 30; i++) { const b = 0.05 + hash(i, 3) * 0.85; dow.lay({ p: [S0[0] + s * (0.045 + 0.13 * b * L), S0[1] - b * ln, S0[2] + (hash(i, 4) - 0.5) * 0.11 - 0.1 * b * b], n: [s, 0, 0], d: [0, -1, 0], len: 0.09, wd: 0.045, up: 0.25, color: jit(out, i), skin: [[BI[s < 0 ? 'wl' : 'wr'], 1]] }); }
  }

  // ── 편 날개 (독수리, 갈매기) ──
  if (fly) for (const s of [-1, 1]) {
    const eagle = k === 'eagle', arm = eagle ? 0.62 : 0.6, chord = eagle ? 0.52 : 0.3, S0 = P(0.2 * L, 0.08, s * R * 0.6), a = s < 0 ? 'wl' : 'wr', h = s < 0 ? 'hl' : 'hr', w = hex(col.w), se = hex(col.se), pr = hex(col.p);
    const le = (t) => (t < 0.5 ? lerp(0, 0.12, t * 2) : lerp(0.12, 0.02, t * 2 - 1)), sk = (x) => { const e = ss(arm * 0.8, arm * 1.15, x); return [[BI[a], 1 - e], [BI[h], e]]; };
    const put = (C, x, z, d, len, wd, c, y, e = 0.4, n = 1) => C.lay({ p: [S0[0] + s * x, S0[1] + y, S0[2] + z], n: [0, n, 0], d: unit([s * d, 0, -1]), len, wd, lift: 0, up: 0.02 * n, k: 0.6, bend: 0.18 * n, color: jit(c, x * 91 + y * 900), edge: [...mix(c, [150, 140, 120], 0.5), e], skin: sk(x) });
    for (let i = 0; i < 13; i++) put(van, 0.02 + (i / 12) * arm, 0.0 + le(i / 26) - 0.05, 0.05 + i * 0.012, chord, 0.06, se, -0.004 * (i % 2));
    const np = eagle ? 9 : 8; for (let i = 0; i < np; i++) { const t = i / (np - 1), ang = lerp(0.2, eagle ? 1.45 : 1.38, t); put(van, arm + 0.02 + t * (eagle ? 0.3 : 0.34), 0.06 - t * 0.06, Math.tan(Math.min(ang, 1.45)), chord * lerp(1.05, eagle ? 1.45 : 1.9, Math.sin(t * 2)), eagle ? 0.05 : 0.055, eagle ? pr : t > 0.3 ? pr : se, 0.003 + i * 0.003); }
    const sp = arm + (eagle ? 0.32 : 0.36);
    for (const n of [1, -1]) for (let r = 0; r < 4; r++) for (let i = 0; i < 15; i++) { const x = ((i + (r % 2) / 2) / 15) * sp, t = x / sp; put(con, x, le(t) + 0.045 - r * chord * 0.13, 0.05 + ss(arm, sp, x) * 0.9, chord * (0.27 + r * 0.05), 0.045, n < 0 ? mix(w, eagle ? [70, 52, 38] : [245, 245, 242], 0.55) : w, n * (0.028 - r * 0.005), 0.45, n); }
    solid.add(limb([[S0[0] - s * 0.05, S0[1], S0[2]], [S0[0] + s * arm * 0.5, S0[1], S0[2] + 0.07], [S0[0] + s * arm, S0[1], S0[2] + 0.1]], (t) => lerp(0.05, 0.03, t), 10, 8), w, a); solid.add(limb([[S0[0] + s * arm * 0.95, S0[1], S0[2] + 0.1], [S0[0] + s * sp, S0[1], S0[2] + 0.02]], (t) => lerp(0.03, 0.012, t), 6, 8), w, h);
  }

  // ── 꼬리 ──
  const tb = P(-0.55 * L, pen ? -0.04 : 0.055), T = [[BI.tail, 1]], tc = young(hex(col.t ?? col.b)), tl = 0.34 * m.tail, tcard = (d, n, len, wd, c, e, o = {}) => van.lay({ p: add(tb, o.shift ?? [0, 0, 0]), n: unit(n), d: unit(d), len, wd, lift: 0, up: 0, k: 0.8, color: jit(c, ++id), edge: e, skin: T, ...o });
  const dirT = (a, x = 0) => add([x, 0, 0], ax, -Math.cos(a)).map((v, i) => v + up[i] * Math.sin(a)); // a: 몸 뒤쪽에서 위로 든 각도
  if (!chick) {
    const E = PT('t', tc), tip = col.tt ? hex(col.tt) : null;
    if (hen) {
      const n = 7, sick = adult ? look.sickle ?? (look.fluffy ? 0 : 0.35) : 0;
      if (!look.fluffy) for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = lerp(0.35, 1.05, i / (n - 1)), d = dirT(a, s * 0.1); tcard(d, [s, 0.25, 0], tl * lerp(0.85, 1.15, i / (n - 1)), 0.05, tc, E, { shift: [s * (0.045 - i * 0.004), 0, 0], bend: 0.2 }); }
      if (sick) for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const a = lerp(0.7, 1.35, i / 6), d = dirT(a, s * (0.12 + 0.05 * (i % 3))), side = [s, 0, 0], nn = unit(cross(d, side).map((v) => v * -s)); const dk = tc.map((v) => v * (0.9 + 0.3 * hash(i, 1))), len = tl * (0.9 + 0.95 * sick) * lerp(0.75, 1.25, i / 6);
        // 낫 모양으로 휘어 내려가는 꼬리: 마디마다 방향을 돌린다
        const G = grid(4, 14, (u, v) => { const arc = v * len, r = len * 0.62, th = (arc / r) * 0.95, f = Math.sin(th) * r, g = (1 - Math.cos(th)) * r, x = (u - 0.5) * 2, w = 0.055 * Math.pow(Math.sin(Math.PI * clamp(v * 0.86 + 0.12)), 0.6); const dn = [0, -0.35, -0.94], wv = add(d.map((q2) => -q2 * Math.sin(th)), dn, Math.cos(th)); return add(add(add(tb, d, f), dn, g), add(wv, [s * 0.35, 0, 0]), x * w * (0.35 + 0.65 * v)).map((q2, z) => q2 + (z === 0 ? s * (0.012 + 0.03 * (i / 6) + 0.05 * v) : 0)); }); solid.add(G, dk, 'tail'); solid.add(G.clone(), dk, 'tail', { flip: true }); }
      if (look.longtail && adult) for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, L2 = 1.5 + hash(i, 3) * 0.9, x0 = s * (0.03 + 0.05 * hash(i, 8)); const G = grid(3, 26, (u, v) => { const a = v * L2, y0 = tb[1] + 0.03, rise = Math.sin(clamp(a / 0.55) * Math.PI * 0.5) * 0.16, back = a * 0.45, y = Math.max(0.02 + 0.01 * i / 12, y0 + rise - Math.pow(a, 1.5) * 0.95), lay = y < 0.05 ? (a - Math.pow((y0 + rise) / 0.95, 0.667)) * 0.5 : 0; return [x0 * (1 + v * 2.2) + (u - 0.5) * 0.045, y, tb[2] - 0.03 - back - Math.max(0, lay)]; }); const c = i % 4 ? [18, 36, 31] : [232, 228, 216]; solid.add(G, c, 'tail'); solid.add(G.clone(), c, 'tail', { flip: true }); }
      if (look.fluffy) for (let i = 0; i < 50; i++) { const d = dirT(0.2 + hash(i, 1), (hash(i, 2) - 0.5) * 1.3); dow.lay({ p: add(tb, [(hash(i, 3) - 0.5) * 0.12, hash(i, 4) * 0.06, 0]), n: unit(cross([1, 0, 0.01], d)), d: unit(d), len: 0.2, wd: 0.07, up: 0.1, color: jit(tc, i), skin: T }); }
    } else if (look.fan && adult) for (let r = 0; r < 2; r++) for (let i = 0; i < 19; i++) { const a = lerp(-1.95, 1.95, i / 18), d = [Math.sin(a), Math.cos(a) * 0.94 + 0.12, -0.24 - r * 0.1]; tcard(d, [0, 0.25, 1], 0.6 - r * 0.03, 0.062, tc, E, { shift: [Math.sin(a) * 0.03, 0.04, -r * 0.02 - (i % 2) * 0.004], bend: -0.4 }); }
    else if (pen) for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * 2; tcard([x * 0.35, -0.42, -1], [0, 1, -0.4], (0.17 + 0.05 * (1 - Math.abs(x))) * m.tail, 0.02, hex(col.b).map((v) => v * 0.8), [0, 0, 0, 0], { shift: [x * 0.045, 0.02, 0] }); }
    else {
      const n = fly ? 11 : 11, w = k === 'pigeon' ? 0.05 : k === 'sparrow' ? 0.036 : 0.052, len = (k === 'pigeon' ? 0.36 : k === 'sparrow' ? 0.42 : fly ? 0.3 : 0.24) * m.tail, sp = fly ? 0.55 : k === 'pigeon' || k === 'sparrow' ? 0.13 : 0.32;
      for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * 2, r = 1 - Math.abs(x), e = tip ? [...tip, PAT.tip] : E; const d = add(dirT(water ? 0.12 : 0), [1, 0, 0], x * sp); tcard(d, add(up, [1, 0, 0], x * 0.25), len * (0.9 + 0.12 * r), w, tc, k === 'pigeon' && tip ? [...tip, PAT.tip] : e, { shift: [x * 0.05, r * 0.018, 0], bend: 0.2 }); }
      if (look.pin && adult) for (const s of [-1, 1]) tcard(dirT(0.2, s * 0.03), up, 0.62, 0.017, [28, 27, 28], [0, 0, 0, 0], { shift: [s * 0.012, 0.03, 0], bend: -0.2 });
      if (look.curl && adult) for (const s of [-1, 0, 1]) solid.add(limb([0, 1, 2, 3, 4, 5, 6].map((i) => { const a = i * 0.75, r = 0.055; return add([s * 0.03, tb[1] + 0.05 + r - Math.cos(a) * r, tb[2] - 0.02 - Math.sin(a) * r + i * 0.004], [0, 0, 0]); }), (t) => 0.014 * (1 - t * 0.6), 14, 6), hex(col.ve ?? col.t ?? col.b).map((v) => v * 0.92), 'tail');
      if (tip && water) for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * 2; con.lay({ p: add(tb, [x * 0.07, 0.03, 0.03]), n: up, d: unit(add(dirT(0.05), [1, 0, 0], x * 0.2)), len: 0.1, wd: 0.04, up: 0.05, color: tip, skin: T }); }
    }
  }

  // ── 부리 ──
  const bs = hr, bl = m.bill, bc = hex(chick ? (pen ? '#33302f' : k === 'pigeon' ? '#8b7a78' : k === 'sparrow' ? '#d9b24a' : hen ? '#d9a95c' : k === 'duck' ? '#a58446' : '#4a4642') : look.bill ?? { chicken: look.leg, duck: '#e0962c', goose: '#e0862c', penguin: '#1c1b1f', pigeon: '#4a4248', sparrow: '#24221f' }[k]), bt = look.billTip && !chick ? hex(look.billTip) : null;
  const tipc = (v, _, t) => { let c = mix(bc, bc.map((q2) => q2 * 0.82), t); if (bt && t > (look.sub === 'spotbill' ? 0.74 : 0.8)) c = bt; else if (hen || k === 'goose') c = mix(c, [226, 208, 178], ss(0.72, 1, t) * 0.5); return c.map((q2) => q2 * (0.95 + 0.08 * vnoise(t * 30, v.x * 9))); };
  const mount = { at: at([0, 0, 0]), s: bs }, J = { at: at([0, 0, 0]), s: bs };
  const U = {
    chicken: [[0, 0.02, 0.72, 0.27, 0.27], [0.4, 0.0, 0.72 + 0.32 * bl, 0.2, 0.19], [0.8, -0.12, 0.72 + 0.62 * bl, 0.09, 0.09], [1, -0.24, 0.72 + 0.72 * bl, 0.01, 0.01]],
    duck: [[0, 0.02, 0.62, 0.42, 0.36], [0.3, -0.1, 0.62 + 0.42 * bl, 0.33, 0.2], [0.65, -0.24, 0.62 + 0.95 * bl, 0.35 * m.billW, 0.1], [0.9, -0.27, 0.62 + 1.32 * bl, 0.3 * m.billW, 0.07], [1, -0.28, 0.62 + 1.4 * bl, 0.1, 0.03]],
    goose: [[0, 0.02, 0.58, 0.44, 0.46], [0.4, -0.1, 0.58 + 0.52 * bl, 0.33, 0.29], [0.8, -0.27, 0.58 + 1.06 * bl, 0.22, 0.12], [1, -0.34, 0.58 + 1.24 * bl, 0.07, 0.04]],
    penguin: [[0, -0.02, 0.7, 0.2, 0.25], [0.4, -0.03, 0.7 + 0.5 * bl, 0.13, 0.16], [0.8, -0.08, 0.7 + 1.0 * bl, 0.07, 0.09], [1, -0.17, 0.7 + 1.2 * bl, 0.01, 0.01]],
    pigeon: [[0, -0.02, 0.76, 0.16, 0.15], [0.45, -0.05, 0.76 + 0.34 * bl, 0.09, 0.085], [0.8, -0.07, 0.76 + 0.6 * bl, 0.075, 0.075], [1, -0.17, 0.76 + 0.74 * bl, 0.01, 0.01]],
    sparrow: [[0, -0.02, 0.72, 0.25, 0.27], [0.5, -0.05, 0.72 + 0.36 * bl, 0.15, 0.17], [1, -0.13, 0.72 + 0.72 * bl, 0.012, 0.012]],
    eagle: [[0, 0.06, 0.62, 0.3, 0.34], [0.4, 0.05, 1.0, 0.23, 0.29], [0.75, -0.14, 1.32, 0.12, 0.16], [1, -0.5, 1.34, 0.01, 0.01]],
    gull: [[0, 0, 0.7, 0.18, 0.2], [0.5, -0.02, 1.2, 0.1, 0.15], [0.82, -0.08, 1.55, 0.07, 0.11], [1, -0.27, 1.66, 0.01, 0.01]],
  }[k];
  const Lw = U.map(([t, y, z, w, h]) => [t, y - (water ? 0.06 : 0.11) - (t < 0.3 ? 0.06 : 0) + (t > 0.9 ? 0.1 : 0), lerp(U[0][2], z, 0.92) - 0.02, w * 0.88, Math.max(0.008, h * (water ? 0.42 : 0.55))]);
  gloss.add(loft(U, 16, 14, water ? 0.55 : 0.3), (v, a, t) => (look.spot && t > 0.6 && t < 0.88 && v.y < -0.04 ? hex(look.spot) : tipc(v, a, t)), 'head', mount);
  const bs2 = look.billSide && !chick ? hex(look.billSide) : null;
  gloss.add(loft(Lw, 14, 10), (v, a, t) => (bs2 && t < 0.72 ? bs2 : look.spot && t > 0.62 && t < 0.88 ? hex(look.spot) : tipc(v, a, t).map((e) => e * 0.9)), 'jaw', J);
  for (const s of [-1, 1]) if (!pen) gloss.add(ball(8, 6), [30, 22, 20], 'head', { at: at([s * (water ? 0.18 : 0.1), water ? 0.06 : 0.1, 0.72 + (water ? 0.42 : 0.3) * bl]), s: [hr * 0.03, hr * 0.03, hr * 0.07] });
  if (k === 'pigeon' && !chick) for (const s of [-1, 1]) solid.add(ball(12, 8), look.knob ? hex(look.knob) : [236, 230, 222], 'head', { at: at([s * 0.075, 0.12, 0.96]), s: [hr * 0.09, hr * 0.08, hr * 0.15] });
  if (k === 'eagle') solid.add(ball(12, 8), [226, 184, 60], 'head', { at: at([0, 0.12, 0.74]), s: [hr * 0.27, hr * 0.27, hr * 0.2] });

  // ── 눈 ──
  const iris = hex(chick ? '#17130f' : look.eye ?? { chicken: '#c9702a', duck: '#3a2418', goose: '#3a2416', penguin: '#4a2a1c', pigeon: '#d9682a', sparrow: '#2c1c12' }[k]), pr = lum(iris) > 0.33 ? 0.55 : 0.72;
  const ringc = look.ring && !chick ? hex(look.ring) : hen && !chick ? hex(look.bare ?? look.combCol ?? '#a8231e') : null, headc = paint(eye, en, B.at(eye)).c;
  for (const s of [-1, 1]) {
    const nn = [en[0] * s, en[1], en[2]], c0 = [eye[0] * s, eye[1], eye[2]], pos = add(c0, nn, -er * 0.24), rot = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...nn)), o = { at: pos, s: er, rot };
    gloss.add(ball(22, 16).rotateX(Math.PI / 2), (v) => (v.z > Math.sqrt(1 - pr * pr * 0.72) ? [6, 6, 8] : v.z > 0.45 ? iris : [18, 14, 12]), 'head', o);
    gloss.add(ball(8, 6), [255, 255, 255], 'head', { at: add(pos, unit([nn[0] + 0.1 * s, nn[1] + 0.34, nn[2] + 0.28]), er * 0.95), s: er * 0.14 });
    solid.add(new THREE.TorusGeometry(0.93, look.ring ? 0.24 : 0.15, 8, 26), ringc ?? headc.map((v) => v * 0.45), 'head', { at: add(pos, nn, er * 0.42), s: er, rot });
    solid.add(ball(16, 10), (ringc ?? headc).map((v) => v * 0.85), s < 0 ? 'lidl' : 'lidr', { at: pos, s: er * 1.07, rot });
  }

  // ── 볏과 장식 ──
  const red = hex(look.combCol ?? R0(look)); function R0() { return '#b8241e'; }
  const cs = stage === 'teen' ? 0.45 : 1;
  if (hen && !chick) {
    const ct = look.comb, z = (a) => a * hr, combAt = { at: at([0, 0.72, 0.1]), s: hr * cs };
    if (ct === 'single' || ct === 'big') { const g = ct === 'big' ? 1.5 : 1, pts = [[0.78, -0.42]]; for (let i = 0; i < 5; i++) { const t = i / 4, x = 0.62 - t * 1.42 * (g > 1 ? 1.1 : 1), h = (0.5 + 0.5 * Math.sin(Math.PI * (0.18 + t * 0.72))) * g; pts.push([x + 0.13, 0.18 * g], [x - 0.02, h * 0.95], [x - 0.09, h * 0.92], [x - 0.17, 0.24 * g]); } pts.push([-1.12 * (g > 1 ? 1.12 : 1), 0.3], [-0.98, -0.05], [-0.62, -0.42]); solid.add(plate(new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), true, 'centripetal').getPoints(110).slice(0, -1).map((e) => [e.x, e.y]), 0.15), (v) => mix(red, [255, 120, 100], ss(0.3, 0.9, v.y) * 0.15), 'head', { ...combAt, rot: g > 1 ? [0, 0, 0.42] : undefined }); }
    if (ct === 'rose') { solid.add(ball(18, 12), red, 'head', { at: at([0, 0.86, 0.12]), s: [z(0.3) * cs, z(0.17) * cs, z(0.62) * cs] }); solid.add(new THREE.ConeGeometry(1, 2, 10), red, 'head', { at: at([0, 0.93, -0.55]), s: [z(0.11) * cs, z(0.3) * cs, z(0.11) * cs], rot: [-1.25, 0, 0] }); for (let i = 0; i < 26; i++) solid.add(ball(6, 5), mix(red, [255, 130, 110], 0.18), 'head', { at: at([(hash(i, 1) - 0.5) * 0.48 * cs, 0.86 + 0.13 * cs, 0.12 + (hash(i, 2) - 0.5) * 1.0 * cs]), s: z(0.055) * cs }); }
    if (ct === 'pea') for (const x of [-0.11, 0, 0.11]) for (let i = 0; i < 5; i++) solid.add(ball(8, 6), red, 'head', { at: at([x * cs, 0.86 - Math.abs(x) * 0.4 - Math.abs(i - 2) * 0.03, 0.56 - i * 0.19]), s: [z(0.07) * cs, z(x ? 0.09 : 0.15) * cs, z(0.12) * cs] });
    if (ct === 'walnut') for (let i = 0; i < 9; i++) solid.add(ball(8, 6), red, 'head', { at: at([(hash(i, 1) - 0.5) * 0.35, 0.74 + hash(i, 2) * 0.1, 0.62 - hash(i, 3) * 0.3]), s: z(0.13) * cs });
    if (!look.beard) for (const s of [-1, 1]) solid.add(ball(12, 10), red, 'jaw', { at: at([s * 0.2, -0.82 * (0.6 + 0.4 * cs) - (ct === 'big' ? 0.15 : 0), 0.66]), s: [z(0.09), z(ct === 'big' ? 0.5 : 0.38) * cs, z(0.24) * cs], rot: [0.12, 0, s * 0.12] });
    if (adult) for (const s of [-1, 1]) solid.add(ball(10, 8), hex(look.lobe ?? look.combCol ?? '#b8241e'), 'head', { at: add([eye[0] * s * 0.98, eye[1], eye[2]], [0, -0.42 * hr, -0.4 * hr]), s: [z(0.06), z(0.2), z(0.14)] });
  }
  if (look.knob && !chick && water) solid.add(ball(16, 12), hex(look.knob), 'head', { at: at([0, look.face ? 0.34 : 0.42, look.face ? 0.95 : 0.68]), s: [hr * (look.face ? 0.2 : 0.29) * cs, hr * (look.face ? 0.17 : 0.36) * cs, hr * (look.face ? 0.2 : 0.3) * cs] });
  if (look.face && adult) for (let i = 0; i < 40; i++) { const a = hash(i, 1) * 6.28, r = 0.2 + hash(i, 2) * 0.36, d = unit([0.9, 0.05 + Math.sin(a) * r, 0.52 + Math.cos(a) * r]), t = B.ray(ec, d, hr * 1.6); if (Math.hypot(...add(add(ec, d, t), eye, -1)) > er * 1.2) for (const s of [-1, 1]) { const p = add(ec, d, t); solid.add(ball(6, 5), hex(look.face).map((v) => v * (0.85 + 0.3 * hash(i, 4))), 'head', { at: [p[0] * s, p[1], p[2]], s: hr * (0.05 + 0.05 * hash(i, 3)) }); } }
  if (look.dewlap && adult) solid.add(ball(16, 12), hex(look.dewlap), 'head', { at: at([0, -0.72, 0.42]), s: [hr * 0.17, hr * 0.62, hr * 0.42] });
  const HS = [[BI.head, 1]];
  const puff = (c, r, color, n, C = dow, len = 0.12) => { for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y), nn = [Math.cos(a) * s, y, Math.sin(a) * s]; if (y < -0.55) continue; let d = [nn[0] * 0.4, -0.2 - y * 0.2, -0.9 + nn[2] * 0.2]; d = add(d, nn, -dot(d, nn)); C.lay({ p: add(c, nn, r * 0.82), n: nn, d: unit(d), len, wd: len * 0.42, up: 0.35, k: 3, bend: 2, color: jit(color, i), edge: [0, 0, 0, 0], skin: HS }); } solid.add(ball(16, 12), color.map((v) => v * 0.8), 'head', { at: c, s: r * 0.86 }); };
  if (look.puff && !chick) { const r = hr * 0.72 * look.puff * (adult ? 1 : 0.75); puff(at(look.puffBack ? [0, 0.72, -0.72] : [0, 0.72 + 0.28 * look.puff, -0.18]), r, hex(look.puffCol ?? col.b), q > 0.8 ? 190 : 110); }
  if (look.beard && adult) puff(at([0, -0.62, 0.32]), hr * 0.5, hex(look.beard), 70, dow, 0.075);
  const plume = (p, d, n, len, wd, c, C = van, e = [0, 0, 0, 0], bend = 1.2, sk = HS) => C.lay({ p, n: unit(n), d: unit(d), len, wd, lift: 0, up: 0, k: 1, bend, color: c, edge: e, skin: sk });
  if (look.tuft && adult) for (let i = 0; i < 9; i++) plume(at([(i / 8 - 0.5) * 0.16, 0.85, -0.45]), [(i / 8 - 0.5) * 0.3, -0.25 - 0.1 * (i % 3), -1], [0, 1, -0.3], hr * 1.5, 0.012, hex(look.tuft), van, undefined, 5);
  if (look.headcrest && adult) for (let i = 0; i < 26; i++) { const t = hash(i, 1), x = (hash(i, 2) - 0.5) * 0.9; plume(at([x * 0.8, 0.72 - t * 0.7, -0.5 - t * 0.12]), [x * 0.3, -0.45 - t * 0.35, -1], [x, 1, -0.35], hr * (1.35 - t * 0.35), 0.028, i % 5 === 0 ? [240, 234, 222] : jit(hex(look.headcrest), i), con, undefined, 3); }
  if (look.brow && !chick) for (const s of [-1, 1]) for (let i = 0; i < 22; i++) { const t = i / 21, [ln, rise, top] = look.brow, bd = unit([0.42 + 0.3 * Math.sin(t * 2.4), 0.52 + 0.1 * t, 0.8 - t * (1.0 + top)]), z0 = add(add(ec, bd, B.ray(ec, bd, hr * 1.6)), bd, 0.012); plume([z0[0] * s, z0[1], z0[2]], [s * (0.4 + 0.5 * hash(i, 1)), rise * (0.4 + 0.6 * t) - 0.12 - 0.25 * hash(i, 5) * (1 - rise), -0.9], [s * 0.2, 1, 0], hr * ln * (0.45 + 0.9 * t) * cs, 0.0095, jit(hex(look.browCol ?? '#f3d83c'), i), van, undefined, rise > 0.8 ? 0.5 : 4); }
  if (look.mane && adult) for (let i = 0; i < 90; i++) { const t = hash(i, 1), a = (i / 90) * Math.PI * 2 * 5, c = N1.map((v, z) => lerp(N0[z] * 0.4 + v * 0.6, N2[z], t)), r = lerp(0.12, 0.075, t), n = [Math.sin(a), 0.1, Math.cos(a)]; plume(add(c, n, r), [n[0] * 0.35, -1, n[2] * 0.35 - 0.2], n, 0.26, 0.016, jit(hex(look.mane[i % 3 === 0 ? 1 : 0]), i), van, undefined, 2, [[BI.n1, 0.6], [BI.n2, 0.4]]); }
  if (look.hood && adult) for (let r = 0; r < 3; r++) for (let i = 0; i < 30; i++) { const a = (i / 30 + r / 90) * Math.PI * 2, n = [Math.sin(a), 0, Math.cos(a)], fr = ss(0.1, 0.85, n[2]), c = N1.map((v, z) => lerp(v, N2[z], 0.55 - r * 0.1)); plume(add(c, n, 0.1 + r * 0.014), [n[0] * 0.55, 1, n[2] * 0.55 + (n[2] < 0 ? 0.25 : 0)], [n[0], -0.35, n[2]], (0.3 - fr * 0.24) * (1 - r * 0.1), 0.05, jit(hex(col.b), i + r * 40), con, [60, 24, 16, 0.5], -2.5, [[BI.n1, 0.5], [BI.n2, 0.5]]); }
  if (look.crown && adult) for (let i = 0; i < 34; i++) { const t = (i % 17) / 16, s = i < 17 ? -1 : 1, a = lerp(0.65, -1.3, t); plume(at([s * 0.08, 0.86 - Math.abs(t - 0.35) * 0.35, 0.35 - t * 0.95]), [s * 0.1, Math.cos(a), Math.sin(a)], [s, 0, 0.1], hr * (1.25 + 0.55 * Math.sin(Math.PI * t)), 0.028, jit(hex(look.crown), i), con, [236, 242, 246, PAT.tip], 0.4); }
  if (look.sail && adult) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) plume(P(-0.2 * L + i * 0.012, R * 0.62, s * R * 0.42), add(add([0, 0, 0], ax, -0.35 + i * 0.05), up, 1), [s, 0, 0.35 * s * 0], 0.27 - i * 0.03, 0.085, jit(hex(look.sail), i), con, [250, 240, 220, 0.9], -1.2, [[BI.body, 1]]);
  if (look.patch && k === 'pigeon' && adult) for (const s of [-1, 1]) for (let i = 0; i < 22; i++) con.lay({ p: P(0.13 * L - hash(i, 1) * 0.13, 0.12 - hash(i, 2) * 0.12, s * (R * 0.98 + 0.035)), n: [s, 0.2, 0], d: unit(ax.map((v) => -v)), len: 0.08, wd: 0.035, up: 0.05, color: jit(hex(look.patch), i), skin: [[BI[s < 0 ? 'wl' : 'wr'], 1]] });

  // ── 다리와 발 ──
  const lc = hex(chick && !hen ? (pen ? '#3a3634' : k === 'pigeon' || k === 'sparrow' ? '#c58c86' : '#8a7446') : chick ? '#d8a860' : look.leg ?? { pigeon: '#c8505a', sparrow: '#b98472' }[k] ?? '#e08a2a'), fs = { chicken: 1, duck: 0.92, goose: 1.02, penguin: 0.95, pigeon: 0.72, sparrow: 0.78, eagle: 1, gull: 0.7 }[k] * (chick ? 0.72 : 1) * lerp(1, m.leg / 0.36, hen ? 0.4 : 0), lr = (hen ? 0.026 : k === 'goose' ? 0.026 : k === 'pigeon' || k === 'sparrow' ? 0.017 : k === 'eagle' ? 0.028 : 0.021) * (chick ? 0.85 : 1), claw = [44, 38, 34];
  const footAt = [-1, 1].map((s) => (fly ? P(-0.16 * L, -R * 0.95, s * R * 0.45) : [s * tx, 0.022, foot]));
  for (const s of [-1, 1]) {
    const o = footAt[s < 0 ? 0 : 1], bn = s < 0 ? 'll' : 'lr', fb = s < 0 ? 'fl' : 'fr', web = water || pen || k === 'gull', scale = (v, a, t) => lc.map((q2) => q2 * (0.88 + 0.16 * Math.pow(Math.abs(Math.sin(t * 34)), 0.5)));
    if (!pen) solid.add(limb(fly ? [P(-0.12 * L, -R * 0.4, s * R * 0.4), P(-0.15 * L, -R * 0.75, s * R * 0.45), o] : [[s * tx, knee + 0.09, foot - 0.03], [s * tx, lerp(0.03, knee, 0.5), foot - 0.012], [s * tx, 0.03, foot]], (t) => lr * (1 + 0.35 * Math.pow(Math.abs(2 * t - 1), 6)), 14, 9), scale, bn);
    const toes = (web ? [[-0.5, 1], [0, 1.12], [0.5, 1]] : [[-0.52, 0.92], [0, 1.1], [0.52, 0.92]]).map(([a, l]) => { const e = [o[0] + Math.sin(a + s * 0.12) * 0.17 * l * fs, o[1] - 0.008, o[2] + Math.cos(a + s * 0.12) * 0.17 * l * fs]; return e; });
    const curl = k === 'eagle' ? -0.09 : 0, r1 = lr * (web ? 0.7 : 0.82);
    for (const e of [...toes, ...(web ? [] : [[o[0] - s * 0.012, o[1] - 0.006, o[2] - 0.085 * fs]])]) { const mid = o.map((v, i) => (v + e[i]) / 2 + (i === 1 ? 0.006 : 0)), e2 = add(e, [0, curl, 0]), dv = unit(add(e2, mid, -1)); solid.add(limb([o, mid, e2], (t) => r1 * (1 - 0.35 * t) * (1 + 0.14 * Math.abs(Math.sin(t * 9))), 9, 7), scale, fb); gloss.add(limb([e2, add(e2, dv, 0.018 * fs), add(add(e2, dv, 0.034 * fs), [0, k === 'eagle' ? -0.045 : -0.008, 0])], (t) => r1 * 0.62 * (1 - t * 0.9), 5, 6), claw, fb); }
    if (web) for (const i of [0, 1]) { const a = toes[i], b = toes[i + 1], G = grid(6, 5, (u, v) => { const e = a.map((q2, z) => lerp(q2, b[z], u)), p = o.map((q2, z) => lerp(q2, e[z], v * (1 - 0.13 * Math.sin(Math.PI * u)))); return [p[0], p[1] - 0.004, p[2]]; }); solid.add(G, lc.map((q2) => q2 * 0.88), fb); solid.add(G.clone(), lc.map((q2) => q2 * 0.8), fb, { flip: true }); }
    if (look.boots && !chick) for (let i = 0; i < 46 * look.boots; i++) { const t = hash(i, 1), a = hash(i, 2) * 6.28, y = t * (knee + 0.02), n = [Math.cos(a), 0.2, Math.sin(a)]; con.lay({ p: [o[0] + n[0] * 0.028, y + 0.03, o[2] + n[2] * 0.028], n: unit(n), d: unit([n[0] * 0.5 + s * 0.35, -0.7, n[2] * 0.4]), len: 0.12 + 0.05 * (1 - t), wd: 0.032, up: 0.1, color: jit(hex(col.b), i), skin: [[BI[t < 0.35 ? fb : bn], 1]] }); }
  }

  // ── 뼈대 ──
  const leg0 = 0.1;
  const bones = [['body', null, P(-0.02 * L, 0)], ['n1', 'body', N0], ['n2', 'n1', N1], ['head', 'n2', N2], ['jaw', 'head', at([0, -0.12, 0.55])], ['tail', 'body', P(-0.36 * L, 0.02)], ['wl', 'body', shoulders[0]], ['wr', 'body', shoulders[1]],
    ['hl', 'wl', add(shoulders[0], [-(k === 'eagle' ? 0.62 : 0.6), 0, 0.08])], ['hr', 'wr', add(shoulders[1], [k === 'eagle' ? 0.62 : 0.6, 0, 0.08])], ['ll', 'body', [-tx, pen ? leg0 : hy - R * 0.3, foot]], ['lr', 'body', [tx, pen ? leg0 : hy - R * 0.3, foot]], ['fl', 'll', add(footAt[0], [0, 0.01, 0])], ['fr', 'lr', add(footAt[1], [0, 0.01, 0])],
    ['lidl', 'head', add([-eye[0], eye[1], eye[2]], [-en[0], en[1], en[2]], -er * 0.24)], ['lidr', 'head', add(eye, en, -er * 0.24)]];
  const geos = { solid: solid.build(), gloss: gloss.build() }; if (con.n) geos.contour = con.build(); if (van.n) geos.vane = van.build(); if (dow.n) geos.down = dow.build();
  return { geos, bones, look, stage, F: { scale: m.scale, top: F.top, hy, R, L, k, legLen: hy - R * 0.3 - 0.02, N0, H, tilt: m.tilt, tz: P(0, 0)[2] }, tris: Object.values(geos).reduce((a, g) => a + g.index.count / 3, 0) };
}

let mats; const materials = () => (mats ??= { solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, envMapIntensity: 0.5 }), gloss: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.2 }), contour: featherMaterial('contour'), vane: featherMaterial('vane'), down: featherMaterial('down') });
const cache = new Map();
export const model = (look, stage, q) => { const key = `${look.id}|${stage}|${q}`; if (!cache.has(key)) cache.set(key, sculptBird(look, stage, q)); return cache.get(key); };
export const hasModel = (look, stage, q) => cache.has(`${look.id}|${stage}|${q}`);
export function dropModels(keep) { for (const [k, v] of cache) if (!keep.has(k)) { Object.values(v.geos).forEach((g) => g.dispose()); cache.delete(k); } }

// 도형은 같은 종류끼리 함께 쓰고, 뼈대만 마리마다 따로 갖는다
export class Bird {
  constructor(look, stage = 'adult', q = 1) {
    const M = model(look, stage, q); this.M = M; this.F = M.F; this.look = look; this.stage = stage; this.key = `${look.id}|${stage}|${q}`;
    this.root = new THREE.Group(); this.pose = new THREE.Group(); this.root.add(this.pose);
    const by = (this.b = {}), wp = {}; for (const [n, parent, p] of M.bones) { const b = new THREE.Bone(); wp[n] = p; b.position.set(...(parent ? add(p, wp[parent], -1) : p)); (parent ? by[parent] : this.pose).add(b); by[n] = b; }
    this.rest = by.body.position.clone(); this.pose.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(BONES.map((n) => by[n]));
    const sph = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 2.4);
    for (const [n, g] of Object.entries(M.geos)) { const o = new THREE.SkinnedMesh(g, materials()[n]); o.bind(this.skeleton, new THREE.Matrix4()); o.boundingSphere = sph; o.castShadow = n === 'solid' || n === 'vane'; o.receiveShadow = true; this.pose.add(o); }
    this.root.scale.setScalar(M.F.scale); by.lidl.scale.setScalar(0.001); by.lidr.scale.setScalar(0.001);
    this.s = { yaw: 0, pit: 0, rol: 0, ty: 0, tp: 0, tr: 0, next: 0, blink: 1 + Math.random() * 4, dip: 0, flap: 0, call: 0, gait: Math.random() * 6, seed: Math.random() * 50, air: 0 };
  }
  // o: { dt, t, walk 걷는 정도, swim, dip 부리를 땅에 대는 정도, air 붙들려 떠 있는 정도, still }
  update({ dt, t, walk = 0, swim = 0, dip = 0, air = 0, run = 0 }) {
    const { b, s, F } = this, k = F.k, pen = k === 'penguin', e = 1 - Math.exp(-dt * 9), sd = s.seed;
    s.next -= dt; if (s.next < 0) { s.next = 0.7 + Math.random() * 2.6; s.ty = (Math.random() - 0.5) * (walk > 0.1 ? 0.5 : 1.7); s.tp = (Math.random() - 0.5) * 0.3; s.tr = (Math.random() - 0.5) * 0.35; }
    if (dip > 0.1) { s.ty *= 0.85; s.tr *= 0.85; }
    s.yaw += (s.ty - s.yaw) * e; s.pit += (s.tp - s.pit) * e; s.rol += (s.tr - s.rol) * e; s.dip += (dip - s.dip) * (1 - Math.exp(-dt * 7)); s.air += (air - s.air) * (1 - Math.exp(-dt * 8));
    s.flap = Math.max(0, s.flap - dt * 0.8); s.call = Math.max(0, s.call - dt); s.gait += dt * walk * (pen ? 9 : 8.5) * (1 + run * 0.6);
    const g = s.gait, br = Math.sin(t * 2.2 + sd), pk = s.dip * (0.86 + 0.14 * Math.sin(t * 11 + sd));
    // 걸음에 맞춰 닭과 비둘기는 고개를 앞뒤로 끄덕인다
    const bob = (k === 'chicken' || k === 'pigeon' ? 0.2 : 0.05) * walk * Math.sin(g * 2), reach = clamp((F.N0[1] - 0.1) / (F.H[1] - F.N0[1] + 0.12), 0.4, 1.25);
    b.body.rotation.x = (pen ? 0.35 : 0.42 * reach) * pk + br * 0.008 - s.air * 0.15 + (pen ? swim * 1.15 : 0); b.body.rotation.z = (pen ? 0.17 : k === 'duck' || k === 'goose' ? 0.09 : 0.03) * Math.sin(g) * walk + s.air * 0.12 * Math.sin(t * 13); b.body.rotation.y = (pen ? 0.12 : 0.04) * Math.sin(g) * walk;
    b.body.position.copy(this.rest); b.body.position.y += Math.abs(Math.sin(g)) * 0.016 * walk + br * 0.003;
    b.n1.rotation.x = pk * (pen ? 0.3 : 0.85) + bob * 0.8 + br * 0.01 - (pen ? swim * 0.5 : 0); b.n2.rotation.x = pk * (pen ? 0.2 : 0.72) - bob * 0.5; b.n2.rotation.y = s.yaw * 0.35; b.head.rotation.set(s.pit * (1 - s.dip) - bob * 0.3 - pk * (pen ? -0.2 : 0.45) - s.call * 0.35 - (pen ? swim * 0.5 : 0), s.yaw * 0.65, s.rol, 'YXZ');
    b.jaw.rotation.x = s.call > 0 ? 0.34 * Math.abs(Math.sin(t * 17)) : 0; b.tail.rotation.y = Math.sin(t * 9 + sd) * 0.12 * ss(0.96, 1, Math.sin(t * 0.7 + sd)); b.tail.rotation.x = -pk * 0.1;
    const fl = Math.max(s.flap, s.air), w = fl * (0.75 + 0.6 * Math.sin(t * 27)), lift = pen ? 0.07 + walk * 0.14 + 0.04 * br + swim * 0.3 : 0.0;
    for (const [n, q] of [['wl', -1], ['wr', 1]]) { b[n].rotation.z = q * (w * (pen ? 0.9 : 1.15) + lift); b[n].rotation.y = -q * w * 0.35; b[n].rotation.x = pen ? walk * 0.12 * Math.sin(g) : 0; }
    // 참새는 걷지 않고 두 발을 모아 콩콩 뛴다
    const hopper = k === 'sparrow'; if (hopper) b.body.position.y += Math.abs(Math.sin(g)) * 0.2 * walk;
    const st = Math.sin(g) * walk * (pen ? 0.1 : 0.62), kick = s.air * Math.sin(t * 15) * 0.7;
    const keep = -b.body.rotation.x * (1 - swim), pad = swim * Math.sin(t * 7 + sd) * 0.4; b.ll.rotation.x = keep + st + kick + pad; b.lr.rotation.x = keep - (hopper ? -st : st) - kick - pad; b.ll.rotation.z = b.lr.rotation.z = -b.body.rotation.z;
    b.fl.rotation.x = -st + Math.max(0, Math.cos(g)) * walk * 0.6 + s.air * 0.8; b.fr.rotation.x = st + Math.max(0, -Math.cos(g)) * walk * 0.6 + s.air * 0.8;
    if (pen) { b.fl.position.y = b.fl.userData.y ??= b.fl.position.y; b.fr.position.y = b.fr.userData.y ??= b.fr.position.y; b.fl.position.y += Math.max(0, Math.cos(g)) * 0.05 * walk; b.fr.position.y += Math.max(0, -Math.cos(g)) * 0.05 * walk; }
    s.blink -= dt; if (s.blink < 0) s.blink = 1.8 + Math.random() * 4; const sh = s.blink < 0.12 ? 1 : 0.001; b.lidl.scale.setScalar(sh); b.lidr.scale.setScalar(sh);
  }
  flutter() { this.s.flap = 0.75; } call() { this.s.call = 0.55; }
  dispose() { this.skeleton.dispose(); this.root.removeFromParent(); }
}
