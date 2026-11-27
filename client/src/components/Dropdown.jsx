import { useEffect, useRef, useState } from 'react';

// Custom dropdown (replaces the browser's blue select list). Keyboard: Enter/Space/arrows, Esc to close.
export default function Dropdown({ value, onChange, options, label, className = '' }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const sel = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const openList = () => { setHi(Math.max(options.findIndex((o) => o.value === value), 0)); setOpen(true); };
  const pick = (o) => { onChange(o.value); setOpen(false); };
  const onKey = (e) => {
    if (!open) { if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); openList(); } return; }
    if (e.key === 'Escape') { setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi((hi + 1) % options.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((hi - 1 + options.length) % options.length); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(options[hi]); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div className={`dd ${className}`} ref={box}>
      <button type="button" className="dd-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? setOpen(false) : openList())} onKeyDown={onKey}>
        <span>{sel?.label}</span><i aria-hidden="true">▾</i>
      </button>
      {open && (
        <ul className="dd-list" role="listbox" aria-label={label}>
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} className={`${i === hi ? 'hi' : ''} ${o.value === value ? 'sel' : ''}`}
              onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(o); }}>
              {o.label}{o.value === value && <b aria-hidden="true">✓</b>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
