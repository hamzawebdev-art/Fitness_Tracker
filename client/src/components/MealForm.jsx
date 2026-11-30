import { useState } from 'react';
import Icon from './Icon';
import api, { errMsg } from '../api/client';
import { useFoods, findIn, FOOD_SOURCE } from '../utils/foods';
import ExerciseInput from './ExerciseInput';
import FoodPicker from './FoodPicker';
import { todayStr } from '../utils/date';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
export const MEAL_ICONS = { breakfast: 'sun', lunch: 'nutrition', dinner: 'moon', snack: 'star' };
export const MealIcon = ({ type, size = 16 }) => <Icon name={MEAL_ICONS[type] || 'nutrition'} size={size} />;
const blank = () => ({ name: '', quantity: 1, unit: 'serving', calories: '', protein: '', carbs: '', fat: '' });

const r1 = (n) => Math.round(n * 10) / 10;
// values for `qty` units, from the per-unit base
const scale = (base, qty) => ({
  calories: Math.round(base.calories * qty), protein: r1(base.protein * qty), carbs: r1(base.carbs * qty), fat: r1(base.fat * qty),
});
// row for a known food. `base` = per-unit values; it is only kept in the form (never sent to the server)
const foodRow = (food, name, qty) => {
  const q = Number(qty) > 0 ? Number(qty) : 1;
  const per = Number(food.quantity) > 0 ? Number(food.quantity) : 1; // the food's numbers are for `per` units; base is per ONE unit
  const base = { calories: food.calories / per, protein: food.protein / per, carbs: food.carbs / per, fat: food.fat / per };
  return { name, quantity: qty === '' || qty === undefined ? 1 : qty, unit: food.unit, base, ...scale(base, q) };
};

