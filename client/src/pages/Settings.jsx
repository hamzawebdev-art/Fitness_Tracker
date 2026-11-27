import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import Toggle from '../components/Toggle';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { applyTheme } from '../utils/theme';
import { soundOn, setSoundOn, playChime } from '../utils/sound';
import { downloadFile } from '../utils/download';

const DEFAULT_N = { workoutReminder: true, mealReminder: true, goalAlerts: true, weeklySummary: true, reminderTime: '18:00' };
const MENU = [['appearance', 'Appearance'], ['units', 'Units'], ['notifications', 'Notifications'], ['privacy', 'Privacy & security'], ['data', 'Your data'], ['delete', 'Delete account']];
const TOGGLES = [
  ['workoutReminder', 'Workout reminders', 'Remind me about workouts planned for today'],
  ['mealReminder', 'Meal logging reminders', 'Remind me to log my meals'],
  ['goalAlerts', 'Goal alerts', 'Tell me when I reach or miss a goal'],
  ['weeklySummary', 'Weekly summary', 'A short summary of my week'],
];

export default function Settings() {
  const { user, setUser, logout } = useAuth();
  const nav = useNavigate();
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [n, setN] = useState({ ...DEFAULT_N, ...(user.settings?.notifications || {}) });
  const [theme, setThemeState] = useState(user.settings?.theme || 'light');
  const units = { weight: user.settings?.units?.weight || 'kg', length: user.settings?.units?.length || 'cm' };
  const pickUnits = async (u) => {
    try { const r = await api.put('/users/settings', { units: u }); setUser(r.data.user); flash('success', 'Units updated'); } catch (e) { flash('error', errMsg(e)); }
  };
  const [snd, setSnd] = useState(soundOn());
  const [pub, setPub] = useState(user.isPublic ?? true);
  const [del, setDel] = useState({ open: false, password: '', busy: false });
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState('appearance');
  const goTo = (id) => { setActive(id); document.getElementById(`st-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  useEffect(() => {
    const io = new IntersectionObserver((es) => { const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (v) setActive(v.target.id.replace('st-', '')); }, { rootMargin: '-90px 0px -60% 0px' });
    MENU.forEach(([id]) => { const el = document.getElementById(`st-${id}`); if (el) io.observe(el); });
    return () => io.disconnect();
  }, []);
  const flash = (type, text) => { setMsg({ type, text }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const pickTheme = async (t) => {
    setThemeState(t); applyTheme(t);
    try { const r = await api.put('/users/settings', { theme: t }); setUser(r.data.user); } catch (e) { flash('error', errMsg(e)); }
  };
  const saveNotifications = async () => {
    setBusy(true);
    try { const r = await api.put('/users/settings', { notifications: n }); setUser(r.data.user); flash('success', 'Notification preferences saved'); }
    catch (e) { flash('error', errMsg(e)); }
    setBusy(false);
  };
  const togglePublic = async (v) => {
    setPub(v);
    try { const r = await api.put('/users/profile', { isPublic: v }); setUser(r.data.user); flash('success', v ? 'Your profile is now public' : 'Your profile is now private'); }
    catch (e) { setPub(!v); flash('error', errMsg(e)); }
  };
  const myData = async () => { try { await downloadFile('/export/my-data', {}, 'my-fitness-data.json'); } catch (e) { flash('error', e.message); } };
  const deleteAccount = async (e) => {
    e.preventDefault(); setDel((d) => ({ ...d, busy: true }));
    try { await api.delete('/users/me', { data: { password: del.password } }); logout(); nav('/'); }
    catch (er) { flash('error', errMsg(er)); setDel((d) => ({ ...d, busy: false })); }
  };

  return (
    <div className="settings">
      <div className="page-head"><div><h1>Settings</h1><p className="muted">Manage how FitTrack looks and behaves for you</p></div></div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}

      <div className="st-layout">
        <nav className="card st-menu" aria-label="Settings sections">
          {MENU.map(([id, label]) => (
            <button key={id} className={active === id ? 'on' : ''} aria-current={active === id ? 'true' : undefined} onClick={() => goTo(id)}>{label}</button>
          ))}
        </nav>

        <div className="st-panels">
          <section className="card" id="st-appearance">
            <h2>Appearance</h2><p className="muted small">Choose a theme for this account.</p>
            <div className="theme-tiles" role="radiogroup" aria-label="Theme">
              {['light', 'dark'].map((t) => (
                <button key={t} role="radio" aria-checked={theme === t} className={`theme-tile ${t} ${theme === t ? 'on' : ''}`} onClick={() => pickTheme(t)}>
                  <span className="tt-preview"><i /><u><em /></u></span>
                  <span className="tt-name">{t === 'light' ? 'Light' : 'Dark'}{theme === t && <Icon name="check" size={16} stroke={2.4} />}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card" id="st-units">
            <h2>Units of measurement</h2>
            <p className="muted small">Weights and body measurements are shown and entered in these units. Your data is stored safely and converted automatically.</p>
            <div className="set-row"><span><b>Weight</b><small>Body weight and weights lifted</small></span>
              <div className="seg" role="radiogroup" aria-label="Weight unit">
                {['kg', 'lb'].map((u) => <button key={u} role="radio" aria-checked={units.weight === u} className={units.weight === u ? 'on' : ''} onClick={() => pickUnits({ weight: u })}>{u}</button>)}
              </div></div>
            <div className="set-row"><span><b>Height &amp; measurements</b><small>Height, chest, waist and so on</small></span>
              <div className="seg" role="radiogroup" aria-label="Length unit">
                {['cm', 'in'].map((u) => <button key={u} role="radio" aria-checked={units.length === u} className={units.length === u ? 'on' : ''} onClick={() => pickUnits({ length: u })}>{u === 'in' ? 'inches' : 'cm'}</button>)}
              </div></div>
          </section>

          <section className="card" id="st-notifications">
            <h2>Notifications</h2>
            <p className="muted small">Choose what you want to be reminded about. Reminders appear under the bell at your reminder time.</p>
            {TOGGLES.map(([k, t, d]) => (
              <div className="set-row" key={k}>
                <span><b>{t}</b><small>{d}</small></span>
                <Toggle checked={!!n[k]} onChange={(v) => setN({ ...n, [k]: v })} label={t} />
              </div>
            ))}
            <div className="set-row">
              <span><b>Notification sound</b><small>Play a chime when a new notification arrives (this device only)</small></span>
              <Toggle checked={snd} label="Notification sound" onChange={(v) => { setSnd(v); setSoundOn(v); if (v) playChime(); }} />
            </div>
            <label className="set-row">
              <span><b>Reminder time</b><small>When daily reminders should appear</small></span>
              <input className="time-in" type="time" value={n.reminderTime} onChange={(e) => setN({ ...n, reminderTime: e.target.value })} required />
            </label>
            <div className="pf-actions"><button className="btn btn-primary" disabled={busy} onClick={saveNotifications}>Save preferences</button></div>
          </section>

          <section className="card" id="st-privacy">
            <h2>Privacy &amp; security</h2>
            <div className="set-row">
              <span><b>Public profile</b><small>Other members can find you in People and see your workout activity (never meals or weight)</small></span>
              <Toggle checked={pub} onChange={togglePublic} label="Public profile" />
            </div>
            <p className="small muted" style={{ margin: '.6rem 0 0' }}>To change your password, go to <Link to="/profile">Profile</Link>.</p>
          </section>

          <section className="card" id="st-data">
            <h2>Your data</h2>
            <p className="muted small">Download everything we store about you (profile, workouts, meals and progress) as a JSON file.</p>
            <button className="btn btn-ghost" onClick={myData}><Icon name="download" size={16} /> Download my data</button>
          </section>

          <section className="card danger-zone" id="st-delete">
            <div className="sec-head"><div className="ico dz"><Icon name="trash" size={19} /></div><div><h2>Delete account</h2><p className="muted small">Permanently deletes your account and all your workouts, meals and progress. This cannot be undone.</p></div></div>
            {!del.open ? (
              <button className="btn btn-ghost danger" onClick={() => setDel({ ...del, open: true })}>Delete my account…</button>
            ) : (
              <form onSubmit={deleteAccount}>
                <label className="field">Enter your password to confirm
                  <input type="password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} required autoComplete="current-password" />
                </label>
                <div className="an-export">
                  <button className="btn btn-primary" style={{ background: 'var(--danger)', boxShadow: 'none' }} disabled={del.busy}>{del.busy ? 'Deleting…' : 'Yes, delete everything'}</button>
                  <button type="button" className="btn btn-ghost" onClick={() => setDel({ open: false, password: '', busy: false })}>Cancel</button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
