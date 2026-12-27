import { cross, dot, rng, unit } from './util.js';

// 둥근 원뿔 덩어리들을 매끄럽게 이어 붙인 몸. 표면까지의 거리로 모양을 나타낸다.
export class Sculpt {
  constructor(k = 0.09) { this.parts = []; this.k = k; }
  // a(꼬리 쪽) → b(부리 쪽). 깃은 b에서 a로 흐른다
  add(name, bone, a, b, ra, rb, o = {}) {
    const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = Math.max(1e-6, dot(ba, ba)), rr = ra - rb;
    this.parts.push({ name, bone, a, b, ra, rb, ba, l2, rr, a2: l2 - rr * rr, il2: 1 / l2, sx: o.sx ?? 1, k: o.k ?? this.k, flow: o.flow ?? unit([-ba[0], -ba[1], -ba[2]]), d: 0 });
    return this;
  }
  dist(q, x, y, z) {
    const px = (x - q.a[0]) / q.sx, py = y - q.a[1], pz = z - q.a[2], [bx, by, bz] = q.ba, { l2, rr, a2, il2 } = q;
    const Y = px * bx + py * by + pz * bz, Z = Y - l2, ex = px * l2 - bx * Y, ey = py * l2 - by * Y, ez = pz * l2 - bz * Y, x2 = ex * ex + ey * ey + ez * ez, y2 = Y * Y * l2, z2 = Z * Z * l2, k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(Z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - q.rb;
    if (Math.sign(Y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - q.ra;
    return (Math.sqrt(Math.max(0, x2 * a2 * il2)) + Y * rr) * il2 - q.ra;
  }
  d(x, y, z) {
    let r = 1e9;
    for (const q of this.parts) { const e = (q.d = this.dist(q, x, y, z)), h = Math.max(0, q.k - Math.abs(r - e)) / q.k; r = Math.min(r, e) - h * h * q.k * 0.25; }
    return r;
  }
  n(x, y, z) { const e = 0.004; return unit([this.d(x + e, y, z) - this.d(x - e, y, z), this.d(x, y + e, z) - this.d(x, y - e, z), this.d(x, y, z + e) - this.d(x, y, z - e)]); }
  snap(p, it = 3) { let q = p; for (let i = 0; i < it; i++) { const n = this.n(...q), d = this.d(...q); q = [q[0] - n[0] * d, q[1] - n[1] * d, q[2] - n[2] * d]; } return q; }
  // 점 둘레의 덩어리별 몫: 색, 뼈, 깃 방향을 섞는 데 쓴다
  at(p, soft = 0.035) {
    this.d(...p); let m = 1e9, sum = 0; for (const q of this.parts) m = Math.min(m, q.d);
    const W = {}, B = {}, f = [0, 0, 0];
    for (const q of this.parts) { const w = Math.exp(-(q.d - m) / soft); if (w < 0.01) continue; sum += w; W[q.name] = (W[q.name] || 0) + w; B[q.bone] = (B[q.bone] || 0) + w; for (let i = 0; i < 3; i++) f[i] += q.flow[i] * w; }
    for (const k in W) W[k] /= sum; for (const k in B) B[k] /= sum;
    return { W, B, flow: f };
  }
  ray(o, d, max = 1) { let t = max; for (let i = 0; i < 60; i++) { const e = this.d(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (e < 0.0015) break; t -= e * 0.9; if (t < 0) return 0; } return t; }

  // 거리장을 삼각형 그물로 바꾼다 (surface nets)
  mesh(h = 0.045) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const q of this.parts) for (const [c, r] of [[q.a, q.ra], [q.b, q.rb]]) for (let i = 0; i < 3; i++) { const s = r * (i ? 1 : q.sx) + h * 2; lo[i] = Math.min(lo[i], c[i] * (i ? 1 : 1) - s); hi[i] = Math.max(hi[i], c[i] + s); }
    const N = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), [X, Y, Z] = N, V = new Float32Array(X * Y * Z), id = (i, j, k) => i + X * (j + Y * k), map = new Int32Array(V.length).fill(-1);
    for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) V[id(i, j, k)] = this.d(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
    const P = [], NR = [], I = [];
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
      let mask = 0; const c = []; for (let m = 0; m < 8; m++) { const v = V[id(i + (m & 1), j + ((m >> 1) & 1), k + (m >> 2))]; c.push(v); if (v < 0) mask |= 1 << m; }
      if (!mask || mask === 255) continue;
      const s = [0, 0, 0]; let n = 0;
      for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) { const e = a | (1 << b); if (e === a || (c[a] < 0) === (c[e] < 0)) continue; const t = c[a] / (c[a] - c[e]); for (let q = 0; q < 3; q++) s[q] += ((a >> q) & 1) + (q === b ? t : 0); n++; }
      const p = this.snap([lo[0] + (i + s[0] / n) * h, lo[1] + (j + s[1] / n) * h, lo[2] + (k + s[2] / n) * h], 1); map[id(i, j, k)] = P.length; P.push(p); NR.push(this.n(...p));
    }
    const st = [1, X, X * Y];
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const g = id(i, j, k); for (let ax = 0; ax < 3; ax++) { if ((V[g] < 0) === (V[g + st[ax]] < 0)) continue; const u = st[(ax + 1) % 3], v = st[(ax + 2) % 3], q = [map[g], map[g - u], map[g - u - v], map[g - v]]; if (q.some((e) => e < 0)) continue; const [a, b, c, d] = q, cr = cross(P[b].map((e, m) => e - P[a][m]), P[c].map((e, m) => e - P[a][m])); if (dot(cr, NR[a]) > 0) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); } }
    return { P, N: NR, I };
  }

  // 표면에 고르게 흩뿌린 점들. gap(p)은 그 자리의 깃 간격
  scatter(m, gap, seed = 7) {
    const r = rng(seed), { P, I } = m, T = I.length / 3, cum = new Float32Array(T); let A = 0, g0 = 1e9;
    for (let t = 0; t < T; t++) { const a = P[I[t * 3]], b = P[I[t * 3 + 1]], c = P[I[t * 3 + 2]], x = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); A += Math.hypot(...x) / 2; cum[t] = A; }
    for (let i = 0; i < P.length; i += 5) g0 = Math.min(g0, gap(P[i]));
    const cell = g0, H = new Map(), key = (a, b, c) => a * 73856093 ^ b * 19349663 ^ c * 83492791, out = [], n = Math.min(16000, (A / (g0 * g0)) * 4);
    for (let q = 0; q < n; q++) {
      const w = r() * A; let l = 0, h = T - 1; while (l < h) { const k = (l + h) >> 1; if (cum[k] < w) l = k + 1; else h = k; }
      const a = P[I[l * 3]], b = P[I[l * 3 + 1]], c = P[I[l * 3 + 2]], s = Math.sqrt(r()), t = r(), p = a.map((v, i) => v * (1 - s) + b[i] * s * (1 - t) + c[i] * s * t), G = gap(p), R = Math.ceil(G / cell), C = p.map((v) => Math.floor(v / cell));
      let ok = true;
      for (let x = -R; x <= R && ok; x++) for (let y = -R; y <= R && ok; y++) for (let z = -R; z <= R && ok; z++) for (const e of H.get(key(C[0] + x, C[1] + y, C[2] + z)) ?? []) if ((e[0] - p[0]) ** 2 + (e[1] - p[1]) ** 2 + (e[2] - p[2]) ** 2 < G * G) { ok = false; break; }
      if (!ok) continue; const K = key(...C); if (!H.has(K)) H.set(K, []); H.get(K).push(p); out.push(p);
    }
    return out;
  }
}
