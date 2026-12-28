import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BY_ID, KINDS, KIND_KO, OF_KIND } from './data/breeds.js';
import { MAX, NEED, STAGE_KO, call, make, remove, restore, save, tap } from './sim/flock.js';
import { Stage } from './three/stage.js';
import { MAPS } from './three/field.js';
import { Sound } from './audio.js';
import Caller from './components/Caller.jsx';

const KEY = 'birds-yard', PICK = 'birds-pick', MAP = 'birds-map';
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장할 수 없는 환경 */ } };
const START = ['chicken-native', 'duck-mallard', 'goose-embden', 'penguin-king', 'pigeon-rock', 'sparrow-tree'];
const first = () => restore(get(KEY), BY_ID) ?? START.map((b) => make(b));
const picks = () => { let o = {}; try { o = JSON.parse(get(PICK)) ?? {}; } catch { /* 처음 */ } return Object.fromEntries(KINDS.map(([k]) => [k, BY_ID[o[k]]?.kind === k ? o[k] : OF_KIND[k][0].id])); };
const GOAL = { adult: '알을 낳아요', egg: '새끼가 태어나요', chick: '중간 크기로 자라요', teen: '성체가 돼요' };
const jong = (w) => (w.charCodeAt(w.length - 1) - 0xac00) % 28 > 0, ga = (w) => w + (jong(w) ? '이' : '가'), rul = (w) => w + (jong(w) ? '을' : '를');

