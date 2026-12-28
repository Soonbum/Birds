import { Sculpt } from './sculpt.js';
import { lerp } from './util.js';

// 무리마다의 몸매. L 몸길이, R 몸통 굵기, tilt 몸을 세운 각도, lean 목의 기울기, hr 머리 크기
const S = {
  chicken: { L: 0.98, R: 0.285, tilt: 0.24, leg: 0.36, hr: 0.112, neck: 0.46, n0: 0.19, n1: 0.106, n2: 0.092, lean: [0.42, 0.08], tail: 1, bill: 1, wing: [0.2, 0.05, -0.44, -0.03, 0.17], base: 0.78, ref: 48 },
  duck: { L: 1.24, R: 0.262, tilt: 0.13, leg: 0.13, hr: 0.135, neck: 0.33, n0: 0.16, n1: 0.092, n2: 0.09, lean: [0.42, 0.02], tail: 1, bill: 1, wing: [0.22, 0.09, -0.66, 0.1, 0.16], base: 0.7, ref: 57 },
  goose: { L: 1.34, R: 0.29, tilt: 0.24, leg: 0.27, hr: 0.112, neck: 0.8, n0: 0.165, n1: 0.074, n2: 0.066, lean: [0.42, -0.06], tail: 1, bill: 1, wing: [0.24, 0.08, -0.7, 0.08, 0.17], base: 0.86, ref: 85 },
  penguin: { L: 1.16, R: 0.265, tilt: 1.36, leg: 0.05, hr: 0.128, neck: 0.2, n0: 0.2, n1: 0.145, n2: 0.13, lean: [0.12, 0], tail: 1, bill: 1, base: 0.92, ref: 72 },
  pigeon: { L: 0.95, R: 0.255, tilt: 0.42, leg: 0.16, hr: 0.105, neck: 0.27, n0: 0.19, n1: 0.115, n2: 0.095, lean: [0.3, 0.08], tail: 1, bill: 1, wing: [0.24, 0.05, -0.78, 0.02, 0.145], base: 0.62, ref: 33 },
  sparrow: { L: 0.86, R: 0.25, tilt: 0.42, leg: 0.17, hr: 0.142, neck: 0.15, n0: 0.18, n1: 0.145, n2: 0.13, lean: [0.42, 0.15], tail: 1, bill: 1, wing: [0.24, 0.05, -0.6, 0.0, 0.145], base: 0.46, ref: 14.5 },
  eagle: { L: 1.05, R: 0.24, tilt: 0.02, leg: 0.12, hr: 0.115, neck: 0.2, n0: 0.18, n1: 0.13, n2: 0.115, lean: [1.25, 1.15], tail: 1.6, bill: 1, base: 1.35, ref: 95 },
  gull: { L: 1.05, R: 0.22, tilt: 0.02, leg: 0.1, hr: 0.11, neck: 0.17, n0: 0.16, n1: 0.12, n2: 0.105, lean: [1.25, 1.15], tail: 1.1, bill: 1, base: 1.0, ref: 62 },
};
const CHICK = {
  chicken: { L: 0.6, R: 0.24, tilt: 0.34, leg: 0.2, hr: 0.165, neck: 0.12, n0: 0.18, n1: 0.15, n2: 0.14, lean: [0.35, 0.1] },
  duck: { L: 0.72, R: 0.225, tilt: 0.36, leg: 0.1, hr: 0.155, neck: 0.16, n0: 0.16, n1: 0.13, n2: 0.125, lean: [0.3, 0.05] },
  goose: { L: 0.72, R: 0.225, tilt: 0.42, leg: 0.17, hr: 0.14, neck: 0.27, n0: 0.16, n1: 0.11, n2: 0.105, lean: [0.3, 0] },
  penguin: { L: 0.74, R: 0.25, tilt: 1.36, leg: 0.04, hr: 0.155, neck: 0.12, n0: 0.2, n1: 0.17, n2: 0.15, lean: [0.1, 0] },
  pigeon: { L: 0.66, R: 0.21, tilt: 0.36, leg: 0.1, hr: 0.135, neck: 0.18, n0: 0.15, n1: 0.11, n2: 0.105, lean: [0.35, 0.1] },
  sparrow: { L: 0.62, R: 0.225, tilt: 0.42, leg: 0.12, hr: 0.16, neck: 0.1, n0: 0.17, n1: 0.15, n2: 0.14, lean: [0.35, 0.1] },
};

