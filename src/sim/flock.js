// 클릭 규칙: 성체 → 알 → 새끼 → 중간 크기 → 성체
export const MAX = 20;
export const NEED = { adult: 10, egg: 5, chick: 10, teen: 10 };
export const NEXT = { egg: 'chick', chick: 'teen', teen: 'adult' };
export const STAGE_KO = { adult: '성체', egg: '알', chick: '새끼', teen: '중간 크기' };

let uid = 1;
export const make = (breed, stage = 'adult', extra) => ({ id: `b${uid++}`, breed, stage, n: 0, ...extra });
export const room = (list) => Math.max(0, MAX - list.length);
export const call = (list, breed) => (room(list) ? { list: [...list, make(breed)], ok: true } : { list, ok: false });

// 한 번 누른 결과. ev: tap | lay | full | hatch | grow
export function tap(list, id) {
  const b = list.find((x) => x.id === id); if (!b) return { list, ev: null };
  const n = b.n + 1, put = (o) => list.map((x) => (x.id === id ? { ...x, ...o } : x));
  if (n < NEED[b.stage]) return { list: put({ n }), ev: 'tap' };
  if (b.stage === 'adult') {
    // 마당이 가득 차면 다 채운 채로 기다린다. 자리가 나면 다음 클릭에 낳는다
    if (!room(list)) return { list: put({ n: NEED.adult - 1 }), ev: 'full' };
    const egg = make(b.breed, 'egg', { from: id }); return { list: [...put({ n: 0 }), egg], ev: 'lay', egg: egg.id };
  }
  return { list: put({ stage: NEXT[b.stage], n: 0 }), ev: b.stage === 'egg' ? 'hatch' : 'grow' };
}
export const remove = (list, id) => list.filter((b) => b.id !== id);

export const save = (list) => JSON.stringify(list.map((b) => [b.breed, b.stage, b.n]));
export function restore(text, known) {
  try { const a = JSON.parse(text); if (!Array.isArray(a)) return null; return a.filter((r) => Array.isArray(r) && known[r[0]] && NEED[r[1]]).slice(0, MAX).map(([k, s, n]) => make(k, s, { n: Number.isInteger(n) ? Math.min(Math.max(0, n), NEED[s] - 1) : 0 })); } catch { return null; }
}
// 섬에서는 몸집이 크면 독수리, 작으면 갈매기가, 숲에서는 늘 독수리가 데려간다
export const hunter = (cm, stage, map = 'island') => (map === 'forest' || (stage === 'adult' && cm >= 44) ? 'eagle' : stage === 'teen' && cm >= 75 ? 'eagle' : 'gull');
