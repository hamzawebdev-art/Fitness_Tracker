// Simple confirmation shown after a successful sign up
export default function SignupSuccess({ onContinue }) {
  return (
    <div className="su-overlay" role="dialog" aria-modal="true" aria-labelledby="su-title">
      <div className="su-card">
        <div className="su-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </div>
        <h2 id="su-title">Account created</h2>
        <p>Your account has been created successfully. Please log in to continue.</p>
        <button className="au-btn" onClick={onContinue} autoFocus>Go to login</button>
        <small>You will be redirected automatically.</small>
      </div>
    </div>
  );
}
