import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Contact from './pages/Contact';
import AdminInvite from './pages/AdminInvite';
import AdminAccess from './pages/admin/AdminAccess';
import AdminFoods from './pages/admin/AdminFoods';
import AdminContact from './pages/admin/AdminContact';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Workouts from './pages/Workouts';
import Nutrition from './pages/Nutrition';
import Progress from './pages/Progress';
import Plan from './pages/Plan';
import Analytics from './pages/Analytics';
import Settings from './pages/Settings';
import People from './pages/People';
import PersonProfile from './pages/PersonProfile';
import Notifications from './pages/Notifications';
import Support from './pages/Support';
import AdminLayout from './components/AdminLayout';
import NotFound from './pages/NotFound';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminUsers from './pages/admin/AdminUsers';
import AdminTickets from './pages/admin/AdminTickets';
import AdminAnnouncements from './pages/admin/AdminAnnouncements';
import Profile from './pages/Profile';
import { useAuth } from './context/AuthContext';

const ADMIN_PATHS = { overview: '/admin', users: '/admin/users', tickets: '/admin/tickets', contact: '/admin/contact', announcements: '/admin/announcements', foods: '/admin/foods' };
// an admin page opens only if the account has that section (the server checks it again on every request)
function Perm({ k, main, children }) {
  const { user } = useAuth();
  const perms = user?.permissions || [];
  if (main ? user?.isMainAdmin : perms.includes(k)) return children;
  const first = perms[0];
  return <Navigate to={first ? ADMIN_PATHS[first] : '/dashboard'} replace />;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center-screen">Loading...</div>;
  return user ? <Navigate to="/dashboard" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/admin-invite/:token" element={<AdminInvite />} />
      <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />

      <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/workouts" element={<Workouts />} />
        <Route path="/nutrition" element={<Nutrition />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/plan" element={<Plan />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/people" element={<People />} />
        <Route path="/people/:username" element={<PersonProfile />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/support" element={<Support />} />
      </Route>

      <Route path="/admin" element={<ProtectedRoute role="admin"><AdminLayout /></ProtectedRoute>}>
        <Route index element={<Perm k="overview"><AdminDashboard /></Perm>} />
        <Route path="users" element={<Perm k="users"><AdminUsers /></Perm>} />
        <Route path="tickets" element={<Perm k="tickets"><AdminTickets /></Perm>} />
        <Route path="contact" element={<Perm k="contact"><AdminContact /></Perm>} />
        <Route path="announcements" element={<Perm k="announcements"><AdminAnnouncements /></Perm>} />
        <Route path="foods" element={<Perm k="foods"><AdminFoods /></Perm>} />
        <Route path="access" element={<Perm main><AdminAccess /></Perm>} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
