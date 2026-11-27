import { useEffect, useRef, useState } from 'react';
import api, { errMsg, imgUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';

// Admin header avatar: click to open a small box and upload a new picture (stays inside the admin panel)
export default function AdminPhoto() {
  const { user, setUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const box = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return setMsg({ type: 'error', text: 'Please choose a JPG, PNG, WebP or GIF image' });
    if (file.size > 2 * 1024 * 1024) return setMsg({ type: 'error', text: 'Picture must be under 2 MB' });
    setBusy(true); setMsg(null);
    try {
      const fd = new FormData(); fd.append('profilePicture', file);
      const { data } = await api.put('/users/profile', fd);
      setUser(data.user); setMsg({ type: 'success', text: 'Picture updated' });
    } catch (err) { setMsg({ type: 'error', text: errMsg(err) }); }
    setBusy(false);
  };

  const pic = user.profilePicture ? imgUrl(user.profilePicture) : '';
  return (
    <div className="ap-wrap" ref={box}>
      <button className="avatar-sm ap-btn" title="Change my picture" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        {pic ? <img src={pic} alt="" /> : user.name[0].toUpperCase()}
      </button>
      {open && (
        <div className="ap-pop" role="dialog" aria-label="Change profile picture">
          <div className="ap-big">{pic ? <img src={pic} alt="" /> : user.name[0].toUpperCase()}</div>
          <b>{user.name}</b>
          <small>{user.email}</small>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={pick} />
          <button className="btn" disabled={busy} onClick={() => input.current.click()}><Icon name="plus" size={16} /> {busy ? 'Uploading...' : 'Change photo'}</button>
          {msg && <p className={`ap-msg ${msg.type}`}>{msg.text}</p>}
        </div>
      )}
    </div>
  );
}
