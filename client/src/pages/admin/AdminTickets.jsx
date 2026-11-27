import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../../api/client';
import StatusBadge, { CATEGORY } from '../../components/StatusBadge';
import Icon from '../../components/Icon';
import Dropdown from '../../components/Dropdown';

const STATUS_OPTS = [{ value: 'open', label: 'Open' }, { value: 'in_progress', label: 'In progress' }, { value: 'resolved', label: 'Resolved' }, { value: 'closed', label: 'Closed' }];

const ago = (d) => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function AdminTickets() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState(''); const [category, setCategory] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const [res, setRes] = useState(null); const [sel, setSel] = useState(params.get('open')); const [detail, setDetail] = useState(null);
  const [reply, setReply] = useState(''); const [msg, setMsg] = useState({ type: '', text: '' }); const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get('/admin/tickets', { params: { status, category, q: q.trim(), page } }).then((r) => setRes(r.data)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })), [status, category, q, page]);
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { setPage(1); }, [status, category, q]);
  useEffect(() => {
    if (!sel) { setDetail(null); return; }
    api.get(`/admin/tickets/${sel}`).then((r) => setDetail(r.data)).catch((e) => setMsg({ type: 'error', text: errMsg(e) }));
  }, [sel]);

  const send = async (e) => {
    e.preventDefault(); if (!reply.trim()) return; setBusy(true);
    try { const r = await api.post(`/admin/tickets/${sel}/reply`, { message: reply }); setDetail(r.data); setReply(''); load(); setMsg({ type: 'success', text: 'Reply sent - the member was notified' }); }
    catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
    setBusy(false);
  };
  const setSt = async (s) => {
    try { const r = await api.patch(`/admin/tickets/${sel}`, { status: s }); setDetail((d) => ({ ...d, status: r.data.status })); load(); }
    catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
  };

  return (
    <div>
      <div className="page-head"><div><h1>Support tickets</h1><p className="muted">{res ? `${res.total} ticket${res.total === 1 ? '' : 's'}` : 'Loading…'}</p></div></div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}
      <div className="ad-toolbar bare">
        <div className="search-box"><Icon name="search" size={16} /><input type="search" placeholder="Search subject" aria-label="Search tickets" value={q} maxLength={50} onChange={(e) => setQ(e.target.value)} /></div>
        <Dropdown label="Filter by status" value={status} onChange={setStatus} options={[{ value: '', label: 'All statuses' }, ...STATUS_OPTS]} />
        <Dropdown label="Filter by type" value={category} onChange={setCategory} options={[{ value: '', label: 'All types' }, ...Object.entries(CATEGORY).map(([k, v]) => ({ value: k, label: v }))]} />
      </div>
      <div className="ad-split">
        <div>
          <div className="tk-list">
            {res?.items.map((t) => (
              <button key={t._id} className={`card tk-row ${sel === t._id ? 'sel' : ''}`} aria-current={sel === t._id ? 'true' : undefined} onClick={() => { setSel(t._id); setMsg({ type: '', text: '' }); }}>
                <span><b>{t.subject}</b><small>{t.user?.name || 'deleted user'} · {CATEGORY[t.category]} · {ago(t.updatedAt)}</small></span>
                <StatusBadge status={t.status} />
              </button>
            ))}
            {res && res.items.length === 0 && <div className="card"><div className="chart-empty">No tickets match.</div></div>}
          </div>
          {res?.pages > 1 && (
            <div className="pp-pager">
              <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
              <span className="muted">{res.page}/{res.pages}</span>
              <button className="btn btn-ghost btn-sm" disabled={page >= res.pages} onClick={() => setPage(page + 1)}>Next ›</button>
            </div>
          )}
        </div>
        <div>
          {!detail ? <div className="card sp-empty"><div className="ico"><Icon name="ticket" size={22} /></div><h3>Select a ticket</h3><p className="muted">Pick one on the left to read the conversation and reply.</p></div> : (
            <div className="card">
              <div className="tk-head"><h2>{detail.subject}</h2><StatusBadge status={detail.status} /></div>
              <p className="muted small">{detail.user ? `${detail.user.name} (@${detail.user.username}) · ${detail.user.email}` : 'Deleted user'} · {CATEGORY[detail.category]}{detail.rating ? ` · ${'★'.repeat(detail.rating)}` : ''}</p>
              <div className="thread">
                <div className="bubble me"><p>{detail.message}</p><small>Member · {ago(detail.createdAt)}</small></div>
                {detail.replies.map((r) => <div key={r._id} className={`bubble ${r.role === 'admin' ? 'staff' : 'me'}`}><p>{r.message}</p><small>{r.role === 'admin' ? `${r.author?.name || 'Admin'} (support)` : 'Member'} · {ago(r.createdAt)}</small></div>)}
              </div>
              <div className="field" style={{ maxWidth: 240 }}><span>Status</span><Dropdown label="Ticket status" value={detail.status} onChange={setSt} options={STATUS_OPTS} /></div>
              {detail.status !== 'closed' && (
                <form onSubmit={send} className="tk-reply">
                  <textarea rows={3} aria-label="Reply to member" placeholder="Write a reply…" value={reply} maxLength={2000} onChange={(e) => setReply(e.target.value)} />
                  <button className="btn btn-primary" disabled={busy || !reply.trim()}>Send reply</button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