export function measure(look, stage) {
  const k = look.kind, a = { ...S[k] }, f = look.form ?? {};
  a.R *= f.fat ?? 1; a.L *= f.len ?? 1; a.leg *= f.leg ?? 1; a.neck *= f.neck ?? 1; a.hr *= f.head ?? 1; a.tail *= f.tail ?? 1; a.bill *= f.bill ?? 1; a.billW = f.billW ?? 1; a.breast = f.breast ?? 1;
  for (const n of ['n0', 'n1', 'n2']) a[n] *= f.neckR ?? 1;
  if (f.tilt) a.tilt = f.tilt; if (f.neckBack) a.lean = [-0.35, -0.1];
  a.scale = a.base * Math.pow(look.cm / a.ref, 0.62); a.size = 1;
  if (stage === 'adult') return a;
  const c = CHICK[k], t = stage === 'chick' ? 1 : 0.36, o = { ...a };
  for (const n of ['L', 'R', 'tilt', 'leg', 'hr', 'neck', 'n0', 'n1', 'n2']) o[n] = lerp(a[n], c[n], t);
  o.lean = a.lean.map((v, i) => lerp(v, c.lean[i], t)); o.breast = 1; o.tail = a.tail * (stage === 'chick' ? 0.2 : 0.5); o.bill = stage === 'chick' ? 0.62 : lerp(a.bill, 0.8, 0.5);
  o.size = stage === 'chick' ? 0.56 : 0.76; o.scale = Math.max(Math.min(stage === 'chick' ? 0.3 : 0.42, a.scale * (stage === 'chick' ? 0.66 : 0.85)), a.scale * o.size);
  return o;
}

export function shape(look, stage) {
  const m = measure(look, stage), { L, R, tilt, leg, hr } = m, k = look.kind, pen = k === 'penguin', fly = k === 'eagle' || k === 'gull';
  const st = Math.sin(tilt), ct = Math.cos(tilt);
  // 가장 낮은 곳이 다리 길이만큼 뜨도록 몸 높이를 잡는다
  const hy = leg + (pen ? 0.44 * L * st + R * 0.42 : R * (0.93 - 0.1 * st) + 0.3 * L * st * st);
  const P = (u, v, x = 0) => [x, hy + u * st + v * ct, u * ct - v * st], ax = [0, st, ct], up = [0, ct, -st];
  const B = new Sculpt(0.1), sx = pen ? 1.06 : 0.92;
  B.add('body', 'body', P(-0.32 * L, 0), P(0.17 * L, 0), R * (pen ? 0.86 : 0.74), R, { sx });
  B.add('breast', 'body', P(0.12 * L, -0.03), P(0.27 * L, -0.02), R * 0.7, R * (pen ? 0.88 : 0.86) * m.breast, { sx });
  if (look.crop && stage === 'adult') B.add('crop', 'body', P(0.34 * L, 0.06), P(0.44 * L, 0.05), R * 0.9, R * 0.98, { k: 0.06 });
  B.add('rump', 'tail', P(-0.6 * L, pen ? -0.04 : 0.05), P(-0.32 * L, 0.01), 0.05 + (stage === 'chick' ? 0.04 : 0), R * 0.62, { sx });
  const N0 = P(0.3 * L, pen ? 0 : 0.08), dir = (a) => [0, Math.cos(a), Math.sin(a)], at = (p, a, l) => p.map((v, i) => v + dir(a)[i] * l);
  const N1 = at(N0, m.lean[0], m.neck * 0.52), N2 = at(N1, m.lean[1], m.neck * 0.48), H = [0, N2[1] + hr * (fly ? 0.05 : 0.35), N2[2] + hr * (fly ? 0.7 : 0.22)];
  B.add('n1', 'n1', N0, N1, m.n0, m.n1, { k: 0.12 }); B.add('n2', 'n2', N1, N2, m.n1, m.n2, { k: 0.08 });
  const wide = k === 'duck' || k === 'goose';
  B.add('head', 'head', [0, H[1], H[2] - hr * 0.1], [0, H[1] - hr * 0.16, H[2] + hr * (wide ? 0.52 : 0.4)], hr, hr * (wide ? 0.62 : pen ? 0.72 : 0.68), { k: 0.05, sx: 0.94, flow: [0, -0.25, -1] });
  const tx = R * (pen ? 0.55 : 0.52), tz = P(-0.05 * L, 0)[2];
  const foot = pen ? P(-0.42 * L, 0)[2] + 0.05 : tz + (tilt > 0.6 ? -0.06 : 0.02), knee = leg + (k === 'chicken' ? 0.02 : 0);
  if (!pen && !fly) for (const s of [-1, 1]) B.add('thigh', s < 0 ? 'll' : 'lr', [s * tx, knee + 0.015, foot - 0.02], [s * tx, hy - R * 0.32, tz], leg > 0.25 ? 0.055 : 0.045, R * 0.44, { k: 0.06 });
  return { m, B, P, ax, up, hy, N0, N1, N2, H, hr, tx, foot, knee, L, R, k, stage, top: H[1] + hr };
}
