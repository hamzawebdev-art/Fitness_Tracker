// On/off switch (keyboard and screen-reader friendly).
export default function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      className={`tog ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}><i /></button>
  );
}
