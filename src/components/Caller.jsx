import { useEffect, useRef, useState } from 'react';
import { BY_ID, KINDS, OF_KIND } from '../data/breeds.js';
import { MAX } from '../sim/flock.js';
import Thumb from './Thumb.jsx';

// 무리마다 한 줄: 부를 새, 세부 종류 고르기, 부르기
export default function Caller({ chosen, onChoose, onCall, count }) {
  const [tab, setTab] = useState('chicken'), [open, setOpen] = useState(null), box = useRef(null), full = count >= MAX;
  useEffect(() => { if (!open) return undefined; const k = (e) => e.key === 'Escape' && setOpen(null); addEventListener('keydown', k); box.current?.querySelector('.breeds [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); return () => removeEventListener('keydown', k); }, [open]);
  return (
    <aside className="caller" aria-label="새 부르기" ref={box}>
      <header><h2>새 부르기</h2><p className={full ? 'count full' : 'count'}><b>{count}</b> / {MAX}마리</p></header>
      <div className="tabs" role="group" aria-label="동물 종류">{KINDS.map(([k, n]) => <button key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setOpen((o) => (o ? k : null)); }}>{n}</button>)}</div>
      <div className="rows">
        {KINDS.map(([k, n]) => { const b = BY_ID[chosen[k]]; return (
          <section key={k} className={`row ${tab === k ? 'now' : ''}`} aria-label={n}>
            <Thumb breed={b} />
            <h3>{n}</h3>
            <button className="kind" aria-expanded={open === k} aria-label={`${n} 세부 종류 고르기, 지금 ${b.ko}`} onClick={() => setOpen(open === k ? null : k)}><span>{b.ko}</span><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.500 6 6.500 11 1.500" /></svg></button>
            <button className="call" onClick={() => { setOpen(null); onCall(k); }} disabled={full} aria-label={`${b.ko} 부르기`}>부르기</button>
            {open === k && <>
              <div className="scrim" onClick={() => setOpen(null)} />
              <div className="breeds" role="group" aria-label={`${n} 세부 종류`}>
                <div className="bhead"><b>{n} {OF_KIND[k].length}종</b><button onClick={() => setOpen(null)}>닫기</button></div>
                <ul>{OF_KIND[k].map((x) => <li key={x.id}><button aria-pressed={x.id === b.id} title={x.note} onClick={() => { onChoose(k, x.id); setOpen(null); }}><Thumb breed={x} /><span>{x.ko}</span></button></li>)}</ul>
              </div>
            </>}
          </section>); })}
      </div>
      {full && <p className="fullnote">마당이 가득 찼어요. 새를 고르고 낚아채기를 누르면 자리가 나요.</p>}
    </aside>
  );
}
