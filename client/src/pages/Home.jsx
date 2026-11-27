import { useEffect, useRef } from 'react';
import Icon from '../components/Icon';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import usePhoto from '../utils/usePhoto';
import '../home.css';

function Reveal({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { el?.classList.add('in'); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('in'); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

const features = [
  ['workouts', 'Workout tracking', 'Build routines with sets, reps and weights. Organise with categories and tags, and tick them off as you go.'],
  ['nutrition', 'Nutrition tracking', 'Log every meal and see your daily calories and macros against your goal.'],
  ['progress', 'Progress & goals', 'Record weight, measurements and personal bests. Set goals and watch the curve move.'],
  ['analytics', 'Smart analytics', 'Charts for lifting progress, workout frequency, calorie trends and macro split.'],
  ['bell', 'Reminders & alerts', 'Get nudged for workouts, meals and goals. Celebrate when you hit them.'],
  ['download', 'Reports & export', 'Download your progress and nutrition history as PDF or CSV any time.'],
];

const steps = [
  ['01', 'Create your account', 'Sign up in under a minute and set up your profile.'],
  ['02', 'Log your day', 'Add workouts, meals and body stats as you go.'],
  ['03', 'Watch yourself grow', 'Charts and reminders keep you consistent and motivated.'],
];

const perks = ['Responsive on phone, tablet and desktop', 'Light and dark mode', 'PDF & CSV export', 'Your data stays private'];
const week = [40, 65, 30, 80, 55, 90, 70];
const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function HeroMock() {
  const R = 38, C = 2 * Math.PI * R;
  return (
    <div className="mock" aria-hidden="true">
      <div className="mock-card mock-main">
        <div className="mock-top">
          <div><small>Today</small><strong>Good morning, Alex</strong></div>
          <span className="mock-pill">5 day streak</span>
        </div>
        <div className="mock-row">
          <div className="ring">
            <svg viewBox="0 0 100 100">
              <circle cx="50" cy="50" r={R} className="ring-bg" />
              <circle cx="50" cy="50" r={R} className="ring-fg" strokeDasharray={C} strokeDashoffset={C * 0.28} />
            </svg>
            <div><b>1,840</b><small>of 2,200 kcal</small></div>
          </div>
          <div className="macros">
            {[['Protein', 78, 'p'], ['Carbs', 55, 'c'], ['Fat', 40, 'f']].map(([n, v, k]) => (
              <div key={n}><span>{n}</span><i><u className={`m-${k}`} style={{ width: `${v}%` }} /></i></div>
            ))}
          </div>
        </div>
        <div className="mock-chart">
          {week.map((h, i) => <div key={i}><span style={{ height: `${h}%` }} /><small>{days[i]}</small></div>)}
        </div>
      </div>
      <div className="mock-card mock-float f1"><span className="dot ok">✓</span><div><strong>Chest Day</strong><small>5 exercises · completed</small></div></div>
      <div className="mock-card mock-float f2"><span className="dot"><Icon name="check" size={16} /></span><div><strong>Goal reached!</strong><small>Weight target: 72 kg</small></div></div>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();
  const heroPhoto = usePhoto('hero-bg.jpg');
  const cta = user ? { to: '/dashboard', label: 'Go to dashboard' } : { to: '/register', label: 'Start for free' };

  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <Logo light />
          <nav className="lp-links" aria-label="Sections">
            <a href="#features">Features</a><a href="#how">How it works</a><a href="#preview">Preview</a>
          </nav>
          <div className="lp-nav-cta">
            {user ? <Link className="btn btn-primary" to="/dashboard">Dashboard</Link> : (
              <><Link className="btn lp-ghost" to="/login">Login</Link><Link className="btn btn-primary" to="/register">Sign up</Link></>
            )}
          </div>
        </div>
      </header>

      <main id="main">
      <section className={`lp-hero ${heroPhoto ? 'has-bg' : ''}`}>
        <div className="lp-hero-bg" aria-hidden="true" />
        <div className="lp-glow g1" aria-hidden="true" /><div className="lp-glow g2" aria-hidden="true" />
        <div className="lp-wrap lp-hero-in">
          <div className="lp-hero-text">
            <span className="lp-badge"><i /> Your all-in-one fitness companion</span>
            <h1 className="display">Build habits.<br />Track progress.<br /><em>Get stronger.</em></h1>
            <p>Log workouts, count calories and watch your body change — all in one fast, private app that works on every device.</p>
            <div className="lp-cta">
              <Link className="btn btn-primary btn-lg" to={cta.to}>{cta.label} →</Link>
              <a className="btn lp-ghost btn-lg" href="#features">See features</a>
            </div>
            <ul className="lp-checks"><li>Free to use</li><li>No credit card</li><li>Private by design</li></ul>
          </div>
          <HeroMock />
        </div>
      </section>

      <section className="lp-strip" aria-label="Highlights">
        <div className="lp-wrap lp-strip-in">
          {[['6', 'Powerful modules'], ['PDF + CSV', 'One-click export'], ['24/7', 'Reminders & alerts'], ['100%', 'Mobile friendly']].map(([a, b]) => (
            <div key={b}><strong className="display">{a}</strong><span>{b}</span></div>
          ))}
        </div>
      </section>

      <section id="features" className="lp-section">
        <div className="lp-wrap">
          <Reveal className="lp-head"><span className="lp-eyebrow">Features</span><h2 className="display">Everything you need to reach your goals</h2><p>Powerful tools that stay out of your way.</p></Reveal>
          <div className="lp-grid">
            {features.map(([i, t, d], n) => (
              <Reveal key={t} delay={n * 70}><article className="lp-card"><div className="lp-ico" aria-hidden="true"><Icon name={i} size={24} /></div><h3>{t}</h3><p>{d}</p></article></Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="lp-section lp-alt">
        <div className="lp-wrap">
          <Reveal className="lp-head"><span className="lp-eyebrow">How it works</span><h2 className="display">Up and running in three steps</h2></Reveal>
          <div className="lp-steps">
            {steps.map(([n, t, d], i) => (
              <Reveal key={n} delay={i * 100}><div className="lp-step"><span className="display">{n}</span><h3>{t}</h3><p>{d}</p></div></Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="preview" className="lp-section">
        <div className="lp-wrap lp-show">
          <Reveal>
            <span className="lp-eyebrow">One dashboard</span>
            <h2 className="display">See your whole fitness journey at a glance</h2>
            <p className="lp-lead">Recent workouts, today's nutrition and progress charts live together on a personal dashboard made just for you.</p>
            <ul className="lp-perks">{perks.map((p) => <li key={p}>{p}</li>)}</ul>
            <Link className="btn btn-primary btn-lg" to={cta.to}>{cta.label} →</Link>
          </Reveal>
          <Reveal delay={120}>
            <div className="lp-panel" aria-hidden="true">
              <div className="lp-panel-head"><strong>Recent workouts</strong><span>This week</span></div>
              {[['Chest Day', 'Strength', '5 exercises', 'cat-s'], ['Morning Run', 'Cardio', '5.2 km', 'cat-c'], ['Leg Day', 'Strength', '6 exercises', 'cat-s'], ['Yoga Flow', 'Flexibility', '30 min', 'cat-f']].map(([t, c, m, k]) => (
                <div className="lp-wk" key={t}><div><b>{t}</b><small>{m}</small></div><span className={`lp-tag ${k}`}>{c}</span></div>
              ))}
              <div className="lp-bars">{week.map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}</div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="lp-final">
        <Reveal className="lp-wrap lp-final-in">
          <h2 className="display">Ready to start your journey?</h2>
          <p>Create your free account today and log your first workout in minutes.</p>
          <Link className="btn lp-white btn-lg" to={cta.to}>{cta.label} →</Link>
        </Reveal>
      </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-foot-in">
          <div><Logo light /><p>Track workouts, nutrition and progress. Built with the MERN stack.</p></div>
          <div><h3>Product</h3><a href="#features">Features</a><a href="#how">How it works</a><a href="#preview">Preview</a></div>
          <div><h3>Account</h3><Link to="/login">Login</Link><Link to="/register">Sign up</Link></div>
        </div>
        <div className="lp-wrap lp-copy">© {new Date().getFullYear()} FitTrack · MERN Fitness Tracker eProject</div>
      </footer>
    </div>
  );
}
