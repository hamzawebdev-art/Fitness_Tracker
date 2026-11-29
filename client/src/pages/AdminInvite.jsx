import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import '../adminaccess.css';

// Public page opened from the invitation e-mail. The background is blurred until the e-mail is verified with an OTP.
export default function AdminInvite() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);       // { status, name, email }
  const [bad, setBad] = useState('');
  const [step, setStep] = useState('intro');    // intro | otp | done
  const [otp, setOtp] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const inp = useRef(null);

  useEffect(() => {
    api.get(`/admin-invite/${token}`)
      .then((r) => { setInfo(r.data); if (r.data.status === 'verified') setStep('done'); })
      .catch((e) => setBad(errMsg(e)));
  }, [token]);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { if (step === 'otp') inp.current?.focus(); }, [step]);

  const send = async () => {
    setBusy(true); setMsg({ type: '', text: '' });
    try { const r = await api.post(`/admin-invite/${token}/send-otp`); setStep('otp'); setWait(r.data.cooldown || 60); setMsg({ type: 'ok', text: r.data.message }); }
    catch (e) { setMsg({ type: 'bad', text: errMsg(e) }); }
    setBusy(false);
  };
  const verify = async (e) => {
    e.preventDefault(); setBusy(true); setMsg({ type: '', text: '' });
    try { await api.post(`/admin-invite/${token}/verify-otp`, { otp }); setStep('done'); }
    catch (er) { setMsg({ type: 'bad', text: errMsg(er) }); }
    setBusy(false);
  };

  return (
    <div className="iv-page">
      {/* decorative app shell behind the card, blurred */}
      <div className={`iv-bg ${step === 'done' ? 'clear' : ''}`} aria-hidden="true">
        <div className="iv-bg-bar" />
        <div className="iv-bg-grid">{[...Array(6)].map((_, i) => <span key={i} />)}</div>
      </div>
      <main className="iv-card" role="main">
        <Logo />
        {!info && !bad && <p className="muted" style={{ marginTop: '1.2rem' }}>Checking your invitation…</p>}
        {bad && (<>
          <div className="iv-ico bad"><Icon name="x" size={26} /></div>
          <h1>Invitation not valid</h1><p className="muted">{bad}</p>
          <Link to="/login" className="iv-btn ghost">Go to login</Link>
        </>)}

        {info && step === 'intro' && (<>
          <div className="iv-ico"><Icon name="shield" size={26} /></div>
          <h1>Admin invitation</h1>
          <p className="muted">Hello <b>{info.name}</b>. The Main Admin invited you to become an admin of FitTrack. First we need to verify your registered email.</p>
          <p className="iv-mail">{info.email}</p>
          {msg.text && <div className={`iv-alert ${msg.type}`} role="alert">{msg.text}</div>}
          <button className="iv-btn" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send OTP'}</button>
        </>)}

        {info && step === 'otp' && (
          <form onSubmit={verify}>
            <div className="iv-ico"><Icon name="lock" size={26} /></div>
            <h1>Enter the code</h1>
            {msg.text && <div className={`iv-alert ${msg.type}`} role="alert">{msg.text}</div>}
            <label className="sr-only" htmlFor="otp">6-digit code</label>
            <input id="otp" ref={inp} className="iv-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <button className="iv-btn" disabled={busy || otp.length !== 6}>{busy ? 'Checking…' : 'Verify'}</button>
            <button type="button" className="iv-link" onClick={send} disabled={busy || wait > 0}>{wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}</button>
          </form>
        )}

        {info && step === 'done' && (<>
          <div className="iv-ico ok"><Icon name="check" size={26} /></div>
          <h1>Email verified</h1>
          <p className="muted">Your request was sent to the Main Admin. You will get admin access after they confirm it and choose your sections. You will see a notification in your account.</p>
          <Link to="/login" className="iv-btn">Back to login</Link>
        </>)}
      </main>
    </div>
  );
}
