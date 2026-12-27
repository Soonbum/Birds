import * as THREE from 'three';
import { clamp, cross, hash, ss, unit } from './util.js';

// 깃털 한 장의 무늬. R 깃가지의 명암, G 가장자리, B 넓은 가장자리, A 윤곽
function featherTexture(W, H, fn) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const r = fn(((x + 0.5) / W) * 2 - 1, (y + 0.5) / H), o = (y * W + x) * 4; for (let i = 0; i < 4; i++) d[o + i] = clamp(r[i]) * 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const once = (f) => { let v; return () => (v ??= f()); };
const barb = (b, sd) => { const i = Math.floor(b), f = b - i; return hash(i, sd) * (1 - f) + hash(i + 1, sd) * f; };
// 몸깃
const CONTOUR = once(() => featherTexture(128, 192, (x, y) => {
  const ax = Math.abs(x), b = (y - ax * 0.42) * 46, n = barb(b, x < 0 ? 0 : 50);
  const w = 0.93 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(y * 0.9 + 0.06), 0.8)), 0.55), edge = w * (0.8 + 0.26 * n) - ax, tip = 1 - y - ax * ax * 0.22 - n * 0.07, m = Math.min(edge, tip * 1.7);
  return [0.68 + 0.26 * n + 0.1 * Math.sin(b * 6.28) - 0.12 * ss(0.05, 0, ax) * (1 - y), ss(0.24, 0.05, m) * ss(0.25, 0.6, y), ss(0.42, 0.3, m) * ss(0.12, 0.45, y), ss(-0.03, 0.05, edge) * ss(-0.01, 0.04, tip)];
}));
// 날개깃·꼬리깃
const VANE = once(() => featherTexture(128, 512, (x, y) => {
  const c = x + 0.12, ax = Math.abs(c), b = (y - ax * 0.12) * 150, n = barb(b, c < 0 ? 3 : 8), m = Math.min(1 - Math.abs(x), (1 - y) * 4);
  const round = Math.sqrt(clamp((1 - y) * 9)) - Math.abs(x);
  return [0.74 + 0.16 * n - 0.32 * ss(0.05, 0.015, ax) - 0.1 * ss(0, 1, c), ss(0.2, 0.04, m), ss(0.36, 0.22, m), ss(0, 0.05, Math.min(1 - Math.abs(x) - 0.03 * n, round))];
}));
// 새끼의 솜털: 가닥가닥 흩어진 보송한 털
const DOWN = once(() => featherTexture(128, 128, (x, y) => {
  let a = 0, l = 0;
  for (let i = 0; i < 26; i++) { const h = hash(i, 7), t = (i / 25 - 0.5) * 2, X = t * (0.25 + 0.7 * y) + Math.sin(y * 5 + h * 9) * 0.05, L = 0.72 + h * 0.28 - Math.abs(t) * 0.2, w = 0.075 * (1 - y / L) + 0.012, k = ss(w, w * 0.4, Math.abs(x - X)) * (y < L ? 1 : 0); if (k > a) { a = k; l = h; } }
  return [0.7 + 0.28 * l, 0, 0, a];
}));
export const TEX = { contour: CONTOUR, vane: VANE, down: DOWN };

// 무늬 번호: 테두리, 비늘(넓은 테두리), 가로줄, 끝점, 가운데 줄
export const PAT = { edge: 0.6, lace: 2, bar: 3, tip: 4, streak: 5 };

