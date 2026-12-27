// 새 모델을 줄지어 그려 보는 점검용 화면. 썸네일도 여기서 뽑는다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BREEDS, PREDATORS } from '../src/data/breeds.js';
import { Bird } from '../src/three/bird.js';

const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); document.body.append(r.domElement); r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true;
const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.5;
s.add(new THREE.HemisphereLight('#f0f8ff', '#8a9a6a', 0.9)); const k = new THREE.DirectionalLight('#fff3df', 2.3); k.position.set(2.5, 5, 4); k.castShadow = true; k.shadow.camera.left = k.shadow.camera.bottom = -2; k.shadow.camera.right = k.shadow.camera.top = 2; k.shadow.mapSize.set(1024, 1024); k.shadow.normalBias = 0.02; s.add(k);
const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50), all = [...BREEDS, ...Object.values(PREDATORS)];
window.shot = (id, stage = 'adult', size = 256, { yaw = 0.75, head = false, thumb = false, pose, q = 1 } = {}) => {
  const t0 = performance.now(), b = new Bird(all.find((x) => x.id === id), stage, q), ms = performance.now() - t0; b.root.scale.setScalar(1); s.add(b.root); b.root.traverse((o) => { if (o.material) o.material.alphaToCoverage = false; }); b.s.next = 9; if (pose) for (let i = 0; i < 40; i++) b.update({ dt: 0.03, t: i * 0.03, ...pose }); else b.update({ dt: 0.001, t: 0 });
  const F = b.F, fly = F.k === 'eagle' || F.k === 'gull'; let c = new THREE.Vector3(0, F.top * 0.5, F.tz + (F.H[2] - F.L * 0.75) * 0.35), h = Math.max(F.top * 1.2, F.L * 1.42); if (fly) h = 2.4; if (thumb) { const bx = new THREE.Box3(), v = new THREE.Vector3(); for (const g of Object.values(b.M.geos)) { const a = g.attributes.position; for (let i = 0; i < a.count; i += 3) bx.expandByPoint(v.fromBufferAttribute(a, i)); } bx.min.z = Math.max(bx.min.z, -1.15); bx.getCenter(c); h = Math.max((bx.max.y - bx.min.y) * 1.1, ((bx.max.z - bx.min.z) * Math.sin(yaw) + (bx.max.x - bx.min.x) * Math.cos(yaw)) * 1.1); } if (head) { c = new THREE.Vector3(...F.H); h = 0.55; }
  r.setSize(size, size); const d = h / 2 / Math.tan(0.2094); cam.position.set(c.x + Math.sin(yaw) * d, c.y + d * 0.16, c.z + Math.cos(yaw) * d); cam.lookAt(c); r.render(s, cam); const u = r.domElement.toDataURL('image/png'); s.remove(b.root); return { u, ms: Math.round(ms), tris: b.M.tris };
};
window.ids = BREEDS.map((b) => b.id); window.ready = true;
