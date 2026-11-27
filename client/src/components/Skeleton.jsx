// Grey shimmering placeholders shown while a page loads.
export default function Skeleton({ cards = 4 }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="sk sk-hero" />
      <div className="stats4">{Array.from({ length: cards }).map((_, i) => <div key={i} className="sk sk-card" />)}</div>
      <div className="dash-grid"><div className="sk sk-chart" /><div className="sk sk-chart" /></div>
    </div>
  );
}
