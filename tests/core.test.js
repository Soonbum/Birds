import assert from 'node:assert/strict';
import test from 'node:test';
import { BREEDS, BY_ID, KINDS, OF_KIND } from '../src/data/breeds.js';
import { MAX, NEED, call, hunter, make, remove, restore, save, tap } from '../src/sim/flock.js';
import { MAPS, POND, WATER, ground, pondAt, useMap } from '../src/three/field.js';
import { sculptBird } from '../src/three/bird.js';

const press = (list, id, n) => { let ev; for (let i = 0; i < n; i++) ({ list, ev } = tap(list, id)); return { list, ev }; };

test('여섯 무리마다 세부 종류가 있고 이름이 겹치지 않는다', () => {
  assert.equal(KINDS.length, 6); for (const [k] of KINDS) assert.ok(OF_KIND[k].length >= 10, k);
  assert.equal(new Set(BREEDS.map((b) => b.id)).size, BREEDS.length); assert.equal(new Set(BREEDS.map((b) => b.ko)).size, BREEDS.length);
  for (const b of BREEDS) for (const c of Object.values(b.c)) assert.match(c, /^#[0-9a-f]{6}$/, b.id);
});
test('성체를 열 번 누르면 알, 알에서 새끼, 중간 크기, 성체로 자란다', () => {
  const a = make('duck-mallard'); let r = press([a], a.id, 9); assert.equal(r.list.length, 1);
  r = press(r.list, a.id, 1); assert.equal(r.ev, 'lay'); assert.equal(r.list[0].n, 0); const egg = r.list[1]; assert.equal(egg.stage, 'egg'); assert.equal(egg.breed, a.breed);
  r = press(r.list, egg.id, NEED.egg); assert.equal(r.ev, 'hatch'); assert.equal(r.list[1].stage, 'chick');
  r = press(r.list, egg.id, 9); assert.equal(r.list[1].stage, 'chick'); r = press(r.list, egg.id, 1); assert.equal(r.list[1].stage, 'teen'); r = press(r.list, egg.id, 10); assert.equal(r.list[1].stage, 'adult');
});
test('스무 마리를 넘지 않고, 자리가 나면 다시 알을 낳는다', () => {
  let l = []; for (let i = 0; i < 25; i++) l = call(l, 'pigeon-rock').list; assert.equal(l.length, MAX);
  const id = l[0].id; let r = press(l, id, 30); assert.equal(r.ev, 'full'); assert.equal(r.list.length, MAX);
  r = tap(remove(r.list, l[5].id), id); assert.equal(r.ev, 'lay'); assert.equal(r.list.length, MAX);
});
test('섬에서는 몸집에 따라, 숲에서는 늘 독수리가 온다', () => { assert.equal(hunter(14.5, 'adult'), 'gull'); assert.equal(hunter(95, 'adult'), 'eagle'); assert.equal(hunter(95, 'chick'), 'gull'); assert.equal(hunter(14.5, 'egg', 'forest'), 'eagle'); });
test('두 맵 모두 새가 내려앉는 자리는 물 밖이고 연못은 물보다 깊다', () => { for (const [id, m] of Object.entries(MAPS)) { useMap(id); assert.ok(pondAt(m.spawn, 1.1) > 1.2, id); assert.ok(ground(POND.x, POND.z) < WATER - 0.4, id); assert.ok(ground(m.spawn, 1.1) > WATER, id); } useMap('island'); });
test('저장한 마당을 되살리고 잘못된 자료는 버린다', () => {
  const l = [{ ...make('goose-swan', 'chick'), n: 4 }, make('chicken-ogye')]; const back = restore(save(l), BY_ID); assert.deepEqual(back.map((b) => [b.breed, b.stage, b.n]), [['goose-swan', 'chick', 4], ['chicken-ogye', 'adult', 0]]);
  assert.equal(restore('깨진 값', BY_ID), null); assert.equal(restore('[["없는새","adult",0],["duck-call","이상",0]]', BY_ID).length, 0);
});
test('모든 종류가 세 단계 모두 3D 모델로 만들어진다', () => {
  for (const b of BREEDS) for (const st of ['adult', 'teen', 'chick']) { const m = sculptBird(b, st, 0.7); assert.ok(m.tris > 4000 && m.tris < 32000, `${b.id} ${st} ${m.tris}`); for (const g of Object.values(m.geos)) for (const k of ['position', 'normal', 'color', 'skinWeight']) assert.ok(g.attributes[k].array.every(Number.isFinite), `${b.id} ${st} ${k}`); }
});
