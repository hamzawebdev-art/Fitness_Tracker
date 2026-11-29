import Icon from './Icon';
import AdminPhoto from './AdminPhoto';
import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getTheme, applyTheme } from '../utils/theme';
import Logo from './Logo';
import { usePageTitle } from '../utils/pageTitle';

const links = [
  { to: '/admin', label: 'Overview', icon: 'analytics', end: true },
  { to: '/admin/users', label: 'Users', icon: 'people' },
  { to: '/admin/tickets', label: 'Tickets', icon: 'ticket' },
  { to: '/admin/contact', label: 'Contact Support', icon: 'mail', badge: true },
  { to: '/admin/announcements', label: 'Announcements', icon: 'megaphone' },
];

// Separate admin panel: its own sidebar and header, none of the member pages
export default function AdminLayout() {
  const { user, logout } = useAuth();
  usePageTitle();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [newCount, setNewCount] = useState(0);
  useEffect(() => {
    const load = () => api.get('/admin/contact', { params: { limit: 1 } }).then((r) => setNewCount(r.data.newCount || 0)).catch(() => {});
    load(); const t = setInterval(load, 60000); window.addEventListener('contactchange', load);
    return () => { clearInterval(t); window.removeEventListener('contactchange', load); };
  }, []);
  const [theme, setTheme] = useState(getTheme());
  useEffect(() => { applyTheme(getTheme()); const on = (e) => setTheme(e.detail); window.addEventListener('themechange', on); return () => window.removeEventListener('themechange', on); }, []);

  return (
    <div className="app-shell admin-shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="topbar">
        <button className="icon-btn menu-btn" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="menu" size={20} /></button>
        <Logo to="/admin" />
        <span className="admin-pill">Admin panel</span>
        <div className="topbar-right">
          <button className="icon-btn" aria-label="Toggle dark mode" onClick={() => applyTheme(theme === 'light' ? 'dark' : 'light')}><Icon name={theme === 'light' ? 'moon' : 'sun'} size={18} /></button>
          <AdminPhoto />
        </div>
      </header>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <nav aria-label="Admin navigation">
          <div className="nav-label">Manage</div>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} onClick={() => setOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon name={l.icon} size={19} /> {l.label}{l.badge && newCount > 0 && <span className="nav-badge" aria-label={`${newCount} new`}>{newCount}</span>}
            </NavLink>
          ))}
        </nav>
        <button className="btn btn-ghost logout" onClick={() => { logout(); nav('/'); }}><Icon name="logout" size={18} /> Logout</button>
      </aside>
      {open && <div className="backdrop" onClick={() => setOpen(false)} />}
      <main className="content" id="main" tabIndex={-1}><Outlet /></main>
    </div>
  );
}
