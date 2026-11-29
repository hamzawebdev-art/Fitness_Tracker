import { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../components/Icon';
import Dropdown from '../../components/Dropdown';
import api, { errMsg, imgUrl } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { fmtDate } from '../../utils/date';

// "..." button that opens a small action menu (fixed position so the table never clips it)
function RowMenu({ items }) {
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const menu = useRef(null);
  const start = useRef(0);
  useEffect(() => {
    if (!pos) return undefined;
    const close = () => setPos(null);
    const onDown = (e) => { if (menu.current?.contains(e.target) || btn.current?.contains(e.target)) return; close(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    // close when the page really moves away from the button (not for tiny layout scrolls right after opening)
    const onScroll = () => { if (Date.now() - start.current < 300 || !btn.current) return; if (Math.abs(btn.current.getBoundingClientRect().top - pos.btnTop) > 3) close(); };
    document.addEventListener('pointerdown', onDown); document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', close);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', close); };
  }, [pos]);
  const toggle = () => {
    if (pos) { setPos(null); return; }
    const r = btn.current.getBoundingClientRect(); const h = items.length * 42 + 16;
    const below = window.innerHeight - r.bottom;
    const top = below >= h + 12 ? r.bottom + 6 : Math.max(8, r.top - h - 6); // open upwards when there is no room below
    start.current = Date.now();
    setPos({ top, right: Math.max(window.innerWidth - r.right, 8), btnTop: r.top });
  };
  return (
    <>
      <button ref={btn} type="button" className="icon-btn more-btn" aria-label="User actions" aria-haspopup="menu" aria-expanded={!!pos} onClick={toggle}><Icon name="more" size={20} /></button>
      {pos && createPortal(
        <div ref={menu} className="row-menu" role="menu" style={{ top: pos.top, right: pos.right }}>
          {items.map((it) => <button key={it.label} type="button" role="menuitem" className={it.tone || ''} onClick={() => { setPos(null); it.run(); }}>{it.label}</button>)}
        </div>,
        document.body
      )}
    </>
  );
}

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [role, setRole] = useState(''); const [page, setPage] = useState(1);
  const [res, setRes] = useState(null); const [msg, setMsg] = useState({ type: '', text: '' });

  const load = useCallback(() => api.get('/admin/users', { params: { q: q.trim(), status, role, page } }).then((r) => setRes(r.data)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })), [q, status, role, page]);
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  useEffect(() => { setPage(1); }, [q, status, role]);

  const act = async (fn, ok) => { try { await fn(); setMsg({ type: 'success', text: ok }); load(); } catch (e) { setMsg({ type: 'error', text: errMsg(e) }); } };
  const block = (u) => act(() => api.patch(`/admin/users/${u._id}`, { isBlocked: !u.isBlocked }), u.isBlocked ? `${u.username} unblocked` : `${u.username} blocked`);
  const toggleRole = (u) => { if (!window.confirm(u.role === 'admin' ? `Make ${u.username} a normal user?` : `Give ${u.username} ADMIN access?`)) return; act(() => api.patch(`/admin/users/${u._id}`, { role: u.role === 'admin' ? 'user' : 'admin' }), 'Role updated'); };
  const del = (u) => { if (!window.confirm(`Permanently delete ${u.name} (@${u.username}) and ALL their data? This cannot be undone.`)) return; act(() => api.delete(`/admin/users/${u._id}`), 'User deleted'); };

  return (
    <div>
      <div className="page-head"><div><h1>Users</h1><p className="muted">{res ? `${res.total} account${res.total === 1 ? '' : 's'}` : 'Loading…'}</p></div></div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}
      <div className="card ad-table-card">
        <div className="ad-toolbar">
          <div className="search-box"><Icon name="search" size={16} /><input type="search" placeholder="Search name, username or email" aria-label="Search users" value={q} maxLength={50} onChange={(e) => setQ(e.target.value)} /></div>
          <Dropdown label="Filter by status" value={status} onChange={setStatus} options={[{ value: '', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'blocked', label: 'Blocked' }]} />
          <Dropdown label="Filter by role" value={role} onChange={setRole} options={[{ value: '', label: 'All roles' }, { value: 'user', label: 'Members' }, { value: 'admin', label: 'Admins' }]} />
        </div>
        <div className="table-wrap">
          <table className="ad-table">
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th>Activity</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {res?.items.map((u) => {
                const self = u._id === me._id;
                const items = [];
                if (u.role !== 'admin') items.push({ label: u.isBlocked ? 'Unblock user' : 'Block user', tone: 'warn', run: () => block(u) });
                if (u.role === 'admin' && me.isMainAdmin) items.push({ label: 'Remove admin', run: () => toggleRole(u) }); // admin access is given only through Admin Access invitations
                if (u.role !== 'admin') items.push({ label: 'Delete user', tone: 'bad', run: () => del(u) });
                return (
                  <tr key={u._id}>
                    <td><div className="u-cell"><span className="u-av">{u.profilePicture ? <img src={imgUrl(u.profilePicture)} alt="" /> : u.name[0].toUpperCase()}</span><span><b>{u.name}</b><small>@{u.username} · {u.email}</small></span></div></td>
                    <td><span className={`role-chip ${u.role}`}>{u.role === 'admin' ? 'Admin' : 'Member'}</span></td>
                    <td><span className={`state-pill ${u.isBlocked ? 'off' : 'on'}`}><i />{u.isBlocked ? 'Blocked' : 'Active'}</span></td>
                    <td className="muted">{fmtDate(u.createdAt.slice(0, 10), { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                    <td><b>{u.workouts}</b> <small className="muted">workouts done</small> · <b>{u.meals}</b> <small className="muted">meals</small></td>
                    <td className="t-right">{self ? <small className="muted">You</small> : items.length ? <RowMenu items={items} /> : <small className="muted">-</small>}</td>
                  </tr>
                );
              })}
              {res && res.items.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: 'center', padding: '2rem' }}>No users found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {res?.pages > 1 && (
        <div className="pp-pager">
          <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Prev</button>
          <span className="muted">Page {res.page} of {res.pages}</span>
          <button className="btn btn-ghost btn-sm" disabled={page >= res.pages} onClick={() => setPage(page + 1)}>Next ›</button>
        </div>
      )}
    </div>
  );
}
