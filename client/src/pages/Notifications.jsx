import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import Icon from '../components/Icon';
import { timeAgo, NOTE_ICON } from '../utils/timeAgo';

export default function Notifications() {
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try { const r = await api.get('/notifications', { params: { limit: 100 } }); setData(r.data); }
    catch (e) { setErr(errMsg(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const changed = () => { window.dispatchEvent(new Event('notifchange')); load(); };

  const open = async (n) => { if (!n.read) { await api.patch(`/notifications/${n._id}/read`).catch(() => {}); changed(); } if (n.link) nav(n.link); };
  const del = async (id) => { await api.delete(`/notifications/${id}`).catch((e) => setErr(errMsg(e))); changed(); };
  const readAll = async () => { await api.post('/notifications/read-all'); changed(); };
  const clear = async () => { if (!window.confirm('Delete all notifications?')) return; await api.delete('/notifications'); changed(); };

  const items = (data?.items || []).filter((n) => filter === 'all' || !n.read);

  return (
    <div className="narrow">
      <div className="page-head">
        <div><h1>Notifications</h1><p className="muted">Reminders, goal alerts and activity{data ? ` · ${data.unread} unread` : ''}</p></div>
        <div className="an-export">
          <button className="btn btn-ghost" onClick={readAll} disabled={!data?.unread}>Mark all read</button>
          <button className="btn btn-ghost" onClick={clear} disabled={!data?.items.length}>Clear all</button>
        </div>
      </div>
      {err && <div className="alert alert-error">{err}</div>}
      <div className="tabs">
        <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All</button>
        <button className={filter === 'unread' ? 'on' : ''} onClick={() => setFilter('unread')}>Unread</button>
      </div>
      {!data && !err && <p className="muted">Loading…</p>}
      {data && items.length === 0 && <div className="card"><div className="chart-empty">{filter === 'unread' ? 'No unread notifications.' : 'No notifications yet. Reminders appear at your reminder time (change it in Settings).'}</div></div>}
      <div className="note-list">
        {items.map((n) => (
          <div key={n._id} className={`card note ${n.read ? '' : 'unread'}`}>
            <button className="note-main" onClick={() => open(n)}>
              <span className="bell-ico" aria-hidden="true"><Icon name={NOTE_ICON[n.type] || 'bell'} size={17} /></span>
              <span><b>{n.title}</b>{n.message && <small>{n.message}</small>}<em>{timeAgo(n.createdAt)}</em></span>
            </button>
            <button className="icon-btn" aria-label="Delete notification" onClick={() => del(n._id)}><Icon name="x" size={15} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
