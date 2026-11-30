import { useMemo, useState } from 'react';
import Icon from './Icon';
import { useFoods, FOOD_CATS } from '../utils/foods';

// Browse the built-in food list: search + category chips. Clicking a food adds it to the meal.
export default function FoodPicker({ onPick }) {
  const FOODS = useFoods();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return FOODS.filter((f) => (!cat || f.cat === cat) && (!t || f.name.toLowerCase().includes(t) || (f.alias || []).some((a) => a.includes(t))));
  }, [q, cat, FOODS]);

  return (
    <div className="fp">
      <button type="button" className="fp-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span><Icon name="search" size={15} /> Browse foods <em>({FOODS.length} common foods)</em></span><i aria-hidden="true">{open ? '▴' : '▾'}</i>
      </button>
      {open && (
        <div className="fp-panel">
          <input aria-label="Search foods" placeholder="Search e.g. roti, biryani, banana…" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          <div className="pills" role="group" aria-label="Food category">
            <button type="button" className={!cat ? 'on' : ''} onClick={() => setCat('')}>All</button>
            {FOOD_CATS.map((c) => <button type="button" key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          <ul className="fp-list">
            {list.map((f) => (
              <li key={f.name}>
                <button type="button" onClick={() => onPick(f)}>
                  <span>{f.name}</span><small>{f.calories} kcal · {Number(f.quantity) > 1 ? `${f.quantity} ` : ''}{f.unit}</small><b aria-hidden="true">＋</b>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="fp-none">No match. Type the food in the box below and enter the numbers yourself.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
