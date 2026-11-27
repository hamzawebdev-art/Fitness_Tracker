import { Link } from 'react-router-dom';
import Icon from './Icon';

// Friendly empty page: line icon, a line of text and an optional button.
export default function EmptyState({ icon = 'info', title, text, to, action }) {
  return (
    <div className="card empty-state">
      <div className="es-art" aria-hidden="true"><Icon name={icon} size={30} stroke={1.5} /></div>
      <h3>{title}</h3>
      {text && <p className="muted">{text}</p>}
      {to && <Link className="btn btn-primary" to={to}>{action}</Link>}
    </div>
  );
}
