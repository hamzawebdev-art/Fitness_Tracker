import { useEffect, useState } from 'react';
import Dropdown from '../components/Dropdown';
import Icon from '../components/Icon';
import Toggle from '../components/Toggle';
import { useUnits } from '../utils/units';
import api, { errMsg, imgUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { todayStr } from '../utils/date';

export default function Profile() {
  const { user, setUser } = useAuth();
  const U = useUnits();
  const [f, setF] = useState({
    name: user.name || '', email: user.email || '', bio: user.bio || '', age: user.age || '',
    gender: user.gender || '', height: user.height ? U.fromCm(user.height) : '', weight: user.weight ? U.fromKg(user.weight) : '', isPublic: user.isPublic ?? true,
  });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });
  const [stats, setStats] = useState({ workouts: '–', followers: '–', following: '–', streak: '–' });

  useEffect(() => {
    Promise.allSettled([
      api.get('/dashboard', { params: { date: todayStr(), tz: new Date().getTimezoneOffset() } }),
      api.get('/people/me/followers'), api.get('/people/me/following'),
    ]).then(([d, fo, fi]) => setStats({
      workouts: d.status === 'fulfilled' ? d.value.data.workouts.completedAll ?? d.value.data.workouts.completed : '–',
      streak: d.status === 'fulfilled' ? d.value.data.streak : '–',
      followers: fo.status === 'fulfilled' ? fo.value.data.items.length : '–',
      following: fi.status === 'fulfilled' ? fi.value.data.items.length : '–',
    }));
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const pick = (e) => {
    const x = e.target.files[0];
    if (!x) return;
    if (x.size > 2 * 1024 * 1024) return setMsg({ type: 'error', text: 'Picture must be under 2 MB' });
    setFile(x); setPreview(URL.createObjectURL(x));
  };

  const save = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries({ ...f, height: U.toCm(f.height), weight: U.toKg(f.weight) }).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append('profilePicture', file);
    try {
      const { data } = await api.put('/users/profile', fd);
      setUser(data.user); setFile(null);
      setMsg({ type: 'success', text: 'Profile updated' });
    } catch (e2) { setMsg({ type: 'error', text: errMsg(e2) }); }
  };

  const changePw = async (e) => {
    e.preventDefault();
    try {
      await api.put('/users/password', pw);
      setPw({ currentPassword: '', newPassword: '' });
      setPwMsg({ type: 'success', text: 'Password changed' });
    } catch (e2) { setPwMsg({ type: 'error', text: errMsg(e2) }); }
  };

  const pic = preview || imgUrl(user.profilePicture);

  return (
    <>
      <div className="page-head"><div><h1>My profile</h1><p className="muted">Your details, goals and password</p></div></div>

      <div className="pf-grid">
        <aside className="card pf-card">
          <div className="avatar-lg pf-avatar">{pic ? <img src={pic} alt="Profile" /> : user.name[0].toUpperCase()}</div>
          <h2>{user.name}</h2>
          <p className="muted small">@{user.username} · Member since {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</p>
          <div className="pf-chips">
            <span className="chip"><Icon name="flame" size={14} /> {stats.streak} day streak</span>
            <span className="chip">{user.isPublic ? 'Public' : 'Private'}</span>
            {user.role === 'admin' && <span className="chip">Admin</span>}
          </div>
          {user.bio && <p className="pf-bio">{user.bio}</p>}
          <div className="pf-stats">
            <div><b>{stats.workouts}</b><span>Workouts</span></div>
            <div><b>{stats.followers}</b><span>Followers</span></div>
            <div><b>{stats.following}</b><span>Following</span></div>
          </div>
          <label className="btn btn-ghost pf-photo"><Icon name="camera" size={16} /> Change photo
            <input type="file" accept="image/*" hidden onChange={pick} />
          </label>
          {file && <p className="muted small">New photo selected. Press Save changes.</p>}
        </aside>

        <div className="pf-main">
          <form className="card" onSubmit={save} id="pf-form">
            <div className="sec-head"><div className="ico"><Icon name="profile" size={19} /></div><div><h2>Personal details</h2><p className="muted small">Your name and contact</p></div></div>
            {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}
            <div className="grid-2">
              <label className="field">Full name<input value={f.name} onChange={set('name')} required /></label>
              <label className="field">Email<input type="email" value={f.email} onChange={set('email')} required /></label>
              <label className="field">Age<input type="number" min="5" max="120" value={f.age} onChange={set('age')} /></label>
              <div className="field"><span>Gender</span>
                <Dropdown label="Gender" value={f.gender} onChange={(v) => setF({ ...f, gender: v })}
                  options={[{ value: '', label: 'Prefer not to say' }, { value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'other', label: 'Other' }]} />
              </div>
            </div>
            <label className="field">Bio<textarea rows="2" maxLength="300" value={f.bio} onChange={set('bio')} placeholder="A line about you (optional)" /></label>

            <div className="sec-head sec-gap"><div className="ico"><Icon name="plan" size={19} /></div><div><h2>Body</h2><p className="muted small">Used for your plan and charts</p></div></div>
            <div className="grid-2">
              <label className="field">Height ({U.l})<input type="number" min="0" step="0.1" value={f.height} onChange={set('height')} /></label>
              <label className="field">Weight ({U.w})<input type="number" min="0" step="0.1" value={f.weight} onChange={set('weight')} /></label>
            </div>

            <div className="set-row">
              <span><b>Public profile</b><small>Other members can find and follow you</small></span>
              <Toggle checked={f.isPublic} onChange={(v) => setF({ ...f, isPublic: v })} label="Public profile" />
            </div>
            <div className="pf-actions"><button className="btn btn-primary">Save changes</button></div>
          </form>

          <form className="card" onSubmit={changePw}>
            <div className="sec-head"><div className="ico"><Icon name="lock" size={19} /></div><div><h2>Change password</h2><p className="muted small">Use at least 6 characters</p></div></div>
            {pwMsg.text && <div className={`alert alert-${pwMsg.type}`} role="status">{pwMsg.text}</div>}
            <div className="grid-2">
              <label className="field">Current password
                <input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
              </label>
              <label className="field">New password
                <input type="password" minLength={6} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
              </label>
            </div>
            <div className="pf-actions"><button className="btn btn-primary">Update password</button></div>
          </form>
        </div>
      </div>
    </>
  );
}
