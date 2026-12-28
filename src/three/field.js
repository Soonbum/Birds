import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { plantForest } from './forest.js';
import { hash, lerp, rgb, rng, ss, vnoise } from './util.js';

// ── 땅 모양 ──
export const ROAM = 6.4, WATER = -0.1, SEA = -1.15, POND = { x: 3.0, z: -2.6, r: 2.5 };
// 고를 수 있는 맵. spawn 은 새가 내려앉는 자리의 가운데
export const MAPS = {
  island: { ko: '섬', pond: { x: 3.0, z: -2.6, r: 2.5 }, spawn: -0.9, sky: ['#4f93bd', '#a9cfdc', '#e8ece2'], fog: ['#dfe8e2', 26, 120], floor: '#6d7f4c', sun: { p: [6, 9, 7.5], c: '#fff0d8', i: 2.35, r: 8.5, far: 28 }, hemi: ['#dcecf5', '#6f7d44', 0.75] },
  forest: { ko: '숲', pond: { x: -2.9, z: -2.5, r: 2.3 }, spawn: 1.0, sky: ['#6aa3bf', '#c4dbd0', '#dfe9c6'], fog: ['#c8d9ae', 13, 50], floor: '#5c6636', sun: { p: [6.5, 15, 7], c: '#fff0cc', i: 3.0, r: 11, far: 36 }, hemi: ['#e2eccc', '#6a6438', 1.0] },
};
let wood = false;
export function useMap(id) { wood = id === 'forest'; Object.assign(POND, MAPS[id].pond); }
const wob = (a, s) => 1 + 0.09 * Math.sin(a * 2 + s) + 0.06 * Math.sin(a * 3 + s * 2.3) + 0.03 * Math.sin(a * 7 + s);
// 연못 가장자리가 1, 가운데가 0
export const pondAt = (x, z) => { const dx = (x - POND.x) / 1.18, dz = z - POND.z; return Math.hypot(dx, dz) / (POND.r * wob(Math.atan2(dz, dx), 1.4)); };
export function ground(x, z) {
  const r = Math.hypot(x, z) / wob(Math.atan2(z, x), 0.4), p = pondAt(x, z);
  let h = 0.06 + 0.07 * Math.sin(x * 0.55 + 1) * Math.cos(z * 0.5) + 0.03 * vnoise(x * 0.9 + 50, z * 0.9 + 50);
  if (wood) h += ss(7, 13, r) * (0.25 + 0.9 * vnoise(x * 0.16 + 30, z * 0.16 + 30)) + ss(14, 40, r) * 2.2;
  h = lerp(h, 0.0, ss(1.5, 1.05, p)); h -= 0.78 * ss(1.03, 0.35, p); if (!wood) h -= Math.pow(Math.max(0, r - 9), 1.35) * 0.32; return h;
}

