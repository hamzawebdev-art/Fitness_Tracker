import { useEffect, useState, useCallback } from 'react';
import api, { errMsg } from '../../api/client';
import Icon from '../../components/Icon';
import Dropdown from '../../components/Dropdown';

const REASON = { blocked: 'Blocked account', account: 'Account problem', other: 'Other' };
const when = (d) => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const bump = () => window.dispatchEvent(new Event('contactchange'));

export default function AdminContact() {
  const [status, setStatus] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const [res, setRes] = useState(null); const [msg, setMsg] = useState({ type: '', text: '' }); const [busy, setBusy] = useState('');

  const load = useCallback(() => api.get('/admin/contact', { params: { status, q: q.trim(), page } }).then((r) => setRes(r.data)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })), [status, q, page]);
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { setPage(1); }, [status, q]);

  const run = async (id, fn, ok) => {
    setBusy(id); setMsg({ type: '', text: '' });
    try { await fn(); setMsg({ type: 'success', text: ok }); await load(); bump(); }
    catch (e) { setMsg({ type: 'error', text: errMsg(e) }); }
    setBusy('');
  };
  const toggle = (m) => run(m._id, () => api.patch(`/admin/contact/${m._id}`, { status: m.status === 'new' ? 'resolved' : 'new' }), m.status === 'new' ? 'Marked as resolved' : 'Reopened');
  const del = (m) => { if (window.confirm('Delete this message?')) run(m._id, () => api.delete(`/admin/contact/${m._id}`), 'Message deleted'); };
  const unblock = (m) => { if (window.confirm(`Unblock @${m.account.username}?`)) run(m._id, async () => { await api.patch(`/admin/users/${m.account._id}`, { isBlocked: false }); await api.patch(`/admin/contact/${m._id}`, { status: 'resolved' }); }, `@${m.account.username} unblocked and message resolved`); };

  return (
    <div>
      <div className="page-head"><div><h1>Contact Support</h1><p className="muted">{res ? `${res.total} message${res.total === 1 ? '' : 's'} · ${res.newCount} new` : 'Loading…'}</p></div></div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}
      <div className="ad-toolbar bare">
        <div className="search-box"><Icon name="search" size={16} /><input type="search" placeholder="Search name, username, email" aria-label="Search messages" value={q} maxLength={50} onChange={(e) => setQ(e.target.value)} /></div>
        <Dropdown label="Filter by status" value={status} onChange={setStatus} options={[{ value: '', label: 'All messages' }, { value: 'new', label: 'New' }, { value: 'resolved', label: 'Resolved' }]} />
      </div>

      <div className="ct-list">
        {res?.items.map((m) => (
          <article key={m._id} className={`card ct-card ${m.status}`}>
            <header className="ct-top">
              <div>
                <b>{m.name}</b>{m.username && <span className="muted"> · @{m.username}</span>}
                <small className="muted ct-mail">{m.email}</small>
              </div>
              <div className="ct-tags">
                <span className={`st ct-r-${m.reason}`}>{REASON[m.reason] || m.reason}</span>
                <span className={`st ${m.status === 'new' ? 'st-open' : 'st-resolved'}`}>{m.status === 'new' ? 'New' : 'Resolved'}</span>
              </div>
            </header>
            <p className="ct-msg">{m.message}</p>
            {m.account && <p className="small muted">Account: {m.account.name} (@{m.account.username}) · {m.account.isBlocked ? <b className="ct-blocked">Blocked</b> : 'Active'}</p>}
            <footer className="ct-foot">
              <small className="muted">{when(m.createdAt)}</small>
              <div className="ct-actions">
                {m.account?.isBlocked && <button className="btn btn-primary btn-sm" disabled={busy === m._id} onClick={() => unblock(m)}>Unblock user</button>}
                <button className="btn btn-ghost btn-sm" disabled={busy === m._id} onClick={() => toggle(m)}>{m.status === 'new' ? 'Mark resolved' : 'Reopen'}</button>
                <button className="btn btn-ghost btn-sm" aria-label="Delete message" disabled={busy === m._id} onClick={() => del(m)}><Icon name="trash" size={15} /></button>
              </div>
            </footer>
          </article>
        ))}
        {res && res.items.length === 0 && <div className="card sp-empty"><div className="ico"><Icon name="mail" size={22} /></div><h3>No messages</h3><p className="muted">Messages sent from the Contact page will show here.</p></div>}
      </div>
      {res?.pages > 1 && (
        <div className="pp-pager">
          <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
          <span className="muted">{res.page}/{res.pages}</span>
          <button className="btn btn-ghost btn-sm" disabled={page >= res.pages} onClick={() => setPage(page + 1)}>Next ›</button>
        </div>
      )}
    </div>
  );
}
