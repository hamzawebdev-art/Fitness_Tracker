import { useEffect, useRef, useState } from 'react';

// Exercise name box. Suggestions appear only while typing and can be ignored - any name is allowed.
export default function ExerciseInput({ value, onChange, suggestions, placeholder = 'Exercise name', label = 'Exercise name' }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const q = value.trim().toLowerCase();
  const list = q.length < 1 ? [] : suggestions.filter((s) => s.toLowerCase().includes(q) && s.toLowerCase() !== q).slice(0, 5);

  useEffect(() => {
    const onDoc = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pick = (s) => { onChange(s); setOpen(false); };
  const onKey = (e) => {
    if (!open || !list.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((hi + 1) % list.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((hi - 1 + list.length) % list.length); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(list[hi]); }
    else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
  };

  return (
    <div className="exi" ref={box}>
      <input aria-label={label} className="ex-name" placeholder={placeholder} value={value} autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
      {open && list.length > 0 && (
        <ul className="exi-list" role="listbox" aria-label="Suggestions">
          {list.map((s, i) => (
            <li key={s} role="option" aria-selected={i === hi} className={i === hi ? 'hi' : ''}
              onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(s); }}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
