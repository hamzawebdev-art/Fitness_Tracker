// Dates are stored as 'YYYY-MM-DD' strings (the user's local day) to avoid timezone bugs.
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(`${s}T00:00:00Z`));
const addDays = (s, n) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const lastNDays = (end, n) => Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)));
// tz = minutes from JS Date().getTimezoneOffset()
const localDay = (date, tz = 0) => new Date(date.getTime() - tz * 60000).toISOString().slice(0, 10);
const todayUTC = () => new Date().toISOString().slice(0, 10);

module.exports = { isDate, addDays, lastNDays, localDay, todayUTC };
