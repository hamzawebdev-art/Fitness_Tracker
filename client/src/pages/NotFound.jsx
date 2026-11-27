import { Link } from 'react-router-dom';
import { useEffect } from 'react';

export default function NotFound() {
  useEffect(() => { document.title = 'Page not found · FitTrack'; }, []);
  return (
    <main className="nf" id="main">
      <h1>404</h1>
      <h2>Page not found</h2>
      <p>The page you are looking for does not exist or was moved.</p>
      <Link to="/" className="btn btn-primary">Go to home</Link>
    </main>
  );
}
