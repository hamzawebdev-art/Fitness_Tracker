import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import AuthShell from '../components/AuthShell';
import AuthField from '../components/AuthField';

const REASONS = [
  ['blocked', 'My account is blocked'],
  ['account', 'Account problem'],
  ['other', 'Something else'],
];

export default function Contact() {
  const [params] = useSearchParams();
  const r0 = params.get('reason');
  const [f, setF] = useState({
    name: '', username: params.get('username') || '', email: '',
    reason: REASONS.some(([k]) => k === r0) ? r0 : 'blocked', message: '', website: '',
  });
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const r = await api.post('/contact', { ...f, username: f.username.trim().replace(/^@/, '') }); setDone(r.data.message); }
    catch (e2) { setErr(errMsg(e2)); }
    finally { setBusy(false); }
  };

  if (done) return (
    <AuthShell>
      <div className="au-form">
        <h1>Message sent</h1>
        <div className="au-alert ok" role="status">{done}</div>
        <p className="au-sub">An admin will review your message. Please check back and try logging in again later.</p>
        <Link to="/login" className="au-btn" style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}>Back to login</Link>
      </div>
    </AuthShell>
  );

  return (
    <AuthShell>
      <form className="au-form" onSubmit={submit}>
        <h1>Contact support</h1>
        <p className="au-sub">Tell us what happened and an admin will get back to you. No login needed.</p>
        {err && <div className="au-alert bad" role="alert">{err}</div>}

        <AuthField label="Your name" value={f.name} onChange={set('name')} maxLength={60} required autoComplete="name" placeholder="Your full name" />
        <AuthField label="Username (if you have an account)" value={f.username} onChange={set('username')} maxLength={31} autoComplete="username" placeholder="e.g. sheikh_hadi" />
        <AuthField label="Email" type="email" value={f.email} onChange={set('email')} required autoComplete="email" placeholder="you@example.com" />

        <div className="au-field">
          <label className="au-label" htmlFor="ct-reason">Reason</label>
          <div className="au-input">
            <select id="ct-reason" className="au-select" value={f.reason} onChange={set('reason')}>
              {REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
        <div className="au-field">
          <label className="au-label" htmlFor="ct-msg">Message</label>
          <div className="au-input">
            <textarea id="ct-msg" className="au-text" rows={5} minLength={10} maxLength={1000} required value={f.message} onChange={set('message')} placeholder="Explain your problem (at least 10 characters)" />
          </div>
          <small className="au-count">{f.message.length}/1000</small>
        </div>

        {/* honeypot: hidden from people, bots fill it */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />

        <button className="au-btn" disabled={busy}>{busy ? 'Sending...' : 'Send message'}</button>
        <p className="au-switch"><Link to="/login">Back to login</Link></p>
      </form>
    </AuthShell>
  );
}
