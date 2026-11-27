// Circular progress (calories vs goal)
export default function Ring({ value = 0, max = 1, size = 150, label, sub }) {
  const R = 44, C = 2 * Math.PI * R;
  const pct = max > 0 ? Math.min(value / max, 1) : 0;
  const over = max > 0 && value > max;
  return (
    <div className="rg" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${Math.round(value)} of ${Math.round(max)}`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={R} className="rg-bg" />
        <circle cx="50" cy="50" r={R} className={`rg-fg ${over ? 'over' : ''}`} strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
      </svg>
      <div className="rg-text"><b>{label}</b><small>{sub}</small></div>
    </div>
  );
}
