import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../../api/client';
import Icon from '../../components/Icon';
import Dropdown from '../../components/Dropdown';

export default function AdminAnnouncements() {
  const [items, setItems] = useState(null);
  const [f, setF] = useState({ title: '', message: '', type: 'info', expiresAt: '' });
  const [msg, setMsg] = useState({ type: '', text: '' }); const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get('/admin/announcements').then((r) => setItems(r.data.items)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })), []);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault(); setBusy(true); setMsg({ type: '', text: '' });
    try {
      const body = { title: f.title, message: f.message, type: f.type }; if (f.expiresAt) body.expiresAt = new Date(`${f.expiresAt}T23:59:59`).toISOString();
      const r = await api.post('/admin/announcements', body);
      setF({ title: '', message: '', type: 'info', expiresAt: '' }); load();
      setMsg({ type: 'success', text: `Published - ${r.data.notified} members notified` });
    } catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
    setBusy(false);
  };
  const toggle = async (a) => { try { await api.patch(`/admin/announcements/${a._id}`, { active: !a.active }); load(); } catch (e) { setMsg({ type: 'error', text: errMsg(e) }); } };
  const del = async (a) => { if (!window.confirm(`Delete "${a.title}"? It is also removed from members' notifications.`)) return; try { await api.delete(`/admin/announcements/${a._id}`); load(); } catch (e) { setMsg({ type: 'error', text: errMsg(e) }); } };
  const expired = (a) => a.expiresAt && new Date(a.expiresAt) < new Date();

  return (
    <div className="narrow">
      <div className="page-head"><div><h1>Announcements</h1><p className="muted">Show a banner to all members and add it to their bell</p></div></div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}
      <form className="card" onSubmit={create}>
        <h2>New announcement</h2>
        <label className="field">Title<input value={f.title} required minLength={3} maxLength={100} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="field">Message<textarea rows={3} value={f.message} required minLength={3} maxLength={500} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
        <div className="ad-row">
          <div className="field"><span>Style</span><Dropdown label="Style" value={f.type} onChange={(v) => setF({ ...f, type: v })} options={[{ value: 'info', label: 'Info' }, { value: 'success', label: 'Good news' }, { value: 'warning', label: 'Warning' }]} /></div>
          <label className="field">Hide after (optional)<input type="date" value={f.expiresAt} onChange={(e) => setF({ ...f, expiresAt: e.target.value })} /></label>
        </div>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Publishing…' : 'Publish'}</button>
      </form>
      <h2>Published</h2>
      {!items && <p className="muted">Loading…</p>}
      {items?.length === 0 && <div className="card"><div className="chart-empty">No announcements yet.</div></div>}
      <div className="tk-list">
        {items?.map((a) => (
          <div key={a._id} className="card tk-row static">
            <span><b>{a.title}</b><small>{a.message}</small><small>{a.active ? (expired(a) ? 'Expired' : 'Live') : 'Hidden'} · {new Date(a.createdAt).toLocaleDateString()}{a.expiresAt ? ` · until ${new Date(a.expiresAt).toLocaleDateString()}` : ''}</small></span>
            <span className="ad-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => toggle(a)}>{a.active ? 'Hide' : 'Show'}</button>
              <button className="btn btn-ghost btn-sm danger" onClick={() => del(a)}>Delete</button>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
