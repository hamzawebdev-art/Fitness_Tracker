import { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { todayStr } from '../utils/date';
import { playChime } from '../utils/sound';
import Icon from './Icon';
import { timeAgo, NOTE_ICON } from '../utils/timeAgo';

const hhmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function NotificationBell() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const box = useRef(null);
  const prev = useRef(null);   // unread count last time we looked (null = first load, stay silent)
  const [ring, setRing] = useState(false);

  const load = useCallback(async (sync) => {
    try {
      if (sync) await api.post('/notifications/sync', { date: todayStr(), time: hhmm(), tz: new Date().getTimezoneOffset() });
      const { data } = await api.get('/notifications', { params: { limit: 8 } });
      if (prev.current !== null && data.unread > prev.current) { playChime(); setRing(true); setTimeout(() => setRing(false), 1200); }
      prev.current = data.unread;
      setItems(data.items); setUnread(data.unread);
    } catch { /* the bell is optional - never break the page */ }
  }, []);

  // reminders are checked when the app opens, every 3 minutes, and when the tab is focused again
  useEffect(() => {
    load(true);
    const t = setInterval(() => load(true), 180000);
    const onFocus = () => load(true);
    const onChange = () => load(false);
    window.addEventListener('focus', onFocus); window.addEventListener('notifchange', onChange);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); window.removeEventListener('notifchange', onChange); };
  }, [load]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) { api.patch(`/notifications/${n._id}/read`).then(() => load(false)).catch(() => {}); }
    if (n.link) nav(n.link);
  };
  const readAll = async () => { await api.post('/notifications/read-all').catch(() => {}); load(false); };

  return (
    <div className="bell" ref={box}>
      <button className={`icon-btn bell-btn${ring ? ' ring' : ''}`} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={() => { setOpen(!open); if (!open) load(false); }}>
        <Icon name="bell" size={19} />{unread > 0 && <span className="bell-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label="Notifications">
          <div className="bell-head"><strong>Notifications</strong>{unread > 0 && <button className="link-btn" onClick={readAll}>Mark all read</button>}</div>
          {items.length === 0 ? <p className="bell-empty">You are all caught up<br /><small>Reminders appear here at your reminder time.</small></p> : (
            <ul>
              {items.map((n) => (
                <li key={n._id}>
                  <button className={`bell-item ${n.read ? '' : 'unread'}`} onClick={() => openItem(n)}>
                    <span className="bell-ico" aria-hidden="true"><Icon name={NOTE_ICON[n.type] || 'bell'} size={17} /></span>
                    <span><b>{n.title}</b>{n.message && <small>{n.message}</small>}<em>{timeAgo(n.createdAt)}</em></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link className="bell-foot" to="/notifications" onClick={() => setOpen(false)}>View all notifications</Link>
        </div>
      )}
    </div>
  );
}
