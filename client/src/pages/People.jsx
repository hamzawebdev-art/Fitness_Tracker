import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import Avatar from '../components/Avatar';

export function FollowButton({ username, following, onChange, small }) {
  const [busy, setBusy] = useState(false);
  const click = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = following ? await api.delete(`/people/${username}/follow`) : await api.post(`/people/${username}/follow`);
      onChange(r.data);
    } catch { /* shown by caller on reload */ }
    setBusy(false);
  };
  return <button className={`btn ${following ? 'btn-ghost' : 'btn-primary'} ${small ? 'btn-sm' : ''}`} disabled={busy} onClick={click} aria-pressed={following}>{following ? 'Following' : 'Follow'}</button>;
}

export default function People() {
  const [tab, setTab] = useState('find');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setErr('');
    try {
      if (tab === 'find') setRes((await api.get('/people', { params: { q: q.trim(), page } })).data);
      else setRes((await api.get(`/people/me/${tab}`)).data);
    } catch (e) { setErr(errMsg(e)); }
  }, [tab, q, page]);

  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { setPage(1); }, [q, tab]);

  const update = (id, r) => setRes((s) => ({ ...s, items: s.items.map((p) => (p.id === id ? { ...p, isFollowing: r.isFollowing } : p)) }));

  return (
    <div className="narrow">
      <div className="page-head"><div><h1>People</h1><p className="muted">Find other members and follow their progress</p></div></div>
      <div className="tabs">
        <button className={tab === 'find' ? 'on' : ''} onClick={() => setTab('find')}>Find people</button>
        <button className={tab === 'following' ? 'on' : ''} onClick={() => setTab('following')}>Following</button>
        <button className={tab === 'followers' ? 'on' : ''} onClick={() => setTab('followers')}>Followers</button>
      </div>
      {tab === 'find' && (
        <input className="pp-search" type="search" placeholder="Search by name or username…" aria-label="Search members" value={q} maxLength={40} onChange={(e) => setQ(e.target.value)} />
      )}
      {err && <div className="alert alert-error">{err}</div>}
      {!res && !err && <p className="muted">Loading…</p>}
      {res && res.items.length === 0 && (
        <div className="card"><div className="chart-empty">
          {tab === 'find' ? (q ? `No members found for "${q}".` : 'No other public members yet.') : tab === 'following' ? 'You are not following anyone yet. Use “Find people”.' : 'Nobody follows you yet.'}
        </div></div>
      )}
      <div className="pp-list">
        {res?.items.map((p) => (
          <div className="card pp-card" key={p.id}>
            <Link to={`/people/${p.username}`} className="pp-info">
              <Avatar person={p} />
              <span><b>{p.name}</b><small>@{p.username}</small>{p.bio && <em>{p.bio}</em>}</span>
            </Link>
            <FollowButton username={p.username} following={p.isFollowing} small onChange={(r) => update(p.id, r)} />
          </div>
        ))}
      </div>
      {tab === 'find' && res?.pages > 1 && (
        <div className="pp-pager">
          <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
          <span className="muted">Page {res.page} of {res.pages}</span>
          <button className="btn btn-ghost btn-sm" disabled={page >= res.pages} onClick={() => setPage(page + 1)}>Next ›</button>
        </div>
      )}
    </div>
  );
}
