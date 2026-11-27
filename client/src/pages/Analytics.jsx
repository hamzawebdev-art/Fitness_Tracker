import Dropdown from '../components/Dropdown';
import { useEffect, useState, useCallback } from 'react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import api, { errMsg } from '../api/client';
import { downloadFile } from '../utils/download';
import { useUnits } from '../utils/units';
import { todayStr, fmtDate } from '../utils/date';

const tipStyle = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' };
const RANGES = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All time']];
const tz = () => new Date().getTimezoneOffset();

// small card with an optional change vs the previous period
function Stat({ label, value, unit = '', prev, invert, note }) {
  let delta = null;
  if (prev && typeof value === 'number') {  // no comparison when the previous period had no data
    const d = Math.round((value - prev) * 10) / 10;
    if (d !== 0) delta = { d, good: invert === 'neutral' ? null : d > 0 };
  }
  return (
    <div className="card stat">
      <small>{label}</small>
      <strong>{value === null || value === undefined ? '—' : `${value}${unit}`}</strong>
      {delta ? <em className={delta.good === null ? '' : delta.good ? 'up' : 'down'}>{delta.d > 0 ? '▲' : '▼'} {Math.abs(delta.d)}{unit} vs previous</em> : <em>{note || 'no change vs previous'}</em>}
    </div>
  );
}

const monthShift = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };


