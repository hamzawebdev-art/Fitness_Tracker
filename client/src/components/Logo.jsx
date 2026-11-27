import { Link } from 'react-router-dom';

export function LogoMark({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a3d" /><stop offset="1" stopColor="#ff3d00" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#lg)" />
      <g fill="#fff">
        <rect x="9.5" y="14.7" width="13" height="2.6" rx="1.3" />
        <rect x="6.5" y="10.5" width="3.4" height="11" rx="1.4" />
        <rect x="22.1" y="10.5" width="3.4" height="11" rx="1.4" />
        <rect x="3.8" y="13" width="2.2" height="6" rx="1" />
        <rect x="26" y="13" width="2.2" height="6" rx="1" />
      </g>
    </svg>
  );
}

export default function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className={`logo ${light ? 'logo-light' : ''}`} aria-label="FitTrack home">
      <LogoMark />
      <span>Fit<b>Track</b></span>
    </Link>
  );
}
