// Light/dark theme: stored in localStorage and (when logged in) in the user's settings
export const getTheme = () => {
  try { return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
};
export const applyTheme = (t) => {
  const theme = t === 'dark' ? 'dark' : 'light';
  try { localStorage.setItem('theme', theme); } catch { /* ignore */ }
  document.documentElement.dataset.theme = theme;
  window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
};