const SKY_GLSL = `
  varying vec3 vD; uniform float uT; uniform vec3 cT, cM, cL;
  float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float no(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * no(p); p = p * 2.07 + 3.1; a *= 0.5; } return s; }
  void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.0); vec3 c = mix(cL, cM, smoothstep(0.0, 0.16, y)); c = mix(c, cT, smoothstep(0.1, 0.7, y));
    vec2 q = d.xz / (y + 0.16) * 0.95 + vec2(uT * 0.004, 0.0); float f = fb(q), g = fb(q + vec2(0.13, 0.09)), k = smoothstep(0.5, 0.74, f) * smoothstep(0.02, 0.14, y);
    c = mix(c, mix(vec3(0.72, 0.79, 0.84), vec3(1.0, 0.99, 0.965), clamp(0.55 + (f - g) * 4.5, 0.0, 1.0)), k * 0.92);
    c += vec3(1.0, 0.86, 0.6) * 0.16 * pow(max(dot(d, normalize(vec3(0.45, 0.67, 0.56))), 0.0), 24.0);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

function noiseNormals(n = 256) {
  const H = new Float32Array(n * n), d = new Uint8Array(n * n * 4), T = Math.PI * 2 / n, r = rng(9), waves = [...Array(26)].map(() => { const f = 2 + Math.floor(r() * 15), a = r() * 6.28; return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * 6.28, 1 / (1 + f * 0.5)]; });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [a, b, p, w] of waves) s += w * Math.sin((x * a + y * b) * T + p); H[y * n + x] = s; }
  const at = (x, y) => H[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) * 1.6, dy = (at(x, y + 1) - at(x, y - 1)) * 1.6, l = Math.hypot(dx, dy, 1), o = (y * n + x) * 4; d[o] = (-dx / l * 0.5 + 0.5) * 255; d[o + 1] = (-dy / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function dirt() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'), r = rng(31); g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) { const x = r() * 512, y = r() * 512, s = 1 + r() * r() * 7, v = r() > 0.5 ? 255 : 110; g.fillStyle = `rgba(${v},${v},${v * 0.94},${0.05 + r() * 0.12})`; for (const [a, b] of [[0, 0], [512, 0], [0, 512]]) { g.beginPath(); g.ellipse(x - a, y - b, s, s * 0.6, r() * 3, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(13, 13); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const sway = (m, U, amp) => { m.onBeforeCompile = (sh) => { sh.uniforms.uT = U; sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec4 w = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float g = sin(uT * 1.7 + w.x * 0.8 + w.z * 0.5) * 0.6 + sin(uT * 3.9 + w.x * 2.3 - w.z * 1.7) * 0.4; float b = position.y * position.y * ${amp.toFixed(3)}; transformed.x += b * (0.35 + g * 0.5); transformed.z += b * g * 0.28; }`); }; return m; };

