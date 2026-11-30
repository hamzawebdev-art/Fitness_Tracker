import Icon from './Icon';
import AdminPhoto from './AdminPhoto';
import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getTheme, applyTheme } from '../utils/theme';
import Logo from './Logo';
import { usePageTitle } from '../utils/pageTitle';

const links = [
  { to: '/admin', label: 'Overview', icon: 'analytics', end: true, perm: 'overview' },
  { to: '/admin/users', label: 'Users', icon: 'people', perm: 'users' },
  { to: '/admin/tickets', label: 'Tickets', icon: 'ticket', perm: 'tickets' },
  { to: '/admin/contact', label: 'Contact Support', icon: 'mail', badge: 'contact', perm: 'contact' },
  { to: '/admin/foods', label: 'Food Library', icon: 'nutrition', perm: 'foods' },
  { to: '/admin/announcements', label: 'Announcements', icon: 'megaphone', perm: 'announcements' },
  { to: '/admin/access', label: 'Admin Access', icon: 'shield', badge: 'access', main: true },
];

// Separate admin panel: its own sidebar and header, none of the member pages
export default function AdminLayout() {
  const { user, logout, refreshUser } = useAuth();
  usePageTitle();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({ contact: 0, access: 0 });
  const perms = user?.permissions || [];
  // keep admin rights fresh: if the Main Admin removes this account's access, the next check sends it to the normal dashboard
  useEffect(() => {
    const t = setInterval(refreshUser, 45000); const on = () => refreshUser();
    window.addEventListener('focus', on);
    return () => { clearInterval(t); window.removeEventListener('focus', on); };
  }, [refreshUser]);
  useEffect(() => { refreshUser(); }, [loc.pathname, refreshUser]);
  const canContact = perms.includes('contact'), isMain = !!user?.isMainAdmin;
  useEffect(() => {
    const load = () => {
      if (canContact) api.get('/admin/contact', { params: { limit: 1 } }).then((r) => setCounts((c) => ({ ...c, contact: r.data.newCount || 0 }))).catch(() => {});
      if (isMain) api.get('/admin/access').then((r) => setCounts((c) => ({ ...c, access: r.data.requests.length }))).catch(() => {});
    };
    load(); const t = setInterval(load, 60000); window.addEventListener('contactchange', load); window.addEventListener('accesschange', load);
    return () => { clearInterval(t); window.removeEventListener('contactchange', load); window.removeEventListener('accesschange', load); };
  }, [canContact, isMain]);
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
          {links.filter((l) => (l.main ? isMain : perms.includes(l.perm))).map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} onClick={() => setOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon name={l.icon} size={19} /> {l.label}{l.badge && counts[l.badge] > 0 && <span className="nav-badge" aria-label={`${counts[l.badge]} new`}>{counts[l.badge]}</span>}
            </NavLink>
          ))}
        </nav>
        {!isMain && (<NavLink to="/dashboard" className="nav-link back-link" onClick={() => setOpen(false)}><Icon name="dashboard" size={19} /> Member dashboard</NavLink>)}
        <button className="btn btn-ghost logout" onClick={() => { logout(); nav('/'); }}><Icon name="logout" size={18} /> Logout</button>
      </aside>
      {open && <div className="backdrop" onClick={() => setOpen(false)} />}
      <main className="content" id="main" tabIndex={-1}><Outlet /></main>
    </div>
  );
}
