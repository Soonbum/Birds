import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const hash = (i, j = 0) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
export const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// 씨앗이 같으면 늘 같은 값을 내는 난수
export const rng = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// pts: [[t, v0, v1...], ...] 를 부드럽게 잇는 곡선
export function spline(pts) {
  const n = pts.length;
  return (t) => {
    let i = 0; while (i < n - 2 && t > pts[i + 1][0]) i++;
    const p1 = pts[i], p2 = pts[i + 1], p0 = pts[Math.max(0, i - 1)], p3 = pts[Math.min(n - 1, i + 2)];
    const h = p2[0] - p1[0], u = clamp((t - p1[0]) / h), u2 = u * u, u3 = u2 * u;
    return p1.slice(1).map((_, k) => {
      const j = k + 1, m1 = ((p2[j] - p0[j]) / (p2[0] - p0[0])) * h, m2 = ((p3[j] - p1[j]) / (p3[0] - p1[0])) * h;
      return (2 * u3 - 3 * u2 + 1) * p1[j] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[j] + (u3 - u2) * m2;
    });
  };
}

export function grid(nu, nv, fn) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// 부리처럼 앞으로 뻗는 관. path: [t, y, z, 너비, 높이]
export function loft(path, seg = 14, rings = 12, flat = 0) {
  const f = spline(path);
  return grid(seg, rings, (u, v) => {
    const [y, z, w, h] = f(v), [y2, z2] = f(Math.min(1, v + 0.01)), [y1, z1] = f(Math.max(0, v - 0.01));
    const ty = y2 - y1, tz = z2 - z1, l = Math.hypot(ty, tz) || 1, a = -u * Math.PI * 2; let c = Math.cos(a); if (c < 0) c *= 1 - flat;
    return [Math.sin(a) * Math.max(0, w), y + (tz / l) * c * Math.max(0, h), z - (ty / l) * c * Math.max(0, h)];
  });
}

export function limb(pts, r, len = 10, seg = 8) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, len, 1, seg), P = g.attributes.position, C = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { const t = Math.floor(i / (seg + 1)) / len; curve.getPointAt(Math.min(1, t), C); const f = r(t); P.setXYZ(i, C.x + (P.getX(i) - C.x) * f, C.y + (P.getY(i) - C.y) * f, C.z + (P.getZ(i) - C.z) * f); }
  g.computeVertexNormals(); return g;
}
