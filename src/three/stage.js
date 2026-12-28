import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BY_ID, PREDATORS } from '../data/breeds.js';
import { NEED, NEXT, hunter } from '../sim/flock.js';
import { Bird, dropModels, hasModel, model } from './bird.js';
import { Egg, Shell } from './egg.js';
import { featherMaterial } from './feathers.js';
import { Field, MAPS, POND, ROAM, WATER, ground, pondAt } from './field.js';
import { clamp, lerp, ss } from './util.js';
import { measure } from './shape.js';

const SWIM = new Set(['duck', 'goose', 'penguin']), rnd = (a, b) => a + Math.random() * (b - a), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// 흩날리는 깃털
class Fluff {
  constructor(scene) {
    const g = new THREE.PlaneGeometry(0.07, 0.13, 1, 4), n = g.attributes.position.count, P = g.attributes.position; for (let i = 0; i < n; i++) P.setZ(i, P.getY(i) ** 2 * 3);
    g.setAttribute('fuv', g.attributes.uv); g.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    this.m = new THREE.InstancedMesh(g, featherMaterial('contour'), 140); this.m.material.side = THREE.DoubleSide; this.m.frustumCulled = false; this.p = []; this.m.count = 0; scene.add(this.m); this.o = new THREE.Object3D(); this.c = new THREE.Color();
  }
  burst(p, color, n = 14, s = 1) { for (let i = 0; i < n && this.p.length < 140; i++) this.p.push({ x: p.x, y: p.y, z: p.z, vx: rnd(-1, 1) * s, vy: rnd(0.4, 1.7) * s, vz: rnd(-1, 1) * s, a: rnd(0, 6), t: 0, l: rnd(1.6, 3.2), s: rnd(0.6, 1.2) * Math.sqrt(s), c: Array.isArray(color) ? color[i % color.length] : color }); }
  update(dt, t) {
    this.p = this.p.filter((q) => (q.t += dt) < q.l); this.m.count = this.p.length;
    this.p.forEach((q, i) => { const k = Math.exp(-dt * 2.6); q.vx = q.vx * k + dt * 0.25; q.vz *= k; q.vy = q.vy * k - dt * 1.15; q.x += q.vx * dt; q.z += q.vz * dt; q.y = Math.max(ground(q.x, q.z) + 0.03, q.y + q.vy * dt); const { o } = this; o.position.set(q.x + Math.sin(t * 3 + q.a) * 0.05, q.y, q.z); o.rotation.set(1.2 + Math.sin(t * 2.6 + q.a) * 0.6, q.a + t, Math.cos(t * 2.1 + q.a) * 0.6); o.scale.setScalar(q.s * ss(q.l, q.l - 0.5, q.t)); o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); this.m.setColorAt(i, this.c.set(q.c)); });
    this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
  }
}

