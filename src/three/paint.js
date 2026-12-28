import { clamp, dot, hash, mix, rgb, ss, vnoise } from './util.js';
import { PAT } from './feathers.js';

const memo = new Map(), C = (h) => { if (!memo.has(h)) memo.set(h, rgb(h)); return memo.get(h); };
const BLACK = '#17181c', WHITE = '#f6f4ee';

// 표면의 한 점이 어떤 색, 어떤 깃 무늬인지 정한다. 결과: { c, e: [r, g, b, 무늬], bare }
export function painter(look, F) {
  const { P, up, H, hr, N0, L, R, stage, k } = F, c = look.c, org = P(0, 0), chick = stage === 'chick', teen = stage === 'teen';
  const kid = look.chick ?? ['plain', '#d8c070'], kidA = C(kid[1]), kidB = C(kid[2] ?? kid[1]);
  const faceRed = !chick && look.kind === 'chicken' ? look.bare ?? look.combCol ?? '#a8231e' : null;

  const babies = (h, nv, u, W) => {
    const [hx, hy, hz] = h, ax = Math.abs(hx), hd = W.head ?? 0, neck = (W.n1 ?? 0) + (W.n2 ?? 0); let q = kidA;
    if (kid[0] === 'stripe') {
      const back = ss(0.1, 0.45, nv) * (1 - hd), cap = hd * ss(0.38, 0.55, hy), eye = hd * ss(0.17, 0.09, Math.abs(hy - 0.14)) * ss(0.45, 0.6, ax);
      const spot = look.kind === 'chicken' ? ss(0.22, 0.32, Math.abs(Math.sin(u * 0.01 + ax * 0) * 0 + F.px / R)) * ss(0.55, 0.42, Math.abs(F.px / R)) : (1 - neck) * ss(0.3, 0.45, Math.abs(F.px / R)) * (Math.abs(u / L + 0.22) < 0.07 || Math.abs(u / L - 0.08) < 0.06 ? 1 : 0);
      q = mix(kidA, kidB, Math.max(back * (1 - spot), cap, eye, neck * ss(0.0, -0.5, F.nz)) * 0.9);
    } else if (kid[0] === 'cap') q = mix(kidA, kidB, Math.max(hd * ss(0.45, 0.6, hy) * ss(0.7, 0.4, Math.abs(hz)), (1 - hd) * ss(-0.1, -0.6, nv)));
    else if (kid[0] === 'emperor') { q = mix(kidA, kidB, hd); q = mix(q, C('#f3f2ee'), hd * ss(0.86, 0.74, Math.hypot(hy + 0.12, hz - 0.35)) * ss(0.25, 0.4, ax + (hy < -0.4 ? 0.3 : 0))); }
    else if (kid[0] === 'fledge') { q = mix(kidA, kidB, Math.max(ss(0.1, 0.6, nv) * (1 - hd) * (vnoise(F.px * 30 + 40, u * 14 + 40) > 0.5 ? 1 : 0.45), hd * ss(0.35, 0.6, hy) * 0.7)); q = mix(q, [226, 214, 194], Math.max(ss(-0.1, -0.7, nv), hd * ss(0.1, -0.2, hy) * 0.6) * 0.7); }
    else { q = mix(kidA, [255, 250, 232], ss(-0.1, -0.7, nv) * 0.35); if (look.kind === 'penguin') q = mix(kidA, [205, 200, 194], ss(0.2, 0.8, F.nz) * 0.45); if (kid[2]) q = mix(q, kidB, ss(0.2, 0.7, nv) * 0.6); }
    return q;
  };

  const penguin = (p, n, h, W) => {
    const [hx, hy, hz] = h, ax = Math.abs(hx), T = look.type, hd = (W.head ?? 0) + (W.n2 ?? 0) * 0.6, y = p[1] / H[1], back = C(c.b), belly = C(c.be), hc = C(c.he ?? c.b);
    // 옆에서 보아 앞쪽이 배, 뒤쪽이 등
    const side = Math.atan2(Math.abs(n[0]), n[2]), edge = 1.32 + 0.12 * Math.sin(y * 5), f = ss(edge + 0.07, edge - 0.07, side) * ss(0.02, 0.1, y);
    let q = mix(back, belly, f); const throat = T === 'king' || T === 'emperor' ? 0.83 : 0.86, headM = ss(throat - 0.015, throat + 0.02, y + (n[2] < 0 ? -0.03 : 0));
    const line = (d, w) => ss(w, w * 0.55, Math.abs(d)), white = C(WHITE), black = C(BLACK);
    const over = (col, m) => { q = mix(q, col, clamp(m)); };
    if (T === 'emperor' || T === 'king') {
      over(hc, headM); const pc = C(c.patch);
      over(mix(pc, belly, ss(0.86, 0.7, y)), (T === 'king' ? 0.95 : 0.6) * ss(0.7, 0.8, y) * ss(throat + 0.01, throat - 0.02, y) * ss(0.9, 0.4, side));
      over(pc, ss(0.55, 0.42, Math.hypot((hy + (T === 'king' ? 0.45 : 0.55)) * 0.62, (hz + 0.3) * 1.15)) * ss(0.45, 0.6, ax));
      over(black, line(side - edge - 0.03, 0.09) * ss(0.3, 0.6, y) * ss(throat, throat - 0.05, y) * 0.9);
    } else if (T === 'little') { over(hc, headM); over(white, headM * ss(0.0, -0.2, hy) * ss(-0.35, 0.05, hz)); }
    else if (T === 'yelloweye') { over(hc, headM); const yb = C('#e8c94a'); over(yb, line(hy - 0.32 - hz * 0.05, 0.24) * ss(0.35, -0.1, hz) * hd); over(white, headM * ss(-0.35, -0.6, hy) * ss(0, 0.4, hz) * 0.5); over(C('#6f6a50'), hd * ss(0.6, 0.8, hy)); }
    else if (T === 'chinstrap') { over(back, headM); const face = ss(0.62, 0.5, hy + (hz < 0 ? 0.35 : 0) + (0.3 - Math.min(0.3, hz)) * 0.4) * ss(-0.55, -0.35, hz); over(white, Math.max(hd * face, ss(0.8, 0.84, y) * f)); over(black, line(hy + 0.42 + 0.5 * clamp(hz - 0.15, -1, 0.5), 0.17) * ss(-0.8, -0.65, hz) * ss(0.7, 0.8, y)); }
    else if (T === 'royal') { over(back, headM); over(white, hd * ss(0.42, 0.28, hy) * ss(-0.35, -0.1, hz)); over(white, ss(0.78, 0.82, y) * f); }
    else if (T === 'banded') {
      over(black, headM); const w = look.thin ? 0.14 : 0.26, d = Math.hypot((hy + 0.16) * 0.92, hz - 0.28) - 0.82; // 눈썹에서 뺨을 돌아 목으로 가는 흰 테
      over(white, line(d, w) * ss(0.75, 0.55, hz) * ss(0.12, 0.3, ax + (hy < -0.4 ? 0.3 : 0)) * Math.max(hd, headM));
      const band = (y0, wd) => over(black, ss(wd, wd * 0.6, Math.abs(y - y0 - 0.06 * ss(0.5, 1.2, side) * -1)) * ss(1.35, 1.2, side));
      if (look.bands === 2) { band(0.79, 0.03); band(0.68, 0.018); } else band(0.71, 0.02);
      over(black, line(side - 1.12, 0.09) * ss(0.12, 0.2, y) * ss(0.7, 0.66, y));
      if (hash(Math.floor(p[0] * 26), Math.floor(p[1] * 26)) > 0.955 && y < 0.62 && side < 0.8) q = [70, 68, 70];
    } else { over(hc === back ? back : hc, headM);
      if (T === 'gentoo') { over(white, hd * ss(0.34, 0.2, Math.hypot(hy - 0.5, (hz - 0.12) * 0.8)) * ss(0.2, 0.35, ax)); over(white, hd * ss(0.8, 0.9, hy) * ss(0.35, 0.2, Math.abs(hz + 0.1))); }
      if (look.cheeklines) for (const o of [-0.12, -0.3, -0.48]) over(white, line(hy - o, 0.085) * ss(0.0, 0.15, hz) * ss(0.62, 0.45, hz) * ss(0.4, 0.55, ax) * hd);
    }
    let bare = 0; if (look.skin) bare = look.wideSkin ? ss(0.52, 0.42, Math.hypot(hy - 0.02, hz - 0.78)) : ss(0.34, 0.24, Math.hypot(hy - 0.3, (hz - 0.52) * 0.8));
    if (look.gape) bare = ss(0.42, 0.32, Math.hypot(hy + 0.22, hz - 0.85));
    return { c: q, e: [...mix(q, lum3(q) < 90 ? [150, 170, 190] : [190, 190, 186], 0.35), 0.3], bare: bare * hd, bc: C(look.skin ?? look.gape ?? '#e0a0a0') };
  };
  const lum3 = (q) => q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11;

  return (p, n, { W }, jitter = 0) => {
    const j = jitter * 0.05, d = [p[0], p[1] - org[1], p[2] - org[2]], ny = n[0] * up[0] + n[1] * up[1] + n[2] * up[2], ax3 = [0, up[2] * -1, up[1]];
    const u = (d[1] * ax3[1] + d[2] * ax3[2]) + j, nv = ny + j * 2, h = [p[0] / hr, (p[1] - H[1]) / hr + j, (p[2] - H[2]) / hr + j], [hx, hy, hz] = h, ax = Math.abs(hx);
    F.px = p[0]; F.nz = n[2];
    const hd = W.head ?? 0, nk = (W.n1 ?? 0) + (W.n2 ?? 0), bd = 1 - hd - nk, U = u / L;
    if (chick) { const q = babies(h, nv, u, W); return { c: q, e: [0, 0, 0, 0], bare: 0 }; }
    if (k === 'penguin') { const o = penguin(p, n, h, W); if (teen) { const q = mix(o.c, hd > 0.5 ? C('#5d646c') : o.c, 0.45); const t = vnoise(p[0] * 9 + 40, p[1] * 7) > 0.68 && p[1] < H[1] * 0.75; return { ...o, c: t ? kidA : q, tuft: t }; } return o; }
    let q = C(c.b), zone = 'b';
    const put = (key, m) => { if (!c[key] || m <= 0) return; q = mix(q, C(c[key]), clamp(m)); if (m > 0.5) zone = key; };
    put('back', bd * ss(0.2, 0.5, nv)); put('br', bd * ss(0.13, 0.22, U) * ss(0.65, 0.4, nv) + (W.breast ?? 0) * 0.0); put('be', bd * ss(-0.35, -0.7, nv) * ss(0.24, 0.12, U)); put('fl', bd * ss(0.45, 0.25, nv) * ss(-0.85, -0.6, nv) * ss(0.18, 0.1, U) * ss(-0.5, -0.4, U) * (k === 'sparrow' ? 1 - (W.thigh ?? 0) : 1));
    put('ru', bd * ss(-0.32, -0.42, U) * ss(-0.1, 0.2, nv)); put('ve', bd * ss(-0.24, -0.36, U) * ss(0.1, -0.15, nv));
    const nt = clamp((p[1] - N0[1]) / Math.max(0.05, H[1] - N0[1])), nm = Math.max(nk, hd) * ss(0.02, 0.2, nt + (k === 'chicken' ? 0.12 : 0) + n[2] * -0.05);
    put('ne', nm); put('hi', nm * ss(0.1, -0.35, n[2])); put('fore', nm * ss(0.0, 0.45, n[2]));
    if (c.ri) put('ri', nk * ss(0.13, 0.08, Math.abs(nt - (look.sub === 'redbreast' ? 0 : 0.42))));
    if (look.band) q = mix(q, C(c.br), bd * ss(0.04, 0.1, U) * ss(0.36, 0.3, U));
    const H1 = k === 'sparrow' ? ss(1.5, 1.28, Math.hypot(hx, hy, hz)) * ss(-1.05, -0.85, hy) : Math.max(hd, nk * ss(0.62, 0.8, nt)); put('he', H1);
    if (H1 > 0.05) {
      put('na', H1 * ss(-0.3, -0.5, hz)); put('cap', H1 * ss(0.42, 0.58, hy + (hz < 0 ? 0.12 : 0))); put('th', H1 * ss(-0.42, -0.62, hy) * ss(-0.35, 0, hz));
      put('ch', H1 * ss(0.62, 0.48, Math.hypot((hy + 0.28) * 1.1, (hz + 0.08) * 0.9)) * ss(0.42, 0.58, ax)); put('fa', H1 * ss(0.5, 0.66, hz));
      put('es', H1 * ss(0.24, 0.15, Math.abs(hy - 0.12 + hz * 0.1)) * ss(0.4, 0.55, ax) * (look.sub === 'teal' ? ss(0.35, 0.2, hz) : 1)); put('bw', H1 * ss(0.13, 0.08, Math.abs(hy - 0.42)) * ss(0.3, 0.45, ax));
      if (look.sub === 'mandarin') q = mix(q, C('#f6f1e6'), H1 * ss(0.2, 0.12, Math.abs(hy - 0.3)) * ss(0.35, 0.5, ax));
      if (look.sub === 'baikal') q = mix(q, C('#f3efe2'), H1 * ss(0.09, 0.05, Math.abs(Math.hypot(hy + 0.2, hz + 0.25) - 0.62)) * ss(0.4, 0.5, ax) * ss(0.2, 0, hz));
      if (look.sub === 'wood') q = mix(q, C('#f4f1ea'), H1 * ss(0.1, 0.06, Math.abs(hz + 0.15 - hy * 0.2)) * ss(-0.05, -0.2, hy) * ss(0.4, 0.5, ax));
      if (look.headbars) for (const [a, b] of [[-0.35, 0.5], [-0.8, 0.15]]) q = mix(q, C('#1c1c1f'), H1 * ss(0.16, 0.1, Math.abs(hz - a)) * ss(b - 0.55, b - 0.35, hy) * ss(1, 0.85, ax));
      if (look.facespot) q = mix(q, C(look.facespot), H1 * ss(0.27, 0.2, Math.hypot(hy + 0.1, hz - 0.62)) * ss(0.3, 0.42, ax));
      if (look.eyepatch) q = mix(q, C(look.eyepatch), H1 * ss(0.42, 0.33, Math.hypot(hy - 0.16, hz - 0.28)) * ss(0.4, 0.5, ax));
    }
    if (look.bib) q = mix(q, C(look.bib), ss(0.44, 0.34, ax * (look.bigbib ? 0.6 : 1) + ss(-0.9, -0.4, hy) * 0.08) * ss(look.bigbib ? -2.5 : -1.35, look.bigbib ? -2.2 : -1.15, hy) * ss(-0.12, -0.28, hy) * ss(0.0, 0.3, n[2]));
    if (look.ear) q = mix(q, C(look.ear), H1 * ss(0.3, 0.22, Math.hypot(hy + 0.4, hz + 0.02)) * ss(0.45, 0.6, ax));
    if (look.crownlines) { const l = C(look.crownlines); q = mix(q, l, H1 * Math.max(ss(0.17, 0.1, Math.abs(ax - 0.42)) * ss(0.5, 0.65, hy), ss(0.1, 0.06, Math.abs(hy - 0.1)) * ss(0.2, 0.05, hz) * ss(0.5, 0.6, ax))); }
    if (look.lore) q = mix(q, C(look.lore), H1 * ss(0.24, 0.15, Math.hypot(hy - 0.32, hz - 0.68)) * ss(0.2, 0.32, ax));
    if (look.sidestripe) q = mix(q, C('#f3f1ea'), nk * ss(0.25, 0.12, Math.abs(n[2])) * ss(0.1, 0.3, nt));
    if (look.whiteline) { const w = C('#f3f1ea'); q = mix(q, w, Math.max(nk * ss(0.13, 0.07, Math.abs(n[2] - 0.05)), H1 * ss(0.12, 0.07, Math.abs(Math.hypot((hy + 0.28) * 1.1, (hz + 0.08) * 0.9) - 0.62)) * ss(0.4, 0.5, ax), bd * ss(0.035, 0.02, Math.abs(U - 0.14)))); }
    if (look.bellybars) q = mix(q, C('#2b2724'), bd * ss(-0.35, -0.6, nv) * (vnoise(U * 24 + 40, p[0] * 6 + 20) > 0.6 ? 0.9 : 0));
    if (look.collar) q = mix(q, C(look.collar), nk * ss(0.1, 0.06, Math.abs(nt - 0.55)) * ss(0.35, 0.1, n[2]));
    if (look.neckbars) q = mix(q, C(look.neckbars[Math.floor(nt * 16) % 2]), nk * ss(0.13, 0.1, Math.abs(nt - 0.5)) * ss(0.6, 0.75, Math.abs(n[0])));
    let bare = 0, bc = null;
    if (faceRed) { bc = C(faceRed); bare = ss(0.72, 0.6, Math.hypot((hy - 0.02) * 1.05, hz - 0.5)) * ss(0.12, 0.2, ax + (hy < 0.2 ? 0.3 : 0)); }
    if (look.face) { bc = C(look.face); bare = ss(0.78, 0.66, Math.hypot(hy, hz - 0.55)); }
    // 무늬
    const pt = look.pat ?? {}, use = zone in pt ? pt[zone] : pt.all; let e;
    if (use) e = [...C(use[1]), PAT[use[0]]]; else { const g = lum3(q); e = [...mix(q, g < 70 ? [150, 158, 160] : g > 190 ? [176, 170, 160] : [30, 28, 26], 0.4), 0.38]; }
    if (teen) { const g = mix(q, C(look.kind === 'chicken' ? '#a58a68' : look.kind === 'pigeon' ? '#8f8a84' : '#a3937c'), lum3(q) > 200 ? 0.22 : 0.42); q = g; if (hd < 0.6 && vnoise(p[0] * 10 + 40, (p[1] + p[2]) * 8 + 30) > 0.7) return { c: kidA, e: [0, 0, 0, 0], bare: 0, tuft: true }; }
    if (bc && bare > 0) { const v = 0.86 + 0.24 * vnoise(p[0] * 90 + 50, p[1] * 90 + p[2] * 70); bc = bc.map((x) => x * v); }
    return { c: q, e, bare, bc };
  };
}
