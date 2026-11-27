import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Link, useParams } from 'react-router-dom';
import api from '../api/client';
import { todayStr } from '../utils/date';
import Avatar from '../components/Avatar';
import { FollowButton } from './People';

export default function PersonProfile() {
  const { username } = useParams();
  const [p, setP] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    setP(null); setErr(null);
    api.get(`/people/${username}`, { params: { date: todayStr(), tz: new Date().getTimezoneOffset() } })
      .then((r) => setP(r.data))
      .catch((e) => setErr({ status: e.response?.status, message: e.response?.data?.message || 'Could not load this profile' }));
  }, [username]);

  if (err) return (
    <div className="narrow">
      <Link to="/people" className="muted">‹ Back to People</Link>
      <div className="card pp-empty">
        <div style={{ fontSize: '2.4rem' }}><Icon name={err.status === 403 ? 'lock' : 'info'} size={40} /></div>
        <h2>{err.status === 403 ? 'This profile is private' : err.status === 404 ? 'Member not found' : 'Something went wrong'}</h2>
        <p className="muted">{err.status === 403 ? 'This member keeps their profile private.' : err.message}</p>
      </div>
    </div>
  );
  if (!p) return <p className="muted">Loading…</p>;

  const a = p.activity;
  const max = a.categories[0]?.count || 1;
  return (
    <div className="narrow">
      <Link to="/people" className="muted">‹ Back to People</Link>
      <div className="card pp-head">
        <Avatar person={p} size={84} />
        <div className="pp-head-main">
          <h1>{p.name}</h1>
          <p className="muted">@{p.username} · Joined {new Date(p.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</p>
          {p.bio && <p>{p.bio}</p>}
          <p className="pp-counts"><b>{p.followers}</b> follower{p.followers === 1 ? '' : 's'} · <b>{p.following}</b> following</p>
        </div>
        {p.isSelf ? <Link to="/profile" className="btn btn-ghost">Edit profile</Link> : <FollowButton username={p.username} following={p.isFollowing} onChange={(r) => setP({ ...p, isFollowing: r.isFollowing, followers: r.followers })} />}
      </div>
      {p.isSelf && !p.isPublic && <div className="alert alert-info">Your profile is private - only you can see this page.</div>}

      <div className="stats4">
        <div className="card stat"><small>Workouts (all time)</small><strong>{a.workoutsTotal}</strong></div>
        <div className="card stat"><small>Workouts (30 days)</small><strong>{a.workouts30}</strong></div>
        <div className="card stat"><small>Active days (30)</small><strong>{a.activeDays30}</strong></div>
        <div className="card stat"><small>Best streak (30)</small><strong>{a.bestStreak30} days</strong></div>
      </div>
      <div className="card">
        <h2>Favourite workout types</h2>
        {a.categories.length ? (
          <ul className="an-cats">
            {a.categories.map((c) => <li key={c.category}><span>{c.category}</span><i><u style={{ width: `${(c.count / max) * 100}%` }} /></i><b>{c.count}</b></li>)}
          </ul>
        ) : <div className="chart-empty">No completed workouts in the last 30 days.</div>}
        <p className="muted small" style={{ marginBottom: 0 }}>Only workout activity is shared. Meals, weight and measurements are always private.</p>
      </div>
    </div>
  );
}
