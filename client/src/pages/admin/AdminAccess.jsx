import { useEffect, useState, useCallback } from 'react';
import api, { errMsg, imgUrl } from '../../api/client';
import Icon from '../../components/Icon';
import '../../adminaccess.css';

const LABEL = { overview: 'Overview', users: 'Users', tickets: 'Tickets', contact: 'Contact Support', announcements: 'Announcements', foods: 'Food Library' };
const bump = () => window.dispatchEvent(new Event('accesschange'));
const when = (d) => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const Av = ({ u }) => <span className="u-av">{u.profilePicture ? <img src={imgUrl(u.profilePicture)} alt="" /> : (u.name || '?')[0].toUpperCase()}</span>;

function Perms({ all, value, onChange }) {
  const toggle = (k) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="pm-list" role="group" aria-label="Sections">
      {all.map((k) => (
        <label key={k} className={`pm-chip ${value.includes(k) ? 'on' : ''}`}>
          <input type="checkbox" checked={value.includes(k)} onChange={() => toggle(k)} /> {LABEL[k]}
        </label>
      ))}
    </div>
  );
}

export default function AdminAccess() {
  const [d, setD] = useState(null); const [msg, setMsg] = useState({ type: '', text: '' }); const [busy, setBusy] = useState('');
  const [q, setQ] = useState(''); const [found, setFound] = useState([]);
  const [pick, setPick] = useState({}); // permissions chosen per request id
  const [edit, setEdit] = useState({}); // permissions being edited per admin id

  const load = useCallback(() => api.get('/admin/access').then((r) => setD(r.data)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(() => api.get('/admin/users', { params: { q: q.trim(), role: 'user', status: 'active', limit: 6 } }).then((r) => setFound(r.data.items)).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [q]);

  const run = async (key, fn, ok) => {
    setBusy(key); setMsg({ type: '', text: '' });
    try { const r = await fn(); setMsg({ type: 'success', text: ok || r?.data?.message || 'Done' }); await load(); bump(); return true; }
    catch (e) { setMsg({ type: 'error', text: errMsg(e) }); return false; }
    finally { setBusy(''); }
  };
  const invite = async (u) => { if (await run(`i${u._id}`, () => api.post('/admin/access/invites', { userId: u._id }))) { setQ(''); setFound([]); } };
  const confirm = (r) => run(r._id, () => api.post(`/admin/access/invites/${r._id}/confirm`, { permissions: pick[r._id] || [] }));
  const close = (r, text) => { if (window.confirm(text)) run(r._id, () => api.post(`/admin/access/invites/${r._id}/reject`), 'Done'); };
  const save = (a) => run(a._id, () => api.patch(`/admin/access/admins/${a._id}`, { permissions: edit[a._id] }), `Permissions updated for ${a.name}`);
  const revoke = (a) => { if (window.confirm(`Remove admin access from ${a.name}? They become a normal user.`)) run(a._id, () => api.delete(`/admin/access/admins/${a._id}`)); };

  return (
    <div>
      <div className="page-head"><div><h1>Admin Access</h1><p className="muted">Invite members, approve requests and choose which sections each admin can open. Only you (Main Admin) can do this.</p></div></div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}

      <section className="card aa-card">
        <h2>Invite a member</h2>
        <p className="muted small">The invitation is emailed to the member's registered address only.</p>
        <div className="search-box"><Icon name="search" size={16} /><input type="search" placeholder="Search a member by name, username or email" aria-label="Search member" value={q} maxLength={50} onChange={(e) => setQ(e.target.value)} /></div>
        {found.map((u) => (
          <div key={u._id} className="aa-row">
            <Av u={u} /><span className="aa-who"><b>{u.name}</b><small>@{u.username} · {u.email}</small></span>
            <button className="btn btn-primary btn-sm" disabled={busy === `i${u._id}`} onClick={() => invite(u)}>{busy === `i${u._id}` ? 'Sending…' : 'Send invitation'}</button>
          </div>
        ))}
        {q.trim().length >= 2 && found.length === 0 && <p className="muted small" style={{ marginTop: '.6rem' }}>No active member found.</p>}
      </section>

      <section className="card aa-card">
        <h2>Requests to confirm {d && d.requests.length > 0 && <span className="nav-badge" style={{ marginLeft: '.4rem' }}>{d.requests.length}</span>}</h2>
        <p className="muted small">These members verified their email with an OTP and are waiting for you.</p>
        {d?.requests.map((r) => {
          const val = pick[r._id] || [];
          return (
            <div key={r._id} className="aa-req">
              <div className="aa-row"><Av u={r.user} /><span className="aa-who"><b>{r.user.name}</b><small>@{r.user.username} · {r.user.email}</small><small>Verified {when(r.verifiedAt)}</small></span></div>
              <Perms all={d.permissions} value={val} onChange={(v) => setPick({ ...pick, [r._id]: v })} />
              <div className="aa-actions">
                <button className="btn btn-primary btn-sm" disabled={busy === r._id || val.length === 0} onClick={() => confirm(r)}>Confirm Admin</button>
                <button className="btn btn-ghost btn-sm" disabled={busy === r._id} onClick={() => close(r, `Reject the request from ${r.user.name}?`)}>Reject</button>
              </div>
            </div>
          );
        })}
        {d && d.requests.length === 0 && <p className="muted small">No requests right now.</p>}
        {d?.pending.length > 0 && (<>
          <h3 className="aa-sub">Invitations sent, not verified yet</h3>
          {d.pending.map((r) => (
            <div key={r._id} className="aa-row"><Av u={r.user} /><span className="aa-who"><b>{r.user.name}</b><small>{r.user.email} · sent {when(r.createdAt)}</small></span>
              <button className="btn btn-ghost btn-sm" disabled={busy === r._id} onClick={() => close(r, `Cancel the invitation for ${r.user.name}?`)}>Cancel</button></div>
          ))}
        </>)}
      </section>

      <section className="card aa-card">
        <h2>Admins you appointed</h2>
        {d?.admins.map((a) => {
          const val = edit[a._id] || a.permissions; const changed = val.slice().sort().join() !== a.permissions.slice().sort().join();
          return (
            <div key={a._id} className="aa-req">
              <div className="aa-row"><Av u={a} /><span className="aa-who"><b>{a.name}</b><small>@{a.username} · {a.email}</small></span>
                <button className="btn btn-ghost btn-sm aa-bad" disabled={busy === a._id} onClick={() => revoke(a)}>Remove admin</button></div>
              <Perms all={d.permissions} value={val} onChange={(v) => setEdit({ ...edit, [a._id]: v })} />
              {changed && <div className="aa-actions"><button className="btn btn-primary btn-sm" disabled={busy === a._id || val.length === 0} onClick={() => save(a)}>Save permissions</button></div>}
            </div>
          );
        })}
        {d && d.admins.length === 0 && <p className="muted small">You have not appointed any admin yet.</p>}
      </section>
    </div>
  );
}
