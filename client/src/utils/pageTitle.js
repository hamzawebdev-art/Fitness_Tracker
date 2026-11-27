import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const TITLES = {
  dashboard: 'Dashboard', workouts: 'Workouts', nutrition: 'Nutrition', progress: 'Progress', analytics: 'Analytics',
  plan: 'My Plan', people: 'People', profile: 'Profile', settings: 'Settings', notifications: 'Notifications', support: 'Support',
  admin: 'Admin', users: 'Users', tickets: 'Support tickets', announcements: 'Announcements',
};

// sets the browser tab title per page, e.g. "Workouts · FitTrack" (also read out by screen readers on navigation)
export function usePageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const parts = pathname.split('/').filter(Boolean);
    const last = parts[0] === 'people' && parts[1] ? `@${parts[1]}` : TITLES[parts[parts.length - 1]] || TITLES[parts[0]] || '';
    document.title = last ? `${last} · FitTrack` : 'FitTrack - Fitness Tracker';
  }, [pathname]);
}
