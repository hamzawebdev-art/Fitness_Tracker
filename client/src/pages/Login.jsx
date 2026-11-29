import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/client';
import AuthShell from '../components/AuthShell';
import AuthField from '../components/AuthField';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const { state } = useLocation();
  const justRegistered = !!state?.justRegistered;
  const [identifier, setIdentifier] = useState(state?.identifier || '');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { const u = await login(identifier, password); nav(u?.role === 'admin' ? '/admin' : '/dashboard'); }
    catch (e2) { setErr(errMsg(e2)); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <form className="au-form" onSubmit={submit}>
        <h1>Welcome back</h1>
        <p className="au-sub">Login to your account to continue.</p>

        {justRegistered && <div className="au-alert ok" role="status">Account created. Please log in with your new account.</div>}
        {err && (
          <div className="au-alert bad" role="alert">
            {err}
            {/blocked/i.test(err) && <> <Link to={`/contact?reason=blocked${identifier && !identifier.includes('@') ? `&username=${encodeURIComponent(identifier.trim())}` : ''}`}>Contact support</Link></>}
          </div>
        )}

        <AuthField label="Username or email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" placeholder="you@example.com" required autoFocus={!identifier} />
        <AuthField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="Your password" required autoFocus={!!identifier} />

        <button className="au-btn" disabled={busy}>{busy ? 'Logging in...' : 'Login'}</button>
        <p className="au-switch">New here? <Link to="/register">Create an account</Link> · <Link to="/contact">Need help?</Link></p>
      </form>
    </AuthShell>
  );
}