// Lifting progress: pick an exercise and see the heaviest weight lifted per workout over time
function LiftingProgress() {
  const U = useUnits();
  const [list, setList] = useState(null);
  const [name, setName] = useState('');
  const [d, setD] = useState(null);
  useEffect(() => {
    api.get('/analytics/exercises', { params: { tz: tz() } })
      .then((r) => { setList(r.data.exercises); if (r.data.exercises[0]) setName(r.data.exercises[0].name); })
      .catch(() => setList([]));
  }, []);
  useEffect(() => {
    if (!name) return;
    api.get('/analytics/exercises', { params: { name, tz: tz() } }).then((r) => setD(r.data)).catch(() => setD(null));
  }, [name]);
  const sm = d?.summary;
  const chg = sm ? U.fromKg(sm.change) : 0;
  return (
    <div className="card" id="lifting">
      <div className="chart-head"><h2>Lifting progress</h2>
        {list?.length > 0 && (
          <div className="lift-pick">
            <Dropdown label="Exercise" value={name} onChange={setName} options={list.map((x) => ({ value: x.name, label: `${x.name} (${x.sessions})` }))} />
          </div>
        )}
      </div>
      {list === null ? <div className="chart-empty">Loading…</div>
        : list.length === 0 ? <div className="chart-empty">Complete a workout with exercises to see your lifting history here.</div>
        : !d ? <div className="chart-empty">Loading…</div>
        : (<>
          <div className="lift-stats">
            <div><small>Best</small><strong>{U.fromKg(sm.best)} {U.w}</strong></div>
            <div><small>Latest</small><strong>{U.fromKg(sm.last)} {U.w}</strong></div>
            <div><small>Change</small><strong className={chg > 0 ? 'up' : chg < 0 ? 'down' : ''}>{chg > 0 ? '+' : ''}{chg} {U.w}</strong></div>
            <div><small>Sessions</small><strong>{sm.sessions}</strong></div>
          </div>
          {d.series.length >= 2 ? (
            <div className="chart" style={{ height: 240 }}>
              <ResponsiveContainer>
                <LineChart data={d.series.map((x, i) => ({ ...x, n: i, weight: U.fromKg(x.weight), volume: U.fromKg(x.volume) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="n" tickFormatter={(i) => (d.series[i] ? fmtDate(d.series[i].date) : '')} stroke="var(--muted)" fontSize={12} minTickGap={24} />
                  <YAxis domain={['dataMin - 2', 'dataMax + 2']} stroke="var(--muted)" fontSize={12} width={44} />
                  <Tooltip contentStyle={tipStyle} labelFormatter={(i) => (d.series[i] ? fmtDate(d.series[i].date) : '')} />
                  <Line type="monotone" dataKey="weight" name={`Top weight (${U.w})`} stroke="#ff5b14" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="chart-empty">Do this exercise in at least 2 completed workouts to see a chart.</div>}
        </>)}
    </div>
  );
}

export default function Analytics() {
  const U = useUnits();
  const [mode, setMode] = useState('range');
  const [range, setRange] = useState('30');
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const thisMonth = todayStr().slice(0, 7);

  const load = useCallback(async () => {
    setData(null); setErr('');
    try {
      const params = { date: todayStr(), tz: tz() };
      const { data: d } = mode === 'range'
        ? await api.get('/analytics', { params: { ...params, range } })
        : await api.get('/analytics/monthly', { params: { ...params, month } });
      setData(d);
    } catch (e) { setErr(errMsg(e)); }
  }, [mode, range, month]);
  useEffect(() => { load(); }, [load]);

  // Workouts chart = the current week only (Mon-Sun), whatever range is selected above
  const [week, setWeek] = useState(null);
  useEffect(() => {
    api.get('/analytics', { params: { date: todayStr(), tz: tz(), range: '7' } })
      .then(({ data: d }) => {
        const t = todayStr(); const [y, m, dd] = t.split('-').map(Number);
        const now = new Date(y, m - 1, dd, 12); const back = (now.getDay() + 6) % 7; // days since Monday
        const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']; const by = {};
        (d.daily || []).forEach((x) => { by[x.date] = x.workouts || 0; });
        setWeek(names.map((n, i) => {
          const day = new Date(y, m - 1, dd - back + i, 12);
          const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
          return { name: n, date, workouts: date > t ? 0 : (by[date] || 0), future: date > t, today: date === t };
        }));
      }).catch(() => setWeek([]));
  }, []);

  const dl = async (key, path, params, name) => {
    setBusy(key); setErr('');
    try { await downloadFile(path, params, name); } catch (e) { setErr(e.message); }
    setBusy('');
  };

  const s = data?.stats; const p = data?.previous;
  const grouped = data?.range && data.daily?.length && data.daily[0] && data.range.days > 92;
  const label = (d) => fmtDate(d);
  const hasData = s && (s.mealsLogged || s.workoutsCompleted || data.weight?.length);

  return (
    <div>
      <div className="page-head">
        <div><h1>Analytics</h1><p className="muted">Your trends, adherence and monthly summary</p></div>
      </div>

      <div className="an-bar">
        <div className="tabs">
          <button className={mode === 'range' ? 'on' : ''} onClick={() => setMode('range')}>Trends</button>
          <button className={mode === 'month' ? 'on' : ''} onClick={() => setMode('month')}>Monthly summary</button>
        </div>
        {mode === 'range' ? (
          <div className="tabs" role="group" aria-label="Date range">
            {RANGES.map(([k, t]) => <button key={k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{t}</button>)}
          </div>
        ) : (
          <div className="month-pick">
            <button className="btn btn-ghost" aria-label="Previous month" onClick={() => setMonth(monthShift(month, -1))}>‹</button>
            <strong>{data?.label || month}</strong>
            <button className="btn btn-ghost" aria-label="Next month" disabled={month >= thisMonth} onClick={() => setMonth(monthShift(month, 1))}>›</button>
          </div>
        )}
      </div>

      {err && <div className="alert alert-error">{err}</div>}
      {!data && !err && <p className="muted">Loading…</p>}

      {data && !hasData && (
        <div className="card"><div className="chart-empty">No activity in this period yet. Log meals, complete workouts or add progress entries and they will show up here.</div></div>
      )}

      {data && hasData && (<>
        {mode === 'month' && (
          <div className="card an-story">
            <h2>{data.label}{data.partial ? ' (so far)' : ''}</h2>
            <p>
              You completed <b>{s.workoutsCompleted}</b> workout{s.workoutsCompleted === 1 ? '' : 's'} on <b>{s.activeDays}</b> active day{s.activeDays === 1 ? '' : 's'}
              {s.daysLogged ? <> and logged food on <b>{s.daysLogged}</b> day{s.daysLogged === 1 ? '' : 's'}, averaging <b>{s.avgCalories} kcal</b> (goal {s.calorieGoal}). <b>{s.daysOnTarget}</b> of those days were within 10% of your goal.</> : '.'}
              {s.weightChange !== null && <> Your weight moved <b>{s.weightChange > 0 ? '+' : ''}{U.fromKg(s.weightChange)} {U.w}</b>.</>}
            </p>
          </div>
        )}

        <div className="stats4 an-stats">
          <Stat label="Workouts done" value={s.workoutsCompleted} prev={p?.workoutsCompleted} note={`${s.workoutsPerWeek}/week · goal ${s.weeklyGoal}`} />
          <Stat label="Avg calories / day" value={s.avgCalories} prev={p?.avgCalories} note={`goal ${s.calorieGoal}`} invert="neutral" />
          <Stat label="On-target days" value={s.adherence} unit="%" prev={p?.adherence} note={`${s.daysOnTarget} of ${s.daysLogged} logged days`} />
          <Stat label="Weight change" value={U.fromKg(s.weightChange)} unit={` ${U.w}`} prev={undefined} note={s.weightStart ? `${U.fromKg(s.weightStart)} → ${U.fromKg(s.weightEnd)} ${U.w}` : 'need 2 entries'} />
          <Stat label="Active days" value={s.activeDays} prev={p?.activeDays} note={`of ${s.days} days`} />
          <Stat label="Best streak" value={s.bestStreak} unit=" days" prev={p?.bestStreak} />
          <Stat label="Meals logged" value={s.mealsLogged} prev={p?.mealsLogged} />
          <Stat label="Protein / day" value={s.avgProtein} unit=" g" prev={p?.avgProtein} note={`carbs ${s.avgCarbs} g · fat ${s.avgFat} g`} />
        </div>

        <div className="dash-grid">
          <div className="card">
            <div className="chart-head"><h2>Calories vs goal</h2><span className="muted small">{grouped ? 'weekly average' : 'per day'}</span></div>
            <div className="chart" style={{ height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={data.daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tickFormatter={label} stroke="var(--muted)" fontSize={12} minTickGap={24} />
                  <YAxis stroke="var(--muted)" fontSize={12} width={44} />
                  <Tooltip contentStyle={tipStyle} labelFormatter={label} />
                  <ReferenceLine y={s.calorieGoal} stroke="#16a34a" strokeDasharray="5 4" label={{ value: 'goal', fill: '#16a34a', fontSize: 11, position: 'insideTopRight' }} />
                  <Bar dataKey="calories" name="Calories" fill="#ff5b14" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div className="chart-head"><h2>Workouts this week</h2><span className="muted small">Mon – Sun</span></div>
            <div className="chart" style={{ height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={week || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" stroke="var(--muted)" fontSize={12} />
                  <YAxis allowDecimals={false} domain={[0, (m) => Math.max(2, m)]} stroke="var(--muted)" fontSize={12} width={32} />
                  <Tooltip contentStyle={tipStyle} labelFormatter={(n, p) => (p?.[0]?.payload?.date ? fmtDate(p[0].payload.date) : n)} />
                  <Bar dataKey="workouts" name="Workouts" fill="#0ea5e9" radius={[4, 4, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div className="chart-head"><h2>Weight</h2></div>
            {data.weight?.length >= 2 ? (
              <div className="chart" style={{ height: 240 }}>
                <ResponsiveContainer>
                  <LineChart data={data.weight.map((x) => ({ ...x, weight: U.fromKg(x.weight) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="date" tickFormatter={label} stroke="var(--muted)" fontSize={12} minTickGap={24} />
                    <YAxis domain={['dataMin - 1', 'dataMax + 1']} stroke="var(--muted)" fontSize={12} width={44} />
                    <Tooltip contentStyle={tipStyle} labelFormatter={label} />
                    <Line type="monotone" dataKey="weight" name={U.w} stroke="#a855f7" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : <div className="chart-empty">Add at least 2 weight entries in this period.</div>}
          </div>

          <div className="card">
            <div className="chart-head"><h2>Workout types</h2></div>
            {data.categories?.length ? (
              <ul className="an-cats">
                {data.categories.map((c) => {
                  const max = data.categories[0].count;
                  return <li key={c.category}><span>{c.category}</span><i><u style={{ width: `${(c.count / max) * 100}%` }} /></i><b>{c.count}</b></li>;
                })}
              </ul>
            ) : <div className="chart-empty">No completed workouts in this period.</div>}
          </div>
        </div>

        {mode === 'month' && data.weeks?.length > 0 && (
          <div className="card">
            <h2>Week by week</h2>
            <div className="table-wrap">
              <table className="an-table">
                <thead><tr><th>Week</th><th>Workouts</th><th>Active days</th><th>Avg kcal</th><th>On target</th></tr></thead>
                <tbody>
                  {data.weeks.map((w) => (
                    <tr key={w.from}><td>{fmtDate(w.from)} – {fmtDate(w.to)}</td><td>{w.workouts}</td><td>{w.activeDays}</td><td>{w.daysLogged ? w.avgCalories : '—'}</td><td>{w.daysLogged ? `${w.daysOnTarget}/${w.daysLogged}` : '—'}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </>)}

      <LiftingProgress />

      {data && (
        <div className="card">
          <h2>Export reports</h2>
          <p className="muted small">The PDF covers the period shown above ({fmtDate(data.range.from)} – {fmtDate(data.range.to)}).</p>
          <div className="an-export">
            <button className="btn btn-primary" disabled={!!busy} onClick={() => dl('pdf', '/export/report.pdf', { from: data.range.from, to: data.range.to, tz: tz() }, 'fitness-report.pdf')}>{busy === 'pdf' ? 'Preparing…' : 'PDF report'}</button>
            <button className="btn btn-ghost" disabled={!!busy} onClick={() => dl('w', '/export/workouts.csv', {}, 'workouts.csv')}>Workouts CSV</button>
            <button className="btn btn-ghost" disabled={!!busy} onClick={() => dl('m', '/export/meals.csv', {}, 'meals.csv')}>Meals CSV</button>
            <button className="btn btn-ghost" disabled={!!busy} onClick={() => dl('p', '/export/progress.csv', {}, 'progress.csv')}>Progress CSV</button>
          </div>
        </div>
      )}
    </div>
  );
}
