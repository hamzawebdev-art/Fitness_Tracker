import { useEffect, useId, useRef, useState } from 'react';
import api, { errMsg } from '../api/client';
import Icon from './Icon';
import { todayStr } from '../utils/date';
import { playWater, playGoal } from '../utils/sound';

const BODY = 'M36 38 Q50 33 64 38 Q78 40 80 54 L84 94 Q85 100 80 100 Q76 100 75 94 L72 66 L72 104 L72 152 L72 190 Q72 196 66 196 L58 196 Q54 196 54 190 L52 132 L48 132 L46 190 Q46 196 42 196 L34 196 Q28 196 28 190 L28 152 L28 104 L28 66 L25 94 Q24 100 20 100 Q15 100 16 94 L20 54 Q22 40 36 38Z';

// Daily water tracker: a body that fills up as you drink. The goal comes from the user's Smart Plan (litres -> glasses of 250 ml).
export default function WaterCard() {
  const uid = useId().replace(/:/g, '');
  const [w, setW] = useState(null);
  const [err, setErr] = useState('');
  const date = useRef(todayStr()).current;

  const load = () => { setErr(''); api.get('/water', { params: { date } }).then((r) => setW(r.data)).catch((e) => setErr(errMsg(e))); };
  useEffect(load, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = async (delta) => {
    if (!w || (delta < 0 && w.glasses === 0)) return;
    const prev = w;
    const target = Math.max(0, w.glasses + delta);
    setW({ ...w, glasses: target, drunkLitres: Math.round(target * w.glassMl) / 1000 }); // instant feedback
    if (delta > 0) { if (target === w.goalGlasses) playGoal(); playWater(); }
    try { const r = await api.put('/water', { date, delta }); setW(r.data); }
    catch (e) { setW(prev); setErr(errMsg(e)); }
  };

  if (err && !w) return (
    <section className="card water-card" aria-label="Water tracker">
      <div className="wt-info"><b>Water tracker</b><span className="muted small">Could not load ({err}). Make sure the backend is updated and restarted.</span><button type="button" className="btn btn-ghost" style={{ justifySelf: 'start', marginTop: '.5rem' }} onClick={load}>Try again</button></div>
    </section>
  );
  if (!w) return <div className="card water-card"><div className="sk" style={{ height: 130 }} /></div>;

  const { glasses, goalGlasses } = w;
  const pct = Math.min(100, (glasses / goalGlasses) * 100);
  const done = glasses >= goalGlasses;
  const bodyY = 198 - pct * 1.98;
  const glassY = 58 - pct * 0.5;
  const left = goalGlasses - glasses;

  return (
    <section className={`card water-card ${done ? 'done' : ''}`} aria-label="Water tracker">
      <div className="wt-human" aria-hidden="true">
        <svg viewBox="0 0 100 205">
          <defs>
            <clipPath id={`${uid}b`}><circle cx="50" cy="19" r="13.5" /><path d={BODY} /></clipPath>
            <linearGradient id={`${uid}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7dd3fa" /><stop offset="1" stopColor="var(--wt)" /></linearGradient>
          </defs>
          <g className="wt-base"><circle cx="50" cy="19" r="13.5" /><path d={BODY} /></g>
          <g clipPath={`url(#${uid}b)`}>
            <g style={{ transform: `translateY(${bodyY}px)` }} className="wt-level">
              <path className="wt-wave" d="M-30 0 q15 -7 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V220 H-30Z" fill={`url(#${uid}g)`} />
              <path className="wt-wave2" d="M-30 3 q15 -5 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V220 H-30Z" fill="var(--wt)" opacity=".4" />
            </g>
          </g>
        </svg>
      </div>

      <div className="wt-info">
        <span className="muted small wt-title">Water today</span>
        <div className="wt-big"><CountNum n={glasses} /><small> / {goalGlasses}</small></div>
        <div className="muted small">{w.drunkLitres} of {w.goalLitres} L</div>
        <div className="wt-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goalGlasses} aria-valuenow={glasses} aria-label="Water goal progress"><u style={{ width: `${pct}%` }} /></div>
        <div className="wt-msg">{done ? 'Goal reached' : `${left} glass${left === 1 ? '' : 'es'} to go`}</div>
      </div>

      <div className="wt-side">
        <svg className="wt-glass" viewBox="0 0 50 64" aria-hidden="true">
          <defs><clipPath id={`${uid}c`}><path d="M7 6 H43 L39 58 Q38.5 60 36 60 H14 Q11.5 60 11 58Z" /></clipPath></defs>
          <path d="M7 6 H43 L39 58 Q38.5 60 36 60 H14 Q11.5 60 11 58Z" className="wt-glass-bg" />
          <g clipPath={`url(#${uid}c)`}><rect className="wt-glass-fill" x="0" y={glassY} width="50" height="70" /><rect x="0" y={glassY} width="50" height="3" fill="#8fd6f7" className="wt-glass-fill" /></g>
        </svg>
        <button type="button" className="wt-plus" onClick={() => change(1)} aria-label="Add a glass of water (250 ml)"><Icon name="plus" size={19} stroke={2.6} /></button>
        <button type="button" className="wt-minus" onClick={() => change(-1)} disabled={glasses === 0} aria-label="Remove a glass">Undo</button>
      </div>
    </section>
  );
}

function CountNum({ n }) { return <b key={n} className="wt-num">{n}</b>; }