export default function MealForm({ meal, defaults, onClose, onSaved }) {
  const editing = !!meal;
  const foods = useFoods();
  const [f, setF] = useState({
    date: meal?.date || defaults?.date || todayStr(),
    mealType: meal?.mealType || defaults?.mealType || 'breakfast',
    notes: meal?.notes || '',
    items: meal?.items?.length ? meal.items.map((i) => ({ ...i })) : [blank()],
  });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const replaceRow = (i, row) => set('items', f.items.map((x, j) => (j === i ? row : x)));

  const setItem = (i, k, v) => {
    const row = f.items[i];
    if (k === 'name') {
      const food = findIn(foods, v);
      // known food -> fill unit, calories & macros automatically (scaled by quantity)
      if (food) {
        const fresh = !row.base && (row.quantity === 1 || row.quantity === '' || row.quantity === undefined); // untouched quantity -> use the food's own quantity
        return replaceRow(i, { ...row, ...foodRow(food, v, fresh ? food.quantity || 1 : row.quantity) });
      }
      return replaceRow(i, { ...row, name: v, base: undefined }); // unknown food -> numbers are manual
    }
    if (k === 'quantity') {
      const next = { ...row, quantity: v };
      if (row.base) Object.assign(next, scale(row.base, Number(v) || 0)); // change quantity -> numbers follow
      return replaceRow(i, next);
    }
    if (['calories', 'protein', 'carbs', 'fat'].includes(k)) return replaceRow(i, { ...row, [k]: v, base: undefined }); // manual edit wins
    replaceRow(i, { ...row, [k]: v });
  };

  const quickAdd = (food) => {
    const row = foodRow(food, food.name, food.quantity || 1);
    const onlyBlank = f.items.length === 1 && !f.items[0].name.trim();
    set('items', onlyBlank ? [row] : [...f.items, row]);
  };

  const total = (k) => Math.round(f.items.reduce((a, i) => a + (Number(i[k]) || 0), 0) * 10) / 10;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    const items = f.items.filter((i) => i.name.trim()).map(({ base, ...rest }) => rest); // eslint-disable-line no-unused-vars
    if (!items.length) return setErr('Add at least one food item');
    setSaving(true);
    try {
      const body = { ...f, items };
      if (editing) await api.put(`/meals/${meal._id}`, body);
      else await api.post('/meals', body);
      onSaved();
    } catch (e2) { setErr(errMsg(e2)); }
    finally { setSaving(false); }
  };

  const foodNames = foods.map((x) => x.name);
  const kcal = total('calories');

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label={editing ? 'Edit meal' : 'Add meal'}>
      <div className="modal wf">
        <div className="wf-hero">
          <button className="wf-x" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
          <small>{editing ? 'Edit meal' : 'Add meal'}</small>
          <h2><MealIcon type={f.mealType} size={20} /> <span style={{ textTransform: 'capitalize' }}>{f.mealType}</span></h2>
          <div className="wf-chips"><span><b>{kcal}</b> kcal</span><span>Protein {total('protein')} g</span><span>Carbs {total('carbs')} g</span><span>Fat {total('fat')} g</span></div>
        </div>
        <form onSubmit={submit} className="wf-body">
          {err && <div className="alert alert-error" role="alert">{err}</div>}
          <div className="field"><span id="mt-l">Meal type</span>
            <div className="pills" role="radiogroup" aria-labelledby="mt-l">
              {MEAL_TYPES.map((t) => (
                <button type="button" key={t} role="radio" aria-checked={f.mealType === t} className={f.mealType === t ? 'on' : ''} onClick={() => set('mealType', t)}>
                  <b aria-hidden="true"><MealIcon type={t} /></b>{t}
                </button>))}
            </div>
          </div>
          <label className="field">Date<input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} required /></label>

          <div className="wf-sec"><h3>Food items</h3><span>{f.items.length}</span></div>
          <FoodPicker onPick={quickAdd} />
          <p className="muted small hint">Or type a food name (like <b>banana</b>, <b>roti</b>, <b>biryani</b>): calories and macros fill in automatically and follow the quantity. Not in the list? Type the numbers yourself.</p>

          {f.items.map((x, i) => (
            <div className={`ex-card food-card ${x.base ? 'auto' : ''}`} key={i}>
              <span className="ex-n">{i + 1}</span>
              <div className="ex-main">
                <ExerciseInput value={x.name} suggestions={foodNames} placeholder="Food name" label="Food name" onChange={(v) => setItem(i, 'name', v)} />
                <div className="fc-nums">
                  <label>Qty<input aria-label="Quantity" type="number" min="0" step="any" value={x.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} /></label>
                  <label>Unit<input aria-label="Unit" value={x.unit} onChange={(e) => setItem(i, 'unit', e.target.value)} /></label>
                  <label>kcal<input aria-label="Calories" type="number" min="0" placeholder="0" value={x.calories} onChange={(e) => setItem(i, 'calories', e.target.value)} /></label>
                  <label>Protein g<input aria-label="Protein grams" type="number" min="0" step="any" placeholder="0" value={x.protein} onChange={(e) => setItem(i, 'protein', e.target.value)} /></label>
                  <label>Carbs g<input aria-label="Carbs grams" type="number" min="0" step="any" placeholder="0" value={x.carbs} onChange={(e) => setItem(i, 'carbs', e.target.value)} /></label>
                  <label>Fat g<input aria-label="Fat grams" type="number" min="0" step="any" placeholder="0" value={x.fat} onChange={(e) => setItem(i, 'fat', e.target.value)} /></label>
                </div>
              </div>
              <button type="button" className="ex-del" aria-label="Remove food" disabled={f.items.length === 1}
                onClick={() => set('items', f.items.filter((_, j) => j !== i))}><Icon name="trash" size={15} /></button>
            </div>
          ))}
          <button type="button" className="ex-add" onClick={() => set('items', [...f.items, blank()])}>＋ Add food</button>
          <p className="muted small food-source">ⓘ {FOOD_SOURCE}</p>

          <label className="field">Notes <em>(optional)</em>
            <textarea rows="2" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
          </label>
          <div className="modal-foot wf-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Add meal'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
