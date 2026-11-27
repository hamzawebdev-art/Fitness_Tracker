import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import api, { errMsg } from '../../api/client';
import { fmtDate } from '../../utils/date';
import StatusBadge from '../../components/StatusBadge';
import Icon from '../../components/Icon';
import CountUp from '../../components/CountUp';

function Spark({ pts, color }) {
  if (!pts || pts.length < 2) return null;
  const w = 110; const h = 34; const mx = Math.max(...pts); const mn = Math.min(...pts);
  const xy = pts.map((p, i) => [(i * w) / (pts.length - 1), h - ((p - mn) / (mx - mn || 1)) * (h - 8) - 4]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return <svg className="kpi-spark" width={w} height={h} aria-hidden="true"><path d={`${line} V${h} H0Z`} fill={color} opacity=".13" /><path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Kpi({ icon, tone, label, value, note, pts }) {
  const color = { o: '#ff5b14', b: '#0ea5e9', y: '#f59e0b', g: '#16a34a', r: '#ef4444' }[tone];
  return (
    <div className="card kpi">
      <div className="ico" style={{ background: `color-mix(in srgb, ${color} 13%, transparent)`, color }}><Icon name={icon} size={19} /></div>
      <span className="kpi-label">{label}</span>
      <div className="kpi-row"><strong><CountUp value={value} /></strong><Spark pts={pts} color={color} /></div>
      <small className="muted">{note}</small>
    </div>
  );
}

export default function AdminDashboard() {
  const [d, setD] = useState(null); const [err, setErr] = useState('');
  useEffect(() => { api.get('/admin/stats').then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, []);
  if (err) return <div className="alert alert-error">{err}</div>;
  if (!d) return <p className="muted">Loading…</p>;
  const t = d.tickets;
  return (
    <div>
      <div className="page-head"><div><h1>Admin dashboard</h1><p className="muted">Overview of members, activity and support</p></div></div>
      <div className="kpi-grid">
        <Kpi icon="people" tone="o" label="Members" value={d.users} note={`${d.newThisWeek} new this week`} pts={d.signups.map((x) => x.count)} />
        <Kpi icon="analytics" tone="b" label="Active, last 7 days" value={d.active7} note="logged meals or finished workouts" />
        <Kpi icon="ticket" tone="y" label="Open tickets" value={t.open + t.in_progress} note={`${t.open} new · ${t.in_progress} in progress`} />
        <Kpi icon="user-x" tone="r" label="Blocked accounts" value={d.blocked} note="cannot log in" />
      </div>
      <div className="kpi-grid small">
        <Kpi icon="workouts" tone="g" label="Workouts completed" value={d.totals.workouts} />
        <Kpi icon="nutrition" tone="o" label="Meals logged" value={d.totals.meals} />
        <Kpi icon="progress" tone="b" label="Progress entries" value={d.totals.progress} />
        <Kpi icon="check" tone="g" label="Resolved / closed" value={t.resolved + t.closed} />
      </div>
      <div className="dash-grid">
        <div className="card">
          <div className="chart-head"><h2>New members</h2><span className="muted small">last 14 days</span></div>
          <div className="chart" style={{ height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={d.signups}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tickFormatter={(x) => fmtDate(x)} stroke="var(--muted)" fontSize={12} minTickGap={20} />
                <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={12} width={28} />
                <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} labelFormatter={(x) => fmtDate(x)} />
                <Bar dataKey="count" name="Sign-ups" fill="#ff5b14" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <div className="chart-head"><h2>Latest tickets</h2><Link to="/admin/tickets">View all</Link></div>
          {d.recentTickets.length === 0 ? <div className="chart-empty">No tickets yet.</div> : (
            <ul className="mini-list">
              {d.recentTickets.map((x) => <li key={x._id}><Link to={`/admin/tickets?open=${x._id}`}><b>{x.subject}</b><small>{x.user?.name || 'deleted user'}</small></Link><StatusBadge status={x.status} /></li>)}
            </ul>
          )}
        </div>
      </div>
      <div className="card">
        <div className="chart-head"><h2>Newest members</h2><Link to="/admin/users">Manage users</Link></div>
        <ul className="mini-list">
          {d.recentUsers.map((u) => <li key={u._id}><span><b>{u.name}</b><small>@{u.username} · {u.email}</small></span><small>{fmtDate(u.createdAt.slice(0, 10))}</small></li>)}
        </ul>
      </div>
    </div>
  );
}
