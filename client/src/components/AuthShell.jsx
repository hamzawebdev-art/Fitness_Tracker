import Icon from './Icon';
import Logo from './Logo';
import { Link } from 'react-router-dom';
import '../auth.css';

const points = [
  ['workouts', 'Log workouts in seconds', 'Sets, reps and weights, with history'],
  ['nutrition', 'Track calories and macros', 'Add a food and the quantities fill in themselves'],
  ['check', 'Get a plan built for your goal', 'Weekly schedule and calorie target'],
];

export default function AuthShell({ children }) {
  return (
    <div className="au-page">
      <div className="au-wrap">
        <aside className="au-pv">
          <Logo light />
          <h2>Your fitness,<br />all in one place.</h2>
          <p>Everything you need to train, eat and track smarter.</p>
          {points.map(([icon, t, d]) => (
            <div className="au-mini" key={t}>
              <i aria-hidden="true"><Icon name={icon} size={20} /></i>
              <div><b>{t}</b><small>{d}</small></div>
            </div>
          ))}
        </aside>

        <main className="au-card">
          <div className="au-box">{children}</div>
          <Link to="/" className="au-back">← Back to home</Link>
        </main>
      </div>
    </div>
  );
}