export function featherMaterial(kind) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, envMapIntensity: 0.5, side: kind === 'contour' ? THREE.FrontSide : THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uF = { value: TEX[kind]() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fuv; attribute vec4 edge; varying vec2 vF; varying vec4 vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = fuv; vE = edge;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uF; varying vec2 vF; varying vec4 vE;').replace('#include <color_fragment>', `#include <color_fragment>
      vec4 fe = texture2D(uF, vF);
      float ek = vE.a < 1.5 ? fe.g * vE.a : vE.a < 2.5 ? fe.b : vE.a < 3.5 ? smoothstep(0.38, 0.62, 0.5 + 0.5 * sin(vF.y * 17.0 + 1.2)) : vE.a < 4.5 ? smoothstep(0.7, 0.78, vF.y) : smoothstep(0.3, 0.16, abs(vF.x - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vE.rgb, ek);
      diffuseColor.rgb *= (0.36 + 0.86 * fe.r) * mix(${kind === 'down' ? '0.86' : '0.74'}, 1.05, smoothstep(0.0, 0.8, vF.y));
      diffuseColor.a = fe.a;`);
  };
  m.customProgramCacheKey = () => `bird-${kind}`;
  return m;
}

export const c3 = new THREE.Color();
// 햇빛 아래에서 색이 형광처럼 뜨지 않게 채도를 조금 낮춘다
export const lin = (q) => { const g = q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11, c = q.map((v) => g + (v - g) * 0.86); c3.setRGB(clamp(c[0] / 255), clamp(c[1] / 255), clamp(c[2] / 255), THREE.SRGBColorSpace); return [c3.r, c3.g, c3.b]; };

// 휘어진 작은 깃털 판을 모아 한 덩어리 도형으로 만든다. skin: [[뼈 번호, 무게], ...]
export class Cards {
  constructor(nu, nv) { Object.assign(this, { nu, nv, n: 0, pos: [], nor: [], uv: [], col: [], edge: [], si: [], sw: [], idx: [] }); }
  faces(flip) {
    const { nu, nv, n: b } = this;
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = b + j * nu + i, c = a + 1, d = a + nu, e = d + 1; if (flip) this.idx.push(a, e, c, a, d, e); else this.idx.push(a, c, e, a, e, d); }
    this.n += nu * nv;
  }
  put(p, n, u, v, col, ec, ea, skin) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u / 2 + 0.5, v); this.col.push(...col); this.edge.push(ec[0], ec[1], ec[2], ea);
    for (let k = 0; k < 4; k++) { this.si.push(skin[k]?.[0] ?? 0); this.sw.push(skin[k]?.[1] ?? 0); }
  }
  // 점 p에서 방향 d로 누운 깃. up 들림, k 옆으로 휘어짐, bend 길이 방향으로 휘어짐
  lay({ p, n, d, len, wd, lift = 0.004, up = 0.1, k = 1, bend = 0, color, edge = [0, 0, 0, 0], skin, taper = 0 }) {
    const side = cross(d, n), col = lin(color), ec = lin(edge);
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const v = j / (this.nv - 1), u = (i / (this.nu - 1)) * 2 - 1, x = u * wd * (1 - taper * v), y = v * len, h = lift + up * y * (1 - u * u * 0.3) - (x * x * k + y * y * bend) / 2, nk = 0.22 * u + x * k, nd = y * bend - up * 0.5;
      this.put([p[0] + side[0] * x + d[0] * y + n[0] * h, p[1] + side[1] * x + d[1] * y + n[1] * h, p[2] + side[2] * x + d[2] * y + n[2] * h],
        unit([n[0] + side[0] * nk + d[0] * nd, n[1] + side[1] * nk + d[1] * nd, n[2] + side[2] * nk + d[2] * nd]), u, v, col, ec, edge[3], skin);
    }
    this.faces(false);
  }
  // 곡면 S(p, q, 들림) 위에 p 방향으로 놓인 깃 (접은 날개용)
  param(S, { p, q, len, wq, lift, up, side, slant, color, edge, skin }) {
    const col = lin(color), ec = lin(edge), e = 0.012;
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const v = j / (this.nv - 1), u = (i / (this.nu - 1)) * 2 - 1, P = Math.min(0.99, p + len * v), Q = clamp(q + slant * v * 0.3 + u * wq * Math.min(1, 0.55 + v), 0, 1);
      const a = S(P, Q, lift + up * v - u * 0.003), b = S(P + e, Q, lift), c = S(P - e, Q, lift), f = S(P, Math.min(1, Q + e), lift), g = S(P, Math.max(0, Q - e), lift);
      const tp = unit(b.map((x, m) => x - c[m])), tq = unit(f.map((x, m) => x - g[m])); let n = unit(cross(tq, tp)); if (n[0] * side + n[1] * 0.9 < 0) n = n.map((x) => -x);
      this.put(a, unit(n.map((x, m) => x + tq[m] * u * 0.2)), u, v, col, ec, edge[3], skin);
    }
    this.faces(side > 0);
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    f('position', this.pos, 3); f('normal', this.nor, 3); f('fuv', this.uv, 2); f('color', this.col, 3); f('edge', this.edge, 4); f('skinWeight', this.sw, 4);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.idx); return g;
  }
}
