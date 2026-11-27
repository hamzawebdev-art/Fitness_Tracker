// Dates are 'YYYY-MM-DD' strings in the user's local timezone
const pad = (n) => String(n).padStart(2, '0');
export const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => toStr(new Date());
export const addDays = (s, n) => {
  const [y, m, d] = s.split('-').map(Number);
  return toStr(new Date(y, m - 1, d + n));
};
export const fmtDate = (s, opts = { month: 'short', day: 'numeric' }) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
};
export const fmtLong = (s) => fmtDate(s, { weekday: 'long', month: 'long', day: 'numeric' });