export class Field {
  constructor(scene, renderer, mobile, id = 'island') {
    useMap(id); const map = MAPS[id], SKY = { top: map.sky[0], mid: map.sky[1], low: map.sky[2] };
    this.u = { value: 0 }; this.group = new THREE.Group(); scene.add(this.group); const add = (o) => (this.group.add(o), o), C = (h) => new THREE.Color(h);
    // 하늘
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: this.u, cT: { value: C(SKY.top) }, cM: { value: C(SKY.mid) }, cL: { value: C(SKY.low) } }, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY_GLSL }));
    const es = new THREE.Scene(); es.add(sky); const floor = new THREE.Mesh(new THREE.CircleGeometry(150, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: map.floor })); floor.position.y = -4; es.add(floor);
    const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(es, 0.02, 0.1, 200); scene.environment = this.env.texture; scene.environmentIntensity = 0.55; pm.dispose(); add(sky); floor.geometry.dispose(); floor.material.dispose();
    scene.fog = new THREE.Fog(...map.fog);

    // 땅: 풀밭에서 연못가 흙, 바닷가 자갈과 모래로 이어진다
    const nr = 90, na = 128, pos = [], col = [], uv = [], idx = [], c = [0, 0, 0], G = (wood ? ['#5f6430', '#7d6a40', '#4d5a29'] : ['#6c8238', '#8a9446', '#54702f']).map(rgb), RG = wood ? 46 : 15.5, mud = rgb('#7d6a4a'), sand = rgb('#c9b78f'), wet = rgb('#8d7f63'), deep = rgb('#4b4f3c');
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
      const r = RG * Math.pow(i / nr, wood ? 1.45 : 0.85), a = (j / na) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = ground(x, z), p = pondAt(x, z), n = vnoise(x * 0.7 + 40, z * 0.7 + 40), n2 = vnoise(x * 2.6 + 90, z * 2.6 + 90);
      for (let k = 0; k < 3; k++) { let v = lerp(lerp(G[2][k], G[0][k], n), G[1][k], ss(0.55, 0.9, n2) * 0.7); v = lerp(v, mud[k], ss(1.22 + n2 * 0.12, 1.02, p)); v = lerp(v, deep[k], ss(0.95, 0.6, p)); v = lerp(v, sand[k], ss(-0.08, -0.3, y + (n2 - 0.5) * 0.14) * (p > 1.2 && !wood ? 1 : 0)); v = lerp(v, wet[k], ss(-0.95, -1.12, y)); c[k] = v / 255; }
      const q = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); pos.push(x, y, z); col.push(q.r, q.g, q.b); uv.push(x / 13 + 0.5, z / 13 + 0.5);
    }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + 1, d = a + na + 1, e = d + 1; idx.push(a, b, e, a, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const land = add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: dirt(), roughness: 1, envMapIntensity: 0.4 }))); land.receiveShadow = true;

    // 바다와 연못
    const nm = noiseNormals(), nm2 = nm.clone(); nm.repeat.set(60, 60); nm2.repeat.set(3, 3); nm2.needsUpdate = true; this.nm = nm; this.nm2 = nm2;
    if (!wood) { const sea = add(new THREE.Mesh(new THREE.CircleGeometry(148, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a6b80', roughness: 0.2, normalMap: nm, normalScale: new THREE.Vector2(0.34, 0.34), envMapIntensity: 1.1 }))); sea.position.y = SEA;
    const shore = add(new THREE.Mesh(new THREE.RingGeometry(9, 15.4, 128, 6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: this.u }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vP; uniform float uT; float wo(float a){ return 1.0 + 0.09 * sin(a * 2.0 + 0.4) + 0.06 * sin(a * 3.0 + 0.92) + 0.03 * sin(a * 7.0 + 0.4); }
      void main(){ float a = atan(vP.z, vP.x), r = length(vP.xz) / wo(a) - 11.35; float s = 0.0; for (int i = 0; i < 3; i++) { float k = float(i), ph = fract(uT * 0.09 + k / 3.0 + 0.05 * sin(a * 5.0 + k)), q = 2.2 * (1.0 - ph); s += smoothstep(0.13, 0.0, abs(r - q + 0.1 * sin(a * 23.0 + k * 2.0 + uT * 0.4))) * smoothstep(0.0, 0.5, ph) * smoothstep(1.0, 0.85, ph); } gl_FragColor = vec4(vec3(0.95, 0.98, 0.97), s * 0.75); }` }))); shore.position.y = SEA + 0.012; }
    const pw = []; for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, r = POND.r * wob(a, 1.4) * 1.06; pw.push(new THREE.Vector2(Math.cos(a) * r * 1.18, -Math.sin(a) * r)); }
    const pond = add(new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pw)).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: wood ? '#3c5742' : '#3f6a62', roughness: 0.08, metalness: 0.1, normalMap: nm2, normalScale: new THREE.Vector2(0.16, 0.16), transparent: true, opacity: 0.86, envMapIntensity: 1.25 }))); pond.position.set(POND.x, WATER, POND.z); { const U = pond.geometry.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / 6, U.getY(i) / 6); } pond.receiveShadow = true;

    // 풀: 몇 가닥씩 묶은 포기를 심는다
    const bp = [], bn = [], bc = [], bi = []; for (let b = 0; b < 6; b++) { const a = hash(b, 1) * 6.28, w = 0.011 + hash(b, 2) * 0.006, h = 0.6 + hash(b, 3) * 0.55, l = 0.12 + hash(b, 4) * 0.3, ox = (hash(b, 5) - 0.5) * 0.17, oz = (hash(b, 6) - 0.5) * 0.17, cx = Math.cos(a), sz = Math.sin(a), o = bp.length / 3; for (const [t, k] of [[0, 1], [0.5, 0.85], [1, 0]]) for (const s of k ? [-1, 1] : [0]) { bp.push(ox + cx * w * s * k * 1.4 - sz * l * t * t * 0.35, h * t, oz + sz * w * s * k * 1.4 + cx * l * t * t * 0.35); bn.push(0, 1, 0.15); const q = lerp(0.4, 1.12, t); bc.push(q, q, q * 0.92); } bi.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4); }
    const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3)); blade.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); blade.setIndex(bi);
    const N = mobile ? (wood ? 4000 : 5200) : 13000, grass = new THREE.InstancedMesh(blade, sway(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.35 }), this.u, 0.075), N), r = rng(77), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), k3 = new THREE.Color(), gc = (wood ? ['#748f3a', '#889a45', '#56752f', '#9a9a4c'] : ['#7f9a3e', '#96a64a', '#5f8036', '#a8a857']).map(C); let n = 0;
    for (let t = 0; n < N && t < N * 6; t++) { const a = r() * 6.283, R = (wood ? 14 : 10.3) * Math.sqrt(r()), x = Math.cos(a) * R, z = Math.sin(a) * R, y = ground(x, z), p = pondAt(x, z); if (p < 1.1 + r() * 0.12 || y < -0.16 - r() * 0.1) continue; if (wood && vnoise(x * 0.55 + 60, z * 0.55 + 60) < 0.3 + r() * 0.35) continue; const cl = vnoise(x * 0.8 + 20, z * 0.8 + 20), h = lerp(0.085, 0.2, cl * r()) * (p < 1.5 ? 1.35 : 1) * (R > 7.4 ? 1.7 : 1) * (mobile ? 1.15 : 1); P.set(x, y - 0.01, z); Q.setFromAxisAngle(Y, r() * 6.28); S.set(mobile ? 1.7 : 1.25, h, mobile ? 1.7 : 1.25); grass.setMatrixAt(n, M.compose(P, Q, S)); grass.setColorAt(n, k3.copy(gc[Math.floor(r() * 4)]).lerp(gc[2], cl * 0.5)); n++; }
    grass.count = n; grass.receiveShadow = true; grass.frustumCulled = false; add(grass);
    // 연못가 갈대
    const reedG = blade.clone(), reeds = new THREE.InstancedMesh(reedG, grass.material, wood ? 34 : 90); n = 0; for (let i = 0; i < reeds.count; i++) { const a = lerp(3.35, 6.1, hash(i, 1)) , q = POND.r * wob(a, 1.4) * lerp(0.95, 1.12, hash(i, 2)), x = POND.x + Math.cos(a) * q * 1.18, z = POND.z + Math.sin(a) * q; reeds.setMatrixAt(n++, M.compose(P.set(x, ground(x, z) - 0.03, z), Q.setFromAxisAngle(Y, i), S.set(1.5, 0.75 + hash(i, 3) * 0.55, 1.5))); reeds.setColorAt(n - 1, k3.set('#8d9a52').lerp(gc[2], hash(i, 4) * 0.7)); } reeds.frustumCulled = false; reeds.castShadow = true; add(reeds);

    // 꽃: 분홍 갯질경이와 흰 들꽃
    const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 240), st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.004, 0.005, 1, 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#6f8a42', roughness: 1 }), 240); n = 0;
    for (let i = 0; i < 48 && n < 240; i++) { const a = hash(i, 11) * 6.28, R = lerp(2.5, 9.3, Math.sqrt(hash(i, 12))), cx = Math.cos(a) * R, cz = Math.sin(a) * R, pink = hash(i, 13) > 0.42; if (pondAt(cx, cz) < 1.25) continue; for (let j = 0; j < 5; j++) { const x = cx + (hash(i, j + 20) - 0.5) * 0.4, z = cz + (hash(i, j + 30) - 0.5) * 0.4, y = ground(x, z), h = 0.13 + hash(i, j + 40) * 0.1, s = pink ? 0.026 : 0.019; if (y < -0.3) continue; st.setMatrixAt(n, M.compose(P.set(x, y, z), Q.identity(), S.set(1, h, 1))); fl.setMatrixAt(n, M.compose(P.set(x, y + h, z), Q, S.set(s, s * 0.72, s))); fl.setColorAt(n, k3.set(pink ? (wood ? ['#8d7fc0', '#a493cf', '#7a6cb0'] : ['#d98fa8', '#e3a5b6', '#c97893'])[j % 3] : ['#f6f3e6', '#f2e7a8'][j % 2])); n++; } }
    fl.count = st.count = n; add(fl); add(st);

    // 바위
    let rock = new THREE.IcosahedronGeometry(1, 5); rock.deleteAttribute('normal'); rock.deleteAttribute('uv'); rock = mergeVertices(rock, 1e-4); const rp = rock.attributes.position; for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), q = 0.72 + 0.34 * vnoise(x * 1.7 + 9 + y, z * 1.7 + 9 - y) + 0.14 * vnoise(x * 5 + 30, y * 5 + z * 4 + 30) + 0.05 * vnoise(x * 13 + 60, y * 12 + z * 11 + 60); rp.setXYZ(i, x * q, y * q * 0.72, z * q); } rock.computeVertexNormals();
    const rocks = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.4 }), 74); n = 0;
    for (let i = 0; i < 74; i++) { const near = i < 12, a = near ? lerp(3.0, 6.6, hash(i, 51)) : (i / 62) * 6.28 + hash(i, 52) * 0.5, R = near ? POND.r * wob(a, 1.4) * 1.08 : lerp(wood ? 7.2 : 8.6, wood ? 15 : 11.3, hash(i, 53)) * wob(a, 0.4), x = near ? POND.x + Math.cos(a) * R * 1.18 : Math.cos(a) * R, z = near ? POND.z + Math.sin(a) * R : Math.sin(a) * R, s = near ? 0.08 + hash(i, 54) * 0.15 : 0.14 + Math.pow(hash(i, 55), 2.2) * 0.72; Q.setFromEuler(new THREE.Euler(hash(i, 56) * 0.6, hash(i, 57) * 6.28, hash(i, 58) * 0.6)); rocks.setMatrixAt(n, M.compose(P.set(x, Math.max(SEA - 0.1, ground(x, z)) + s * 0.12, z), Q, S.set(s, s * lerp(0.7, 1.15, hash(i, 59)), s))); rocks.setColorAt(n++, k3.set((wood ? ['#7d8460', '#85857a', '#6d7a4a'] : ['#8f8d84', '#7b7a74', '#a39c8c'])[i % 3])); }
    rocks.castShadow = rocks.receiveShadow = true; add(rocks);
    if (wood) { plantForest(this, add, { mobile, ground, pondAt, pond: POND, water: WATER, wob }); return; }
    // 멀리 보이는 섬
    const isle = (x, z, w, h, s) => { const q = new THREE.PlaneGeometry(w, h, 60, 1), a = q.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { const t = (a.getX(i) / w + 0.5); a.setY(i, h * Math.pow(Math.sin(Math.PI * t), 0.7) * (0.45 + 0.55 * vnoise(t * 5 + s, s)) + 0.35 * vnoise(t * 26 + s, 3) * Math.sin(Math.PI * t) - h / 2 + h / 2); } else a.setY(i, 0); const m = add(new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: '#5f7f86', side: THREE.DoubleSide }))); m.position.set(x, SEA - 0.05, z); m.lookAt(0, SEA, 0); };
    isle(-46, -78, 44, 9, 3); isle(28, -96, 30, 6, 8); isle(88, -20, 38, 8, 14); isle(-92, 26, 40, 7, 21); isle(20, 96, 46, 8, 27);
  }
  // 카메라가 보는 방향을 알려 주면 그 앞을 가리는 나무가 비켜난다
  look(cam) { if (!this.view) return; const x = cam.position.x, z = cam.position.z, d = Math.hypot(x, z) || 1; this.view.value.set(x / d, z / d, d, Math.tan((cam.fov * Math.PI) / 360) * cam.aspect); }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.normalMap?.dispose(); o.material.dispose(); } o.dispose?.(); }); this.group.removeFromParent(); this.env.dispose(); }
  update(t) { this.u.value = t; this.nm.offset.set(t * 0.012, t * 0.02); this.nm2.offset.set(t * 0.012, t * 0.008); }
}
