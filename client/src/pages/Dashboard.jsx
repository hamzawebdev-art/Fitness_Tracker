import { useUnits } from '../utils/units';
import Icon from '../components/Icon';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Cell } from 'recharts';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Ring from '../components/Ring';
import CountUp from '../components/CountUp';
import Skeleton from '../components/Skeleton';
import WaterCard from '../components/WaterCard';
import { todayStr, fmtDate } from '../utils/date';
import '../plan.css';

const QUOTES = ['The only bad workout is the one you did not do.', 'Small steps every day add up to big results.', 'Your body can stand almost anything. It is your mind you have to convince.',
  'Discipline is choosing what you want most over what you want now.', 'Sweat today, shine tomorrow.', 'Do it for the person you will be in 30 days.', 'Progress, not perfection.'];
const dayKey = () => ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()];

const tipStyle = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' };
const axis = { tick: { fontSize: 12 }, tickLine: false, axisLine: false };

export default function Dashboard() {
  const U = useUnits();
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [plan, setPlan] = useState(undefined); // undefined = loading, null = none

  useEffect(() => {
    api.get('/dashboard', { params: { date: todayStr(), tz: new Date().getTimezoneOffset() } })
      .then((r) => setD(r.data)).catch((e) => setErr(errMsg(e)));
  }, []);

  useEffect(() => { api.get('/plan').then((r) => setPlan(r.data.result)).catch(() => setPlan(null)); }, []);

  if (err) return <div className="alert alert-error">{err}</div>;
  if (!d) return <Skeleton />;

  const w = d.workouts, n = d.nutrition, p = d.progress;
  const weekly = d.weekly.map((x) => ({ ...x, day: fmtDate(x.date, { weekday: 'short' }) }));
  const wSeries = p.series.map((x) => ({ date: fmtDate(x.date), weight: U.fromKg(x.weight) }));
  const left = Math.round(n.goal - n.today.calories);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <section className="hero">
        <div className="hero-streak" aria-label={`${d.streak} day streak`}><span className="fl" aria-hidden="true"><Icon name="flame" size={22} /></span><b><CountUp value={d.streak} /></b><small>day streak</small></div>
        <h1>{greet}, {user.name.split(' ')[0]}</h1>
        <p className="quote">“{QUOTES[new Date().getDate() % QUOTES.length]}”</p>
        <div className="week-dots" aria-label="Activity in the last 7 days">
          {weekly.map((x) => <span key={x.date} className={x.workouts > 0 || x.calories > 0 ? 'on' : ''} title={x.date}>{x.day[0]}</span>)}
        </div>
        <div className="quick">
          <Link className="btn btn-primary" to="/workouts?add=1">+ Workout</Link>
          <Link className="btn btn-ghost" to="/nutrition?add=1">+ Meal</Link>
          <Link className="btn btn-ghost" to="/progress?add=1">+ Progress</Link>
        </div>
        {(d.streak >= 3 || w.last7 >= w.weeklyGoal) && (
          <div className="badges">
            {d.streak >= 3 && <i>3-day streak</i>}{d.streak >= 7 && <i>7-day streak</i>}{d.streak >= 30 && <i>30-day streak</i>}
            {w.last7 >= w.weeklyGoal && <i>Weekly goal hit</i>}
          </div>
        )}
      </section>

      {plan === null && (
        <div className="card plan-card">
          <div><h2>Get your personal plan</h2><p className="muted">Enter your age, height, weight and target. We will tell you how many calories to eat and burn every day, and build your weekly workout schedule.</p></div>
          <Link className="btn btn-primary" to="/plan">Create my plan</Link>
        </div>
      )}
      {plan && (() => {
        const t = plan.schedule.find((x) => x.day === dayKey());
        return (
          <div className="card plan-card">
            <div><h2>Your daily plan</h2><p className="muted">{plan.goal === 'lose' ? 'Losing' : plan.goal === 'gain' ? 'Gaining' : 'Maintaining'} · target {U.fromKg(plan.targetWeight)} {U.w}</p></div>
            <div className="plan-nums">
              <div><span>Eat today</span><strong>{plan.intake.toLocaleString()} kcal</strong></div>
              <div><span>Burn with exercise</span><strong>{plan.goal === 'lose' ? plan.burn.dailyExtra : plan.burn.planDaily} kcal</strong></div>
              <div><span>Today's workout</span><strong>{t.type === 'rest' ? 'Rest day' : t.title}</strong></div>
            </div>
            <Link className="btn btn-ghost" to="/plan">View full plan</Link>
          </div>
        );
      })()}

      <div className="stats4 with-water">
        <div className="card stat"><span>Workouts (7 days)</span><strong><CountUp value={w.last7} /><small> / {w.weeklyGoal}</small></strong>
          <i className="bar"><u style={{ width: `${Math.min((w.last7 / w.weeklyGoal) * 100, 100)}%` }} /></i></div>
        <div className="card stat"><span>Calories today</span><strong><CountUp value={Math.round(n.today.calories)} /><small> / {n.goal.toLocaleString()}</small></strong>
          <i className="bar"><u className={left < 0 ? 'over' : ''} style={{ width: `${Math.min((n.today.calories / n.goal) * 100, 100)}%` }} /></i></div>
        <div className="card stat"><span>Current weight</span><strong>{p.latestWeight ? `${U.fromKg(p.latestWeight)}` : '—'}<small> {p.latestWeight ? U.w : ''}</small></strong>
          <em>{p.targetWeight && p.latestWeight ? `Goal ${U.fromKg(p.targetWeight)} ${U.w}` : 'Set a goal in Progress'}</em></div>
        <WaterCard />
      </div>

      <div className="dash-grid">
        <div className="card">
          <h2>Workouts this week</h2>
          <div className="chart" role="img" aria-label="Completed workouts in the last 7 days"><ResponsiveContainer width="100%" height={220}>
            <BarChart data={weekly} margin={{ top: 10, right: 8, left: -22, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" {...axis} /><YAxis allowDecimals={false} {...axis} />
              <Tooltip contentStyle={tipStyle} cursor={{ fill: 'rgba(255,91,20,.08)' }} />
              <Bar dataKey="workouts" name="Completed" fill="#ff5b14" radius={[6, 6, 0, 0]} />
            </BarChart></ResponsiveContainer></div>
        </div>

        <div className="card">
          <h2>Calories — last 7 days</h2>
          <div className="chart" role="img" aria-label="Calories per day for the last 7 days"><ResponsiveContainer width="100%" height={220}>
            <BarChart data={weekly} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="day" {...axis} /><YAxis {...axis} />
              <Tooltip contentStyle={tipStyle} cursor={{ fill: 'rgba(14,165,233,.08)' }} />
              <ReferenceLine y={n.goal} stroke="#16a34a" strokeDasharray="6 4" />
              <Bar dataKey="calories" name="kcal" radius={[6, 6, 0, 0]}>
                {weekly.map((x, i) => <Cell key={i} fill={x.calories > n.goal ? '#dc2626' : '#0ea5e9'} />)}
              </Bar>
            </BarChart></ResponsiveContainer></div>
          <p className="muted small">Dashed line = your daily goal ({n.goal.toLocaleString()} kcal)</p>
        </div>

        <div className="card today-card">
          <h2>Today's nutrition</h2>
          <div className="today-row">
            <Ring value={n.today.calories} max={n.goal} size={130} label={Math.round(n.today.calories).toLocaleString()} sub="kcal" />
            <div className="today-macros">
              <div><span>Protein</span><strong>{Math.round(n.today.protein)} g</strong></div>
              <div><span>Carbs</span><strong>{Math.round(n.today.carbs)} g</strong></div>
              <div><span>Fat</span><strong>{Math.round(n.today.fat)} g</strong></div>
              <p className="muted small">{left >= 0 ? `${left.toLocaleString()} kcal left` : `${Math.abs(left).toLocaleString()} kcal over`}</p>
            </div>
          </div>
          <Link to="/nutrition" className="more">Open nutrition →</Link>
        </div>

        <div className="card">
          <h2>Weight progress</h2>
          {wSeries.length === 0 ? <div className="chart-empty">No weight recorded yet. <Link to="/progress?add=1">Add your first entry</Link></div> : (
            <div className="chart" role="img" aria-label="Weight progress"><ResponsiveContainer width="100%" height={200}>
              <LineChart data={wSeries} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" {...axis} /><YAxis domain={[(min) => Math.floor(Math.min(min, p.targetWeight ?? min) - 2), (max) => Math.ceil(max + 2)]} {...axis} />
                <Tooltip contentStyle={tipStyle} />
                {p.targetWeight && <ReferenceLine y={p.targetWeight} stroke="#16a34a" strokeDasharray="6 4" />}
                <Line type="monotone" dataKey="weight" name={U.w} stroke="#ff5b14" strokeWidth={3} dot={{ r: 4 }} />
              </LineChart></ResponsiveContainer></div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="chart-head"><h2>Recent workouts</h2><Link to="/workouts" className="more">View all →</Link></div>
        {w.recent.length === 0 ? <p className="muted">No workouts yet. <Link to="/workouts?add=1">Create your first one</Link>.</p> : (
          <ul className="list">
            {w.recent.map((x) => (
              <li key={x._id}>
                <div>
                  <strong>{x.completed ? '✓ ' : ''}{x.title}</strong>
                  <div className="muted small">{x.exercises.length} exercise{x.exercises.length === 1 ? '' : 's'} · {new Date(x.createdAt).toLocaleDateString()}</div>
                </div>
                <span className={`badge cat-${x.category}`}>{x.category}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
