import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { imgUrl } from '../api/client';
import { getTheme, applyTheme } from '../utils/theme';
import Logo from './Logo';
import Icon from './Icon';
import NotificationBell from './NotificationBell';
import AnnouncementBanner from './AnnouncementBanner';
import CoachChat from './CoachChat';
import { usePageTitle } from '../utils/pageTitle';

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/workouts', label: 'Workouts', icon: 'workouts' },
  { to: '/nutrition', label: 'Nutrition', icon: 'nutrition' },
  { to: '/progress', label: 'Progress', icon: 'progress' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics' },
  { to: '/people', label: 'People', icon: 'people' },
  { to: '/plan', label: 'My Plan', icon: 'plan' },
  { to: '/profile', label: 'Profile', icon: 'profile' },
  { to: '/support', label: 'Support', icon: 'support' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];


export default function Layout() {
  const { user, setUser, logout } = useAuth();
  usePageTitle();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(getTheme());
  const [dataKey, setDataKey] = useState(0); // bumped when the Coach changes data, so the open page reloads it

  // follow theme changes made anywhere (this toggle, Settings page, or login)
  useEffect(() => {
    applyTheme(getTheme());
    const on = (e) => setTheme(e.detail);
    window.addEventListener('themechange', on);
    return () => window.removeEventListener('themechange', on);
  }, []);

  useEffect(() => {
    const on = () => setDataKey((k) => k + 1);
    window.addEventListener('coach:changed', on);
    return () => window.removeEventListener('coach:changed', on);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    api.put('/users/settings', { theme: next }).then((r) => setUser(r.data.user)).catch(() => {});
  };

  const doLogout = () => { logout(); nav('/'); };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="topbar">
        <button className="icon-btn menu-btn" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="menu" size={20} /></button>
        <Logo to="/dashboard" />
        <div className="topbar-right">
          <NotificationBell />
          <button className="icon-btn" aria-label="Toggle dark mode" onClick={toggleTheme}>
            <Icon name={theme === 'light' ? 'moon' : 'sun'} size={18} />
          </button>
          <div className="avatar-sm">
            {user.profilePicture ? <img src={imgUrl(user.profilePicture)} alt="" /> : user.name[0].toUpperCase()}
          </div>
        </div>
      </header>

      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <nav aria-label="Main navigation">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} onClick={() => setOpen(false)}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon name={l.icon} size={19} /> {l.label}
            </NavLink>
          ))}
          {user.role === 'admin' && (
            <NavLink to="/admin" className="nav-link"><Icon name="shield" size={19} /> Admin panel</NavLink>
          )}
        </nav>
        <button className="logout" onClick={doLogout}><Icon name="logout" size={19} /> Logout</button>
      </aside>
      {open && <div className="backdrop" onClick={() => setOpen(false)} />}

      <main className="content" id="main" tabIndex={-1}><AnnouncementBanner /><Outlet key={dataKey} /></main>
      <CoachChat />
    </div>
  );
}