export class Stage {
  constructor(el, { onPick, onGone, sound, map = 'island' }) {
    Object.assign(this, { map, el, onPick, onGone, sound, actors: new Map(), want: [], hunts: [], shells: [], sel: null, t: 0, pad: { b: 0, t: 0 } });
    const mobile = (this.mobile = matchMedia('(pointer: coarse)').matches), r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })); this.q = mobile ? 0.7 : 1;
    this.ratio = Math.min(devicePixelRatio, mobile ? 1.75 : 2); r.setPixelRatio(this.ratio); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.08; r.domElement.style.background = '#000'; el.appendChild(r.domElement);
    const s = (this.scene = new THREE.Scene()); this.field = new Field(s, r, mobile, map);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); s.add(this.hemi); const sun = (this.sun = new THREE.DirectionalLight('#ffffff', 1)); sun.castShadow = true; sun.shadow.mapSize.setScalar(mobile ? 1536 : 2560); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.022; s.add(sun); this.light();
    this.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 400); const c = (this.ctl = new OrbitControls(this.cam, r.domElement)); c.enableDamping = true; c.minPolarAngle = 0.35; c.maxPolarAngle = 1.5; c.rotateSpeed = 0.75; c.minDistance = 2.2; c.maxDistance = 23; c.screenSpacePanning = false; c.addEventListener('start', () => { this.focus = null; this.home = 0; });
    this.fluff = new Fluff(s);
    // 고른 새 발밑의 고리. 누른 만큼 채워진다
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { p: { value: 0 } }, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 v; uniform float p; void main(){ float a = fract(atan(v.x, v.z) / 6.28318 + 0.5); bool on = a < p; gl_FragColor = vec4(on ? vec3(1.0, 0.72, 0.1) : vec3(1.0), on ? 0.98 : 0.6);\n#include <colorspace_fragment>\n}' })); this.ring.visible = false; this.ring.renderOrder = 2; s.add(this.ring); this.prog = 0;
    let down = null; const dom = r.domElement; dom.addEventListener('pointerdown', (e) => { down = e.isPrimary ? [e.clientX, e.clientY] : null; }); dom.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 9) return; down = null; const b = dom.getBoundingClientRect(), id = this.pick(e.clientX - b.left, e.clientY - b.top); this.onPick(id); });
    dom.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || e.buttons) return; const b = dom.getBoundingClientRect(); dom.style.cursor = this.pick(e.clientX - b.left, e.clientY - b.top) ? 'pointer' : 'grab'; });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize(true); r.setAnimationLoop(() => this.frame());
  }

  // ── 맵 ──
  light() { const m = MAPS[this.map], { sun, hemi } = this, q = m.sun.r, c = sun.shadow.camera; hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2]; sun.color.set(m.sun.c); sun.intensity = m.sun.i; sun.position.set(...m.sun.p); Object.assign(c, { left: -q, right: q, top: q, bottom: -q, near: 1, far: m.sun.far }); c.updateProjectionMatrix(); }
  setMap(id) {
    if (id === this.map || !MAPS[id]) return; this.field.dispose(); this.map = id; this.field = new Field(this.scene, this.renderer, this.mobile, id); this.light();
    // 살던 새와 알은 그대로 옮겨 오고, 물에 빠질 자리면 물가로 내보낸다
    for (const a of this.actors.values()) { if (a.taken) continue; if (a.data.stage === 'egg' || !SWIM.has(a.body.F.k)) this.dry(a, 1.25); a.gy = undefined; a.swim = 0; a.mode = 'idle'; a.left = rnd(0.3, 2); this.put(a); }
    for (const x of this.shells) x.dispose(); this.shells = []; this.reset();
  }

  // ── 목록과 화면 맞추기 ──
  sync(list) {
    this.want = list; const keep = new Set(list.map((b) => b.id));
    for (const [id, a] of this.actors) if (!keep.has(id)) { a.body.dispose(); this.actors.delete(id); }
    for (const b of list) { const a = this.actors.get(b.id); if (!a) continue; if (a.data.stage !== b.stage) this.evolve(a, b); else if (b.stage === 'egg' && b.n !== a.data.n) a.body.crack(b.n); a.data = b; if (b.stage !== 'adult' && b.n >= NEED[b.stage] - 4) this.prime(b); }
  }
  prime(b) { const k = BY_ID[b.breed], st = NEXT[b.stage]; if (!hasModel(k, st, this.q)) setTimeout(() => model(k, st, this.q), 60); }
  body(b) { const k = BY_ID[b.breed]; return b.stage === 'egg' ? new Egg(k, measure(k, 'adult').scale) : new Bird(k, b.stage, this.q); }
  // 한 프레임에 한 마리씩만 만들어 화면이 멈추지 않게 한다
  spawn() {
    const b = this.want.find((x) => !this.actors.has(x.id)); if (!b) return false; const body = this.body(b), a = { id: b.id, data: b, body, yaw: rnd(-1, 1), speed: 0, walk: 0, swim: 0, dip: 0, fall: 0, mode: 'idle', left: rnd(0.4, 2), attn: 0, flee: 0, pop: 1, tx: 0, tz: 0 }, from = b.from && this.actors.get(b.from);
    if (from) { const s = from.body.F.scale; a.x = from.x - Math.sin(from.yaw) * 0.95 * s; a.z = from.z - Math.cos(from.yaw) * 0.95 * s; a.pop = 0; from.attn = 0; from.mode = 'walk'; from.left = 2; from.tx = from.x + Math.sin(from.yaw) * 1.3; from.tz = from.z + Math.cos(from.yaw) * 1.3; this.dry(a, 1.22); this.fluff.burst({ x: a.x, y: ground(a.x, a.z) + 0.3, z: a.z }, BY_ID[b.breed].c.b ?? '#ffffff', 6, 0.6); }
    else { this.place(a); if (this.booted && b.stage !== 'egg') { a.fall = 1; body.flutter(); } }
    body.crack?.(b.n); this.scene.add(body.root); this.actors.set(b.id, a); if (body.root) this.put(a); if (this.actors.size % 8 === 0) this.tidy(); return true;
  }
  tidy() { dropModels(new Set([...this.want.flatMap((b) => ['chick', 'teen', 'adult'].map((s) => `${b.breed}|${s}|${this.q}`)), `eagle|adult|${this.q}`, `gull|adult|${this.q}`])); }
  place(a) { let best = -1; for (let i = 0; i < 24; i++) { const g = rnd(0, 6.28), r = 3 * Math.sqrt(Math.random()), x = Math.cos(g) * r * 1.15 + MAPS[this.map].spawn, z = Math.sin(g) * r + 1.1; if (pondAt(x, z) < 1.25) continue; let d = 9; for (const o of this.actors.values()) d = Math.min(d, Math.hypot(o.x - x, o.z - z)); if (d > best) { best = d; a.x = x; a.z = z; } if (d > 1.7) break; } a.yaw = Math.atan2(this.cam.position.x - a.x, this.cam.position.z - a.z) + rnd(-1.1, 1.1); }
  dry(a, k) { for (let i = 0; i < 40 && pondAt(a.x, a.z) < k; i++) { const dx = a.x - POND.x, dz = a.z - POND.z, l = Math.hypot(dx, dz) || 1; a.x += (dx / l || 1) * 0.12; a.z += (dz / l) * 0.12; } const r = Math.hypot(a.x, a.z); if (r > ROAM + 0.6) { a.x *= (ROAM + 0.6) / r; a.z *= (ROAM + 0.6) / r; } }
  evolve(a, b) {
    const old = a.body, k = BY_ID[b.breed], h0 = old.F.top * old.F.scale, p = old.root.position.clone(); if (a.data.stage === 'egg') { const s = new Shell(k, old.size, p); this.scene.add(s.root); this.shells.push(s); }
    a.body = this.body(b); this.scene.add(a.body.root); a.pop = 0; a.from = Math.min(1, h0 / (a.body.F.top * a.body.F.scale)) * (a.data.stage === 'egg' ? 0.8 : 1); a.attn = 1.6; a.body.flutter(); old.dispose();
    this.fluff.burst({ x: a.x, y: p.y + h0 * 0.6, z: a.z }, [k.chick[1], k.c.b ?? '#ffffff'], 16, 0.9); a.data = b; this.put(a);
  }

  // ── 누르기 ──
  react(id) { const a = this.actors.get(id); if (!a || a.taken) return; a.attn = 3.4; a.hop = 1; a.flee = 0; if (a.data.stage !== 'egg') { a.body.flutter(); a.body.call(); } }
  pick(px, py) {
    const { clientWidth: W, clientHeight: H } = this.el, v = new THREE.Vector3(), f = H / 2 / Math.tan((this.cam.fov * Math.PI) / 360); let best = null, bs = 1;
    for (const a of this.actors.values()) { if (a.taken) continue; const { F, root } = a.body, s = root.scale.x, h = F.top * s * (a.swim > 0.5 && F.k === 'penguin' ? 0.4 : 1); v.set(root.position.x, root.position.y + h * 0.5, root.position.z); const d = v.distanceTo(this.cam.position); v.project(this.cam); if (v.z > 1) continue; const x = (v.x / 2 + 0.5) * W, y = (-v.y / 2 + 0.5) * H, ry = Math.max((h * 0.56 * f) / d, 21), rx = Math.max((Math.max(F.L * 0.55, F.R * 1.2) * s * f) / d, 21), e = Math.hypot((px - x) / rx, (py - y) / ry); const score = e + d * 0.008; if (e < 1 && (!best || score < bs)) { best = a.id; bs = score; } }
    return best;
  }
  select(id, p = 0) { this.sel = id; this.want01 = p; if (!id) this.focus = null; }
  lookAt(id) { this.focus = id; } reset() { this.focus = null; this.home = 1; }
  // 가까이 보던 중이면 마당 전체가 보이도록 물러난다
  back() { if (this.focus || this.cam.position.distanceTo(this.ctl.target) < 8) this.reset(); }

  // ── 낚아채기 ──
  snatch(id) {
    const a = this.actors.get(id); if (!a || a.taken) return false; const look = BY_ID[a.data.breed], kind = hunter(look.cm, a.data.stage, this.map), hawk = new Bird(PREDATORS[kind], 'adult', this.q); a.taken = true; a.attn = 0; this.back();
    const R = new THREE.Vector3().subVectors(this.cam.position, this.ctl.target).setY(0).normalize(), side = new THREE.Vector3(R.z, 0, -R.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1), s = a.body.root.scale.x, G = new THREE.Vector3(a.x, a.body.root.position.y + a.body.F.top * s * 0.9 + hawk.F.scale * 0.32, a.z), at = (x, y, z) => G.clone().addScaledVector(side, x * (this.map === 'forest' ? 0.75 : 1)).addScaledVector(R, z).setY(Math.max(1.2, G.y + y * (this.map === 'forest' && y > 2 ? 1.55 : 1)));
    const path = new THREE.CatmullRomCurve3([at(17, 9, -9), at(7.5, 3.6, -3.4), at(2.4, 0.75, -0.7), G, at(-2.6, 1.3, 0.5), at(-8.5, 4.8, -2), at(-21, 11, -14)], false, 'catmullrom', 0.5);
    this.scene.add(hawk.root); this.hunts.push({ hawk, a, path, t: 0, kind, hold: false }); this.sound?.(kind);
    for (const o of this.actors.values()) if (o !== a && !o.taken && o.data.stage !== 'egg') { const d = Math.hypot(o.x - a.x, o.z - a.z); if (d < 4.5) { o.flee = 2.4 - d * 0.2; o.wait = 0.75 + d * 0.06; o.fx = o.x - a.x; o.fz = o.z - a.z; } }
    return kind;
  }
  hunt(h, dt) {
    h.t += dt; const T = [0, 1.05, 1.55, 1.85, 2.3, 3.3, 5.0]; let i = 0; while (i < 5 && h.t > T[i + 1]) i++; const u = (i + clamp((h.t - T[i]) / (T[i + 1] - T[i]))) / 6, p = h.path.getPoint(u), d = h.path.getTangent(Math.min(0.999, u)), { hawk, a } = h, b = hawk.b, t = this.t;
    hawk.root.position.copy(p).y -= hawk.F.hy * hawk.F.scale; const yaw = Math.atan2(d.x, d.z), roll = clamp(turn(h.yaw ?? yaw, yaw) / Math.max(dt, 0.001) * 0.25, -0.6, 0.6); h.yaw = yaw; h.roll = lerp(h.roll ?? 0, -roll, 0.08); hawk.root.rotation.set(-Math.asin(clamp(d.y, -1, 1)) * 0.75, yaw, h.roll, 'YXZ');
    const near = ss(1.0, 1.7, h.t) * ss(2.3, 1.9, h.t), glide = h.t < 1.15 ? 0.25 : 1, w = h.kind === 'eagle' ? 10.5 : 14; h.ph = (h.ph ?? 0) + dt * w; const f = Math.sin(h.ph) * 0.62 * glide + 0.16 + near * 0.35, g = Math.sin(h.ph - 0.95) * 0.5 * glide - 0.08;
    b.wl.rotation.z = -f; b.wr.rotation.z = f; b.hl.rotation.z = -g; b.hr.rotation.z = g; b.wl.rotation.x = b.wr.rotation.x = -near * 0.35; b.body.rotation.x = -near * 0.5; b.ll.rotation.x = b.lr.rotation.x = -near * 0.9 + (h.hold ? 0.1 : 0.7 * (1 - near)); b.head.rotation.x = near * 0.5 + 0.12; b.jaw.rotation.x = h.t > 0.2 && h.t < 0.8 ? 0.35 : 0; b.lidl.scale.setScalar(0.001); b.lidr.scale.setScalar(0.001);
    if (!h.hold && h.t >= 1.85) { h.hold = true; const c = BY_ID[a.data.breed]; if (a.data.stage !== 'egg') { this.fluff.burst(a.body.root.position.clone().setY(p.y - 0.3), c.c.b ?? '#ffffff', 22, 1.2); a.body.call(); this.sound?.(c.kind, a.data.stage); } }
    if (h.hold) { const B = a.body, s = B.root.scale.x, sw = Math.sin(t * 5) * 0.16, hang = B.F.top * s * (a.data.stage === 'egg' ? 1 : 0.86); B.root.position.set(p.x - Math.sin(yaw) * 0.12 * hawk.F.scale, p.y - hawk.F.scale * 0.3 - hang, p.z - Math.cos(yaw) * 0.12 * hawk.F.scale); B.root.rotation.set(0.12 + sw * 0.6, yaw, sw, 'YXZ'); B.update({ dt, t, air: 1 }); } else a.body.update({ dt, t, air: 0 });
    if (h.t < 5) return true; hawk.dispose(); this.onGone(a.id); return false;
  }

  // ── 행동 ──
  think(a) {
    const F = a.body.F, sw = SWIM.has(F.k), r = Math.random(); a.dip = 0;
    if (a.mode === 'walk' ? r < 0.75 : r < 0.42) { if (r < 0.28 && !a.swim) { a.mode = 'dip'; a.left = rnd(1.4, 3.4); return; } a.mode = 'idle'; a.left = rnd(1.2, 4.2); return; }
    a.mode = 'walk'; a.left = 9; let c = null; if (a.data.stage === 'chick' || a.data.stage === 'teen') for (const o of this.actors.values()) if (o.data.stage === 'adult' && !o.taken && BY_ID[o.data.breed].kind === F.k && (!c || (o.data.breed === a.data.breed && c.data.breed !== a.data.breed) || Math.hypot(o.x - a.x, o.z - a.z) < Math.hypot(c.x - a.x, c.z - a.z))) c = o;
    for (let i = 0; i < 12; i++) { let x, z; if (c && Math.random() < 0.8) { const g = rnd(0, 6.28); x = c.x + Math.cos(g) * 1.1; z = c.z + Math.sin(g) * 1.1; } else if (sw && Math.random() < 0.42) { const g = rnd(0, 6.28), q = Math.sqrt(Math.random()) * 1.7; x = POND.x + Math.cos(g) * q; z = POND.z + Math.sin(g) * q; } else { const g = rnd(0, 6.28), q = ROAM * Math.sqrt(Math.random()) * 0.92; x = Math.cos(g) * q; z = Math.sin(g) * q; }
      if (Math.hypot(x, z) > ROAM || (!sw && pondAt(x, z) < 1.18)) continue; a.tx = x; a.tz = z; return; }
    a.mode = 'idle'; a.left = 1;
  }
  move(a, dt) {
    const F = a.body.F, s = F.scale, egg = a.data.stage === 'egg', sw = SWIM.has(F.k); a.attn = Math.max(0, a.attn - dt); let goal = 0, dx = 0, dz = 0, run = 0;
    if (egg) return;
    if (a.wait > 0) a.wait -= dt; else if (a.flee > 0) { a.flee -= dt; run = 1; dx = a.fx; dz = a.fz; goal = 2.1; if (a.body.s.flap < 0.2) a.body.s.flap = 0.5; }
    else if (a.attn > 0) { const y = Math.atan2(this.cam.position.x - a.x, this.cam.position.z - a.z) + 0.55; a.yaw += turn(a.yaw, y) * (1 - Math.exp(-dt * 3)); a.dip = 0; if (a.attn < 0.1) { a.mode = 'idle'; a.left = 0.6; } }
    else { a.left -= dt; if (a.left < 0) this.think(a); if (a.mode === 'walk') { dx = a.tx - a.x; dz = a.tz - a.z; const d = Math.hypot(dx, dz); if (d < 0.22) { a.left = 0; } else goal = Math.min(1, d * 1.6); } a.dip = a.mode === 'dip' ? 1 : 0; }
    if (goal) { const y = Math.atan2(dx, dz); a.yaw += turn(a.yaw, y) * (1 - Math.exp(-dt * (run ? 9 : 3.6))); goal *= Math.max(0.15, Math.cos(turn(a.yaw, y))); }
    const base = { chicken: 0.62, duck: 0.45, goose: 0.62, penguin: 0.4, pigeon: 0.62, sparrow: 0.85 }[F.k] * Math.pow(s, 0.55); a.speed = lerp(a.speed, goal * base, 1 - Math.exp(-dt * 6)); a.x += Math.sin(a.yaw) * a.speed * dt; a.z += Math.cos(a.yaw) * a.speed * dt; a.walk = clamp(a.speed / base); a.run = run;
    // 서로 겹치지 않게 밀어낸다
    const ra = this.rad(a); for (const o of this.actors.values()) { if (o === a || o.taken) continue; const ex = a.x - o.x, ez = a.z - o.z, d = Math.hypot(ex, ez) || 0.01, m = ra + this.rad(o); if (d < m) { const k = Math.min(1, dt * 5) * (m - d) / d; a.x += ex * k; a.z += ez * k; if (a.mode === 'walk' && Math.random() < dt * 0.9) a.left = 0; } }
    const r = Math.hypot(a.x, a.z); if (r > ROAM + 0.5) { a.x *= (ROAM + 0.5) / r; a.z *= (ROAM + 0.5) / r; a.left = Math.min(a.left, 0.2); } if (!sw && pondAt(a.x, a.z) < 1.1) { this.dry(a, 1.12); a.left = Math.min(a.left, 0.3); }
  }
  rad(a) { const F = a.body.F; return a.data.stage === 'egg' ? F.scale * 0.65 : Math.max(F.R * 1.35, F.k === 'penguin' ? 0 : F.L * 0.42) * F.scale; }
  put(a, dt = 0) {
    const { root, F } = a.body, egg = a.data.stage === 'egg', s = F.scale; a.pop = Math.min(1, a.pop + dt * (egg ? 3 : 1.7)); const e = a.pop < 1 ? 1 + 2.2 * Math.pow(a.pop - 1, 3) + 1.2 * Math.pow(a.pop - 1, 2) : 1, g = ground(a.x, a.z); root.scale.setScalar(s * lerp(egg ? 0.05 : a.from ?? 1, 1, e));
    const deep = egg ? 0 : (F.hy - F.R * (F.k === 'penguin' ? 0.15 : 0.42)) * s, wy = SWIM.has(F.k) && pondAt(a.x, a.z) < 1.05 ? WATER - deep : -9, dive = F.k === 'penguin' && !egg && pondAt(a.x, a.z) < 0.78, on = dive || (!egg && F.k !== 'penguin' && wy > g + 0.015) ? 1 : 0, y0 = dive ? wy : Math.max(g, wy); a.swim = lerp(a.swim, on, dt ? 1 - Math.exp(-dt * 5) : 1); a.gy = lerp(a.gy ?? y0, y0, dt ? 1 - Math.exp(-dt * (F.k === 'penguin' ? 5 : 12)) : 1);
    a.hop = Math.max(0, (a.hop ?? 0) - dt * 2.7); if (a.fall > 0) { a.fall = Math.max(0, a.fall - dt * 0.95); if (a.body.s.flap < 0.35) a.body.s.flap = 0.6; if (!a.fall) this.fluff.burst({ x: a.x, y: g + 0.2, z: a.z }, BY_ID[a.data.breed].c.b ?? '#ffffff', 6, 0.7); }
    const bob = a.swim * Math.sin(this.t * 1.9 + a.x * 3) * 0.012; root.position.set(a.x, a.gy + bob + Math.sin(a.hop * Math.PI) * 0.13 * (egg ? 0.5 : 1) + a.fall * a.fall * 2.6 + (egg ? 0.0 : 0.004), a.z); root.rotation.set(0, a.yaw, 0);
  }

  frame(step) {
    const tick = performance.now(), dt = step ?? Math.min(0.05, (tick - (this.tick ?? tick)) / 1000), t = (this.t += dt); this.tick = tick; if (!step && !this.spawn()) this.booted = true;
    for (const a of this.actors.values()) { if (a.taken) continue; this.move(a, dt); this.put(a, dt); a.body.update({ dt, t, walk: a.walk ?? 0, swim: a.swim, dip: a.dip, run: a.run ?? 0 }); }
    this.hunts = this.hunts.filter((h) => this.hunt(h, dt)); this.shells = this.shells.filter((s) => s.update(dt) || (s.dispose(), false)); this.fluff.update(dt, t); this.field.update(t);
    const S = this.sel && this.actors.get(this.sel); this.ring.visible = !!S && !S.taken; if (this.ring.visible) { const q = Math.max(0.24, this.rad(S) * 1.25); this.prog = lerp(this.prog, this.want01 ?? 0, 1 - Math.exp(-dt * 14)); this.ring.material.uniforms.p.value = this.prog; this.ring.scale.set(q, 1, q); this.ring.position.set(S.x, Math.max(ground(S.x, S.z), S.swim > 0.3 ? WATER : -9) + 0.1, S.z); this.ring.rotation.y = Math.atan2(this.cam.position.x - S.x, this.cam.position.z - S.z); }
    const A = this.focus && this.actors.get(this.focus), T = this.ctl.target, k = 1 - Math.exp(-dt * 3.2); if (A && !A.taken) { const F = A.body.F, h = F.top * A.body.root.scale.x, off = this.cam.position.clone().sub(T), want = new THREE.Vector3(A.x, A.body.root.position.y + h * 0.55, A.z), d = Math.max(2.3, h * (this.cam.aspect < 0.8 ? 5.2 : 3.6)); T.lerp(want, k); off.setLength(lerp(off.length(), d, k)); if (off.y / off.length() > 0.36) off.y = lerp(off.y, off.length() * 0.3, k); this.cam.position.copy(T).add(off); }
    else if (this.home) { const h = this.homePose(); T.lerp(h.t, k); this.cam.position.lerp(h.p, k); if (this.cam.position.distanceTo(h.p) < 0.05) this.home = 0; }
    T.x = clamp(T.x, -6, 6); T.z = clamp(T.z, -6, 6); T.y = clamp(T.y, 0, 2); this.ctl.update(); const cp = this.cam.position, gy = Math.max(ground(cp.x, cp.z), -0.9) + 0.28; if (cp.y < gy) cp.y = gy;
    this.field.look(this.cam); this.renderer.render(this.scene, this.cam);
    // 느린 기기에서는 해상도를 낮춰 움직임을 지킨다
    if (!step && document.visibilityState === 'visible') { const now = performance.now(), ms = now - (this.last ?? now); this.last = now; if (ms < 400) this.avg = lerp(this.avg ?? 16, ms, 0.03); this.cnt = (this.cnt ?? 0) + 1; if (this.cnt > 150 && this.avg > 30 && this.ratio > 0.8) { this.ratio = Math.max(0.8, this.ratio * 0.8); this.cnt = 0; this.avg = 20; this.renderer.setPixelRatio(this.ratio); this.resize(); } }
  }
  homePose() { const w = this.cam.aspect, d = clamp(6 / (2 * Math.tan(0.2793) * w), 13, 20), t = new THREE.Vector3(0.1, 0.75, 0); return { t, p: t.clone().add(new THREE.Vector3(-0.1, w < 0.8 ? 0.42 : 0.27, 1).normalize().multiplyScalar(d)) }; }
  setPad(b, t = 0) { this.pad = { b, t }; this.resize(); }
  resize(first) { const { clientWidth: w, clientHeight: h } = this.el; if (!w || !h) return; this.renderer.setSize(w, h); this.cam.aspect = w / h; const o = (this.pad.b - this.pad.t) / 2; if (o) this.cam.setViewOffset(w, h, 0, o, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); if (first || !this.set) { this.set = true; const p = this.homePose(); this.ctl.target.copy(p.t); this.cam.position.copy(p.p); this.ctl.update(); } }
  dispose() { this.renderer.setAnimationLoop(null); this.ro.disconnect(); for (const a of this.actors.values()) a.body.dispose(); this.ctl.dispose(); this.field.dispose(); this.scene.traverse((o) => { o.geometry?.dispose?.(); }); dropModels(new Set()); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
