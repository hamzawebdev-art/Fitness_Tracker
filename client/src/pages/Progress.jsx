import Dropdown from '../components/Dropdown';
import { useUnits } from '../utils/units';
import { useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine } from 'recharts';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ProgressForm, { M_KEYS } from '../components/ProgressForm';
import { fmtDate } from '../utils/date';

const COLORS = ['#ff5b14', '#0ea5e9', '#16a34a', '#a855f7', '#eab308', '#ec4899'];
const tipStyle = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' };

export default function Progress() {
  const { user, setUser } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [series, setSeries] = useState([]);
  const [list, setList] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [page, setPage] = useState(1);
  const U = useUnits();
  const [tab, setTab] = useState('weight');
  const [metric, setMetric] = useState('');
  const [modal, setModal] = useState(null);
  const [err, setErr] = useState('');
  const [goals, setGoals] = useState({ dailyCalories: user.goals?.dailyCalories ?? 2200, targetWeight: U.fromKg(user.goals?.targetWeight ?? ''), weeklyWorkouts: user.goals?.weeklyWorkouts ?? 3 });
  const [gMsg, setGMsg] = useState({ type: '', text: '' });

  const load = useCallback(async () => {
    try {
      const [s, l] = await Promise.all([api.get('/progress/series'), api.get('/progress', { params: { page, limit: 8 } })]);
      setSeries(s.data); setList(l.data); setErr('');
    } catch (e) { setErr(errMsg(e)); }
  }, [page]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (sp.get('add')) { setModal('new'); setSp({}, { replace: true }); } }, []); // eslint-disable-line

  const weightData = useMemo(() => series.filter((x) => x.weight).map((x) => ({ date: fmtDate(x.date), weight: U.fromKg(x.weight) })), [series]);
  const measureData = useMemo(() => series.filter((x) => Object.keys(x.measurements || {}).length).map((x) => ({ date: fmtDate(x.date), ...Object.fromEntries(Object.entries(x.measurements).map(([k, v]) => [k, U.fromCm(v)])) })), [series]);
  const metrics = useMemo(() => [...new Set(series.flatMap((x) => (x.performance || []).map((p) => p.name)))], [series]);
  const activeMetric = metric || metrics[0] || '';
  const perfData = useMemo(() => series.map((x) => { const p = (x.performance || []).find((q) => q.name === activeMetric); return p ? { date: fmtDate(x.date), value: p.value, unit: p.unit } : null; }).filter(Boolean), [series, activeMetric]);
  const perfUnit = perfData[0]?.unit || '';

  const saveGoals = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/users/goals', { ...goals, targetWeight: U.toKg(goals.targetWeight) });
      setUser(data.user); setGMsg({ type: 'success', text: 'Goals saved' });
    } catch (e2) { setGMsg({ type: 'error', text: errMsg(e2) }); }
  };
  const remove = async (x) => {
    if (!window.confirm('Delete this entry?')) return;
    try { await api.delete(`/progress/${x._id}`); load(); } catch (e) { setErr(errMsg(e)); }
  };

  const latest = [...series].reverse().find((x) => x.weight);
  const first = series.find((x) => x.weight);
  const target = U.fromKg(user.goals?.targetWeight);
  const change = latest && first ? Math.round((U.fromKg(latest.weight) - U.fromKg(first.weight)) * 10) / 10 : null;

  const axis = { tick: { fontSize: 12 }, tickLine: false, axisLine: false };
  const empty = <div className="chart-empty">No data yet. Record your first entry to see the graph.</div>;

  return (
    <>
      <div className="page-head">
        <div><h1>Progress</h1><p className="muted">Weight, body measurements and performance over time</p></div>
        <button className="btn btn-primary" onClick={() => setModal('new')}>+ Record progress</button>
      </div>
      {err && <div className="alert alert-error">{err}</div>}

      <div className="stats4">
        <div className="card stat"><span>Current weight</span><strong>{latest ? `${U.fromKg(latest.weight)} ${U.w}` : '—'}</strong></div>
        <div className="card stat"><span>Change since start</span><strong>{change === null ? '—' : `${change > 0 ? '+' : ''}${change} ${U.w}`}</strong></div>
        <div className="card stat"><span>Target weight</span><strong>{target ? `${target} ${U.w}` : '—'}</strong></div>
        <div className="card stat"><span>To go</span><strong>{latest && target ? `${Math.abs(Math.round((U.fromKg(latest.weight) - target) * 10) / 10)} ${U.w}` : '—'}</strong></div>
      </div>

      <div className="card">
        <div className="chart-head">
          <h2>Graphs</h2>
          <div className="tabs small-tabs" role="tablist">
            {[['weight', 'Weight'], ['measure', 'Measurements'], ['perf', 'Performance']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
        </div>
        {tab === 'weight' && (weightData.length < 1 ? empty : (
          <div className="chart" role="img" aria-label="Weight over time"><ResponsiveContainer width="100%" height={280}>
            <LineChart data={weightData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" {...axis} /><YAxis domain={[(min) => Math.floor(Math.min(min, target ?? min) - 2), (max) => Math.ceil(max + 2)]} {...axis} unit={` ${U.w}`} />
              <Tooltip contentStyle={tipStyle} />
              {target && <ReferenceLine y={target} stroke="#16a34a" strokeDasharray="6 4" label={{ value: `Goal ${target} ${U.w}`, fill: '#16a34a', fontSize: 12, position: 'insideTopRight' }} />}
              <Line type="monotone" dataKey="weight" name={`Weight (${U.w})`} stroke="#ff5b14" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
            </LineChart></ResponsiveContainer></div>
        ))}
        {tab === 'measure' && (measureData.length < 1 ? empty : (
          <div className="chart" role="img" aria-label="Body measurements over time"><ResponsiveContainer width="100%" height={280}>
            <LineChart data={measureData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" {...axis} /><YAxis domain={['dataMin - 3', 'dataMax + 3']} {...axis} unit={` ${U.l}`} />
              <Tooltip contentStyle={tipStyle} /><Legend />
              {M_KEYS.map(([k, l], i) => <Line key={k} type="monotone" dataKey={k} name={l} stroke={COLORS[i]} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />)}
            </LineChart></ResponsiveContainer></div>
        ))}
        {tab === 'perf' && (metrics.length === 0 ? empty : (
          <>
            <div className="field metric-pick"><span>Metric</span>
              <Dropdown label="Metric" value={activeMetric} onChange={setMetric} options={metrics.map((m) => ({ value: m, label: m }))} />
            </div>
            <div className="chart" role="img" aria-label={`${activeMetric} over time`}><ResponsiveContainer width="100%" height={260}>
              <LineChart data={perfData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" {...axis} /><YAxis domain={['auto', 'auto']} {...axis} unit={perfUnit ? ` ${perfUnit}` : ''} />
                <Tooltip contentStyle={tipStyle} />
                <Line type="monotone" dataKey="value" name={activeMetric} stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4 }} />
              </LineChart></ResponsiveContainer></div>
          </>
        ))}
      </div>

      <form className="card" onSubmit={saveGoals}>
        <h2>My goals</h2>
        {gMsg.text && <div className={`alert alert-${gMsg.type}`}>{gMsg.text}</div>}
        <div className="grid-3">
          <label className="field">Daily calories (kcal)<input type="number" min="800" max="10000" value={goals.dailyCalories} onChange={(e) => setGoals({ ...goals, dailyCalories: e.target.value })} /></label>
          <label className="field">Target weight ({U.w})<input type="number" min={U.lim(20)} max={U.lim(500)} step="0.1" placeholder="Optional" value={goals.targetWeight} onChange={(e) => setGoals({ ...goals, targetWeight: e.target.value })} /></label>
          <label className="field">Workouts per week<input type="number" min="1" max="14" value={goals.weeklyWorkouts} onChange={(e) => setGoals({ ...goals, weeklyWorkouts: e.target.value })} /></label>
        </div>
        <button className="btn btn-primary">Save goals</button>
      </form>

      <div className="card">
        <h2>History</h2>
        {list.items.length === 0 ? <p className="muted">No entries yet.</p> : list.items.map((x) => (
          <div className="meal-line" key={x._id}>
            <div>
              <strong>{fmtDate(x.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</strong>
              <div className="muted small">
                {[x.weight && `${U.fromKg(x.weight)} ${U.w}`, x.bodyFat && `${x.bodyFat}% fat`,
                  ...M_KEYS.filter(([k]) => x.measurements?.[k]).map(([k, l]) => `${l} ${U.fromCm(x.measurements[k])} ${U.l}`),
                  ...(x.performance || []).map((p) => `${p.name}: ${p.value}${p.unit ? ` ${p.unit}` : ''}`)].filter(Boolean).join(' · ')}
              </div>
            </div>
            <span />
            <div className="row-actions">
              <button className="btn btn-ghost" onClick={() => setModal(x)}>Edit</button>
              <button className="btn btn-ghost danger" onClick={() => remove(x)}>Delete</button>
            </div>
          </div>
        ))}
        {list.pages > 1 && (
          <div className="pager">
            <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
            <span>Page {list.page} of {list.pages}</span>
            <button className="btn btn-ghost" disabled={page >= list.pages} onClick={() => setPage(page + 1)}>Next →</button>
          </div>
        )}
      </div>

      {modal && <ProgressForm entry={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />}
    </>
  );
}
