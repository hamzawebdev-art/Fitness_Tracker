import { useEffect, useState } from 'react';
import Icon from './Icon';
import api from '../api/client';

const KEY = 'dismissedAnnouncements';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

export default function AnnouncementBanner() {
  const [items, setItems] = useState([]);
  const [hidden, setHidden] = useState(read());

  useEffect(() => { api.get('/announcements/active').then((r) => setItems(r.data.items)).catch(() => {}); }, []);
  const dismiss = (id) => {
    const next = [...hidden, id].slice(-50); setHidden(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const shown = items.filter((a) => !hidden.includes(a._id));
  if (!shown.length) return null;
  return (
    <div className="ann-wrap" aria-live="polite">
      {shown.map((a) => (
        <div key={a._id} className={`ann ann-${a.type}`} role="status">
          <span aria-hidden="true"><Icon name={a.type === 'warning' ? 'info' : a.type === 'success' ? 'check' : 'megaphone'} size={18} /></span>
          <span><b>{a.title}</b> - {a.message}</span>
          <button className="icon-btn" aria-label="Dismiss announcement" onClick={() => dismiss(a._id)}><Icon name="x" size={15} /></button>
        </div>
      ))}
    </div>
  );
}