export default function App() {
  const host = useRef(null), stage = useRef(null), card = useRef(null), dock = useRef(null), [sound] = useState(() => new Sound());
  const [list, setList] = useState(first), [sel, setSel] = useState(null), [chosen, setChosen] = useState(picks), [msg, setMsg] = useState(''), [near, setNear] = useState(false), [taken, setTaken] = useState(() => new Set()), [mute, setMute] = useState(false), [bad, setBad] = useState(false), [map, setMap] = useState(() => (MAPS[get(MAP)] ? get(MAP) : 'island')), map0 = useRef(map);
  const last = useRef(''), live = useRef(list), busy = useRef(taken);
  const commit = useCallback((next) => { live.current = next; setList(next); stage.current?.sync(next); put(KEY, save(next)); }, []);

  const press = useCallback((id) => {
    if (!id) { setSel(null); setNear(false); stage.current?.select(null); return; }
    if (busy.current.has(id)) return;
    const b = live.current.find((x) => x.id === id); if (!b) return; const k = BY_ID[b.breed], r = tap(live.current, id), now = r.list.find((x) => x.id === id);
    commit(r.list); setSel(id); stage.current?.select(id, now.n / NEED[now.stage]); stage.current?.react(id);
    if (r.ev === 'hatch') sound.play('chicken', 'chick'); else if (b.stage === 'egg') sound.play('crack'); else sound.play(k.kind, now.stage, k.cm / 50); if (r.ev === 'lay') sound.play('lay');
    const m = { lay: `${ga(k.ko)} 알을 낳았어요. 알을 여러 번 눌러 보세요.`, hatch: `${k.ko} 새끼가 태어났어요.`, grow: now.stage === 'adult' ? `${ga(k.ko)} 다 자랐어요.` : `${k.ko} 새끼가 중간 크기로 자랐어요.`, full: `마당에는 ${MAX}마리까지 살 수 있어요. 자리가 나면 알을 낳을게요.` }[r.ev]; setMsg(m ?? '');
  }, [commit, sound]);

  useEffect(() => {
    let st; try { st = new Stage(host.current, { map: map0.current, onPick: (id) => press(id), sound: (n, s) => sound.play(n, s), onGone: (id) => { const n = new Set(busy.current); n.delete(id); busy.current = n; setTaken(n); commit(remove(live.current, id)); } }); } catch (e) { console.error(e); setBad(true); return undefined; }
    stage.current = st; st.sync(live.current); if (import.meta.env.DEV || location.hash === '#debug') window.__stage = st; return () => { st.dispose(); stage.current = null; };
  }, [press, commit, sound]);
  useEffect(() => { if (!msg) return undefined; const t = setTimeout(() => setMsg(''), 5000); return () => clearTimeout(t); }, [msg]);
  useEffect(() => { map0.current = map; put(MAP, map); setNear(false); stage.current?.setMap(map); }, [map]);
  useEffect(() => { sound.on = !mute; }, [sound, mute]);
  if (msg) last.current = msg;
  const cur = list.find((b) => b.id === sel);
  // 화면 위아래를 덮는 창만큼 가운데를 옮긴다
  useLayoutEffect(() => { const fit = () => { const m = matchMedia('(max-width: 860px)').matches; stage.current?.setPad(m ? dock.current?.firstElementChild.offsetHeight ?? 0 : 0, m && card.current ? card.current.offsetHeight + 50 : 0); }; fit(); addEventListener('resize', fit); return () => removeEventListener('resize', fit); }, [!!cur]);

  const summon = (k) => { const b = BY_ID[chosen[k]], r = call(live.current, b.id); if (!r.ok) { setMsg(`마당에는 ${MAX}마리까지 살 수 있어요.`); return; } setNear(false); stage.current?.back(); commit(r.list); sound.play(k, 'adult', b.cm / 50); setMsg(`${ga(b.ko)} 왔어요.`); };
  const choose = (k, id) => { const n = { ...chosen, [k]: id }; setChosen(n); put(PICK, JSON.stringify(n)); };
  const snatch = () => { if (!cur) return; const h = stage.current?.snatch(cur.id); if (!h) return; const n = new Set(busy.current).add(cur.id); busy.current = n; setTaken(n); const k = BY_ID[cur.breed], who = h === 'eagle' ? '독수리' : '갈매기', what = `${k.ko}${cur.stage === 'egg' ? ' 알' : cur.stage === 'chick' ? ' 새끼' : ''}`; setMsg(`${ga(who)} ${rul(what)} 데려가요.`); setSel(null); setNear(false); stage.current?.select(null); };
  const zoom = () => { const n = !near; setNear(n); if (n) stage.current?.lookAt(cur.id); else stage.current?.reset(); };

  const k = cur && BY_ID[cur.breed], need = cur && NEED[cur.stage], left = cur && need - cur.n;
  return (
    <div className={`app on-${map}`}>
      <main>
        <div className="canvas" ref={host} role="img" aria-label={`${MAPS[map].ko} 마당에 있는 새 ${list.length}마리`} />
        {bad && <p className="glerr">3D 화면을 열 수 없어요. 브라우저 설정에서 하드웨어 가속을 켜거나 다른 브라우저에서 열어 주세요.</p>}
        <h1>새 마당</h1>
        <div className="maps" role="group" aria-label="맵 고르기">{Object.entries(MAPS).map(([id, m]) => <button key={id} aria-pressed={map === id} onClick={() => setMap(id)}>{m.ko}</button>)}</div>
        <button className="mute" onClick={() => setMute(!mute)} aria-pressed={mute} aria-label={mute ? '소리 켜기' : '소리 끄기'}><svg viewBox="0 0 24 24" aria-hidden="true"><path className="f" d="M4 9.500h4l5-4.500v14l-5-4.500H4z" />{mute ? <path d="m16.500 9.500 5 5m0-5-5 5" /> : <path d="M16.500 9a4.200 4.200 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11" />}</svg></button>
        <ul className="keys" aria-label="마당의 새 고르기">{list.filter((b) => !taken.has(b.id)).map((b) => <li key={b.id}><button onClick={() => press(b.id)}>{BY_ID[b.breed].ko} {STAGE_KO[b.stage]}</button></li>)}</ul>
        {cur ? (
          <section className="card" ref={card} aria-label="고른 새">
            <h2>{k.ko}<small>{KIND_KO[k.kind] === k.ko ? '' : KIND_KO[k.kind]} {STAGE_KO[cur.stage]}</small></h2>
            <p className="note">{k.note}</p>
            <div className="meter" role="img" aria-label={`${need}번 가운데 ${cur.n}번`}>{Array.from({ length: need }, (_, i) => <i key={i} className={i < cur.n ? 'on' : ''} />)}</div>
            <p className="goal"><b>{left}번</b> 더 누르면 {GOAL[cur.stage]}</p>
            <div className="acts"><button onClick={() => press(cur.id)}>톡톡 누르기</button><button onClick={zoom} aria-pressed={near}>{near ? '멀리 보기' : '가까이 보기'}</button><button className="snatch" onClick={snatch}>낚아채기</button></div>
          </section>
        ) : <p className="hint">새나 알을 눌러 고르세요. 화면을 끌면 둘러볼 수 있어요.</p>}
        <p className={`toast ${msg ? 'show' : ''}`} role="status">{msg || last.current}</p>
      </main>
      <div className="dock" ref={dock}><Caller chosen={chosen} onChoose={choose} onCall={summon} count={list.length} /></div>
    </div>
  );
}
