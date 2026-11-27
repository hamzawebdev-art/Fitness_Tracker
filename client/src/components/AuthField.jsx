import { useId, useState } from 'react';

// Simple labelled input (password fields get a Show/Hide toggle)
export default function AuthField({ label, type = 'text', ...rest }) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  return (
    <div className="au-field">
      <label className="au-label" htmlFor={id}>{label}</label>
      <div className={`au-input ${isPw ? 'pw' : ''}`}>
        <input id={id} type={isPw && show ? 'text' : type} {...rest} />
        {isPw && (
          <button type="button" className="au-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
    </div>
  );
}
