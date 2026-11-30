import { useEffect, useState, useCallback, useMemo } from 'react';
import api, { errMsg } from '../../api/client';
import Icon from '../../components/Icon';
import Dropdown from '../../components/Dropdown';
import { FOOD_CATS } from '../../utils/foods';
import '../../adminaccess.css';

const blank = () => ({ name: '', category: FOOD_CATS[1], quantity: 1, unit: '', calories: '', protein: '', carbs: '', fat: '', alias: '' });

export default function AdminFoods() {
  const [items, setItems] = useState(null); const [msg, setMsg] = useState({ type: '', text: '' });
  const [f, setF] = useState(blank()); const [editId, setEditId] = useState(''); const [busy, setBusy] = useState(false);
  const [q, setQ] = useState(''); const [cat, setCat] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const load = useCallback(() => api.get('/admin/foods').then((r) => setItems(r.data.items)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })), []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (items || []).filter((x) => (!cat || x.cat === cat) && (!t || x.name.toLowerCase().includes(t)));
  }, [items, q, cat]);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg({ type: '', text: '' });
    try {
      if (editId) await api.patch(`/admin/foods/${editId}`, f); else await api.post('/admin/foods', f);
      setMsg({ type: 'success', text: editId ? `${f.name} updated` : `${f.name} added. Members now see it in Browse foods (${f.category}).` });
      setF(blank()); setEditId(''); load();
    } catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
    setBusy(false);
  };
  const edit = (x) => { setEditId(x._id); setF({ name: x.name, category: x.cat, quantity: x.quantity, unit: x.unit, calories: x.calories, protein: x.protein, carbs: x.carbs, fat: x.fat, alias: (x.alias || []).join(', ') }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const del = async (x) => {
    if (!window.confirm(`Delete "${x.name}" from the food library? Meals members already saved are not changed.`)) return;
    try { await api.delete(`/admin/foods/${x._id}`); setMsg({ type: 'success', text: `${x.name} deleted` }); if (editId === x._id) { setEditId(''); setF(blank()); } load(); }
    catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
  };

  return (
    <div>
      <div className="page-head"><div><h1>Food Library</h1><p className="muted">{items ? `${items.length} foods` : 'Loading…'} · the list every member sees under "Browse foods" when logging a meal.</p></div></div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}

      <form className="card fl-form" onSubmit={submit}>
        <h2>{editId ? 'Edit food' : 'Add new food'}</h2>
        <div className="fl-grid">
          <label className="field fl-name">Food name<input value={f.name} onChange={set('name')} maxLength={80} required placeholder="e.g. Chicken tikka" /></label>
          <label className="field fl-cat">Category
            <select value={f.category} onChange={set('category')}>{FOOD_CATS.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </label>
          <label className="field">Unit <em>(1 unit)</em><input value={f.unit} onChange={set('unit')} maxLength={20} required placeholder="pc, cup, 100 g" /></label>
          <label className="field">kcal<input type="number" min="0" step="any" value={f.calories} onChange={set('calories')} placeholder="0" required /></label>
          <label className="field">Protein g<input type="number" min="0" step="any" value={f.protein} onChange={set('protein')} placeholder="0" /></label>
          <label className="field">Carbs g<input type="number" min="0" step="any" value={f.carbs} onChange={set('carbs')} placeholder="0" /></label>
          <label className="field">Fat g<input type="number" min="0" step="any" value={f.fat} onChange={set('fat')} placeholder="0" /></label>
          <label className="field fl-alias">Also searched as <em>(optional, comma separated)</em><input value={f.alias} onChange={set('alias')} placeholder="tikka, chicken tikka" /></label>
        </div>
        <p className="muted small">Enter the numbers for ONE unit (for example unit "pc" = 1 piece, or "100 g"). Members choose their own quantity when they log a meal, and kcal, protein, carbs and fat follow it.</p>
        <div className="fl-actions">
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editId ? 'Save changes' : 'Add Food'}</button>
          {editId && <button type="button" className="btn btn-ghost" onClick={() => { setEditId(''); setF(blank()); }}>Cancel</button>}
        </div>
      </form>

      <div className="ad-toolbar bare">
        <div className="search-box"><Icon name="search" size={16} /><input type="search" placeholder="Search food" aria-label="Search food" value={q} maxLength={50} onChange={(e) => setQ(e.target.value)} /></div>
        <Dropdown label="Filter by category" value={cat} onChange={setCat} options={[{ value: '', label: 'All categories' }, ...FOOD_CATS.map((c) => ({ value: c, label: c }))]} />
      </div>
      <div className="card"><div className="table-wrap">
        <table className="ad-table">
          <thead><tr><th>Food</th><th>Category</th><th>Per</th><th>kcal</th><th>P</th><th>C</th><th>F</th><th aria-label="Actions" /></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={x._id}>
                <td><b>{x.name}</b></td><td className="muted">{x.cat}</td><td>1 {x.unit}</td><td>{x.calories}</td><td>{x.protein}</td><td>{x.carbs}</td><td>{x.fat}</td>
                <td className="t-right fl-btns">
                  <button className="btn btn-ghost btn-sm" onClick={() => edit(x)}>Edit</button>
                  <button className="btn btn-ghost btn-sm aa-bad" aria-label={`Delete ${x.name}`} onClick={() => del(x)}><Icon name="trash" size={15} /></button>
                </td>
              </tr>
            ))}
            {items && list.length === 0 && <tr><td colSpan={8} className="muted" style={{ textAlign: 'center', padding: '2rem' }}>No foods match.</td></tr>}
          </tbody>
        </table>
      </div></div>
    </div>
  );
}
