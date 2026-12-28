import * as THREE from 'three';
import { NEED } from '../sim/flock.js';
import { grid, hash, lerp, rgb, rng } from './util.js';
import { lin } from './feathers.js';

const profile = (v) => { const a = v * Math.PI, y = -Math.cos(a); return [0.5 + y * 0.5, Math.sin(a) * 0.37 * (1 - 0.13 * y)]; };
let eggG; const eggGeo = () => (eggG ??= grid(36, 28, (u, v) => { const [y, r] = profile(v), a = -u * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; }));
const crackT = new Map(); // 클릭할수록 금이 늘어난다
function cracks(n) {
  if (crackT.has(n)) return crackT.get(n); const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d'), r = rng(12); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(120,90,60,${r() * 0.07})`; g.beginPath(); g.arc(r() * 512, r() * 256, 0.6 + r() * 1.6, 0, 7); g.fill(); }
  const line = (x, y, a, l, w) => { g.lineWidth = w; g.strokeStyle = '#2f2620'; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < l; i++) { a += (r() - 0.5) * 1.5; x += Math.cos(a) * 9; y += Math.sin(a) * 7; g.lineTo(x, y); if (r() > 0.72 && w > 1.4) { const X = x, Y = y; g.stroke(); line(X, Y, a + (r() > 0.5 ? 1 : -1), 3, w * 0.6); g.beginPath(); g.moveTo(X, Y); g.lineWidth = w; } } g.stroke(); };
  for (let i = 0; i < n * 4; i++) line((i * 137) % 512, 96 + r() * 44, r() * 6.28, 3 + n * 2, 1.4 + n * 0.28);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; crackT.set(n, t); return t;
}
let nestG; function nest() { // 마른 풀을 둥글게 엮은 둥지
  if (nestG) return nestG; const pos = [], col = [], idx = [], nor = [];
  for (let i = 0; i < 210; i++) { const a = hash(i, 1) * 6.28, r = 0.44 + (hash(i, 2) - 0.5) * 0.24, y = 0.02 + hash(i, 3) * 0.2 * (1 - Math.abs(r - 0.46) * 4), l = 0.2 + hash(i, 4) * 0.22, d = a + 1.57 + (hash(i, 5) - 0.5) * 0.9, x = Math.cos(a) * r, z = Math.sin(a) * r, dx = Math.cos(d) * l, dz = Math.sin(d) * l, w = 0.013, o = pos.length / 3, c = lin(rgb(['#c2a76a', '#a88c50', '#d6bf85', '#8f7a48'][i % 4])); for (const s of [-1, 1]) for (const e of [-0.5, 0.5]) { pos.push(x + dx * e, y + (hash(i, 6) - 0.5) * 0.09 * e + s * w, z + dz * e + s * w); nor.push(Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4); col.push(...c); } idx.push(o, o + 1, o + 3, o, o + 3, o + 2); }
  nestG = new THREE.BufferGeometry(); nestG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); nestG.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); nestG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); nestG.setIndex(idx); return nestG;
}
const nestM = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
const halfG = [0, 1].map((top) => grid(40, 10, (u, v) => { const z = 0.52 + 0.06 * (Math.abs(((u * 11) % 1) - 0.5) * 2 - 0.5), [y, r] = profile(top ? lerp(z, 1, v) : lerp(0, z, v)), a = -u * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; }));

export class Egg {
  constructor(look, scale) {
    this.size = Math.max(0.19 * Math.min(1, scale / 0.6), 0.25 * scale); this.look = look; this.key = `${look.id}|egg`; this.root = new THREE.Group(); this.t = 0; this.wob = 0; this.F = { scale: this.size, top: 1, L: 0.9, R: 0.4 };
    this.mat = new THREE.MeshStandardMaterial({ color: look.egg, roughness: 0.55, map: cracks(0) }); this.egg = new THREE.Mesh(eggGeo(), this.mat); this.egg.castShadow = this.egg.receiveShadow = true;
    this.nest = new THREE.Mesh(nest(), nestM); this.nest.receiveShadow = true; this.root.add(this.egg, this.nest); this.egg.position.y = 0.05; this.root.scale.setScalar(this.size);
  }
  crack(n) { this.mat.map = cracks(Math.min(n, NEED.egg - 1)); this.wob = 1; }
  update({ dt, t, air = 0 }) { this.wob = Math.max(0, this.wob - dt * 1.3); const w = Math.max(this.wob, 0); this.egg.rotation.z = Math.sin(t * 24) * 0.24 * w; this.egg.rotation.x = Math.cos(t * 19) * 0.14 * w; this.nest.visible = air < 0.1; }
  dispose() { this.mat.dispose(); this.root.removeFromParent(); }
}
// 부화할 때 갈라져 떨어지는 껍데기
export class Shell {
  constructor(look, size, p) { this.root = new THREE.Group(); this.root.position.copy(p); this.root.scale.setScalar(size); this.m = new THREE.MeshStandardMaterial({ color: look.egg, roughness: 0.6, side: THREE.DoubleSide }); this.h = halfG.map((g) => { const o = new THREE.Mesh(g, this.m); o.castShadow = true; this.root.add(o); return o; }); this.n = new THREE.Mesh(nest(), nestM); this.root.add(this.n); this.t = 0; }
  update(dt) { this.t += dt; const t = Math.min(1, this.t / 0.55), [b, a] = this.h, e = 1 - (1 - t) ** 2; a.position.set(0.75 * e, Math.sin(t * Math.PI) * 0.7 + 0.3 * e * 0, 0.25 * e); a.rotation.z = -2.6 * e; a.position.y += 0.38 * e; b.rotation.z = 0.9 * e; b.position.set(-0.45 * e, 0.1 * e, 0.1 * e); const f = 1 - Math.max(0, (this.t - 5) / 1.2); this.root.scale.multiplyScalar(f < 1 ? Math.max(0.9, f) : 1); return this.t < 6.2; }
  dispose() { this.m.dispose(); this.root.removeFromParent(); }
}
