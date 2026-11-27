import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import AuthShell from '../components/AuthShell';
import AuthField from '../components/AuthField';
import SignupSuccess from '../components/SignupSuccess';

const strength = (p) => {
  let s = 0;
  if (p.length >= 6) s++;
  if (p.length >= 10) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return s;
};
const LABELS = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'];

export default function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', username: '', email: '', password: '', confirm: '' });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const goLogin = () => {
    clearTimeout(timer.current);
    nav('/login', { replace: true, state: { justRegistered: true, identifier: f.username || f.email } });
  };

  const pick = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setErr('Profile picture must be under 2 MB');
    setErr(''); setFile(file); setPreview(URL.createObjectURL(file));
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (f.password.length < 6) return setErr('Password must be at least 6 characters');
    if (f.password !== f.confirm) return setErr('Passwords do not match');
    if (!consent) return setErr('Please accept the privacy policy');

    const fd = new FormData();
    ['name', 'username', 'email', 'password'].forEach((k) => fd.append(k, f[k]));
    fd.append('consent', 'true');
    if (file) fd.append('profilePicture', file);

    setBusy(true);
    try {
      await register(fd);            // account is created, but the user is NOT logged in
      setDone(true);
      timer.current = setTimeout(goLogin, 3000);
    } catch (e2) { setErr(errMsg(e2)); }
    finally { setBusy(false); }
  };

  const sc = strength(f.password);

  return (
    <AuthShell>
      <form className="au-form" onSubmit={submit}>
        <h1>Join the squad</h1>
        <p className="au-sub">Create your free account in 30 seconds.</p>
        {err && <div className="au-alert bad" role="alert">{err}</div>}

        <div className="au-avatar">
          <div className="au-avatar-img">{preview ? <img src={preview} alt="Preview" /> : <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>}</div>
          <label className="au-upload">{preview ? 'Change picture' : 'Upload picture'}
            <input type="file" accept="image/*" hidden onChange={pick} />
          </label>
          <small>Optional · max 2 MB</small>
        </div>

        <div className="au-row">
          <AuthField label="Full name" value={f.name} onChange={set('name')} placeholder="Your full name" required />
          <AuthField label="Username" value={f.username} onChange={set('username')} minLength={3} pattern="[A-Za-z0-9_.]+" title="Letters, numbers, _ and . only" placeholder="Choose a username" required />
        </div>
        <AuthField label="Email" type="email" value={f.email} onChange={set('email')} placeholder="you@example.com" required />
        <div className="au-row">
          <AuthField label="Password" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" placeholder="Min 6 chars" required />
          <AuthField label="Confirm password" type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" placeholder="Repeat it" required />
        </div>

        {f.password && (
          <div className={`au-meter s${sc}`} aria-live="polite">
            <div><span /><span /><span /><span /></div>
            <small>{LABELS[sc]}</small>
          </div>
        )}

        <label className="au-check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>I agree to the privacy policy and consent to my data being stored and processed to provide this service.</span>
        </label>

        <button className="au-btn" disabled={busy}>{busy ? 'Creating...' : 'Create account'}</button>
        <p className="au-switch">Already have an account? <Link to="/login">Login</Link></p>
      </form>

      {done && <SignupSuccess onContinue={goLogin} />}
    </AuthShell>
  );
}
