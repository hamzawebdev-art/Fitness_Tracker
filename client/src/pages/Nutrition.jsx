import Dropdown from '../components/Dropdown';
import EmptyState from '../components/EmptyState';
import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import Ring from '../components/Ring';
import MealForm, { MEAL_TYPES, MealIcon } from '../components/MealForm';
import { todayStr, addDays, fmtLong, fmtDate } from '../utils/date';

const itemsText = (m) => m.items.map((i) => `${i.name}${i.quantity && i.quantity !== 1 ? ` ×${i.quantity}` : ''}`).join(', ');

function Macro({ label, value, cls }) {
  return <div className="macro"><span>{label}</span><strong>{Math.round(value)} g</strong><i><u className={cls} style={{ width: `${Math.min(value / 3, 100)}%` }} /></i></div>;
}

export default function Nutrition() {
  const [sp, setSp] = useSearchParams();
  const [tab, setTab] = useState('day');
  const [date, setDate] = useState(todayStr());
  const [day, setDay] = useState(null);
  const [hist, setHist] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [filters, setFilters] = useState({ search: '', mealType: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null); // { meal?, defaults? }
  const [err, setErr] = useState('');

  const loadDay = useCallback(async () => {
    try { const { data } = await api.get('/meals/summary', { params: { date } }); setDay(data); setErr(''); }
    catch (e) { setErr(errMsg(e)); }
  }, [date]);

  const loadHist = useCallback(async () => {
    try {
      const params = { page, limit: 10, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) };
      const { data } = await api.get('/meals', { params });
      setHist(data); setErr('');
    } catch (e) { setErr(errMsg(e)); }
  }, [filters, page]);

  useEffect(() => { if (tab === 'day') loadDay(); }, [tab, loadDay]);
  useEffect(() => { if (tab !== 'history') return; const t = setTimeout(loadHist, 250); return () => clearTimeout(t); }, [tab, loadHist]);
  useEffect(() => { if (sp.get('add')) { setModal({ defaults: {} }); setSp({}, { replace: true }); } }, []); // eslint-disable-line

  const refresh = () => { setModal(null); tab === 'day' ? loadDay() : loadHist(); };
  const remove = async (m) => {
    if (!window.confirm('Delete this meal?')) return;
    try { await api.delete(`/meals/${m._id}`); tab === 'day' ? loadDay() : loadHist(); } catch (e) { setErr(errMsg(e)); }
  };
  const setF = (k, v) => { setPage(1); setFilters((p) => ({ ...p, [k]: v })); };

  const t = day?.totals || { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const goal = day?.goal || 2200;
  const left = Math.round(goal - t.calories);

  return (
    <>
      <div className="page-head">
        <div><h1>Nutrition</h1><p className="muted">Log what you eat and track calories & macros</p></div>
        <button className="btn btn-primary" onClick={() => setModal({ defaults: { date: tab === 'day' ? date : todayStr() } })}>+ Add meal</button>
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'day'} className={tab === 'day' ? 'on' : ''} onClick={() => setTab('day')}>Daily log</button>
        <button role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>History & search</button>
      </div>
      {err && <div className="alert alert-error">{err}</div>}

      {tab === 'day' && (
        <>
          <div className="date-nav">
            <button className="btn btn-ghost" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>←</button>
            <div><strong>{fmtLong(date)}</strong>{date === todayStr() && <span className="badge">Today</span>}</div>
            <input type="date" aria-label="Pick date" value={date} max="2100-01-01" onChange={(e) => e.target.value && setDate(e.target.value)} />
            <button className="btn btn-ghost" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}>→</button>
            {date !== todayStr() && <button className="btn btn-ghost" onClick={() => setDate(todayStr())}>Today</button>}
          </div>

          <div className="card day-summary">
            <Ring value={t.calories} max={goal} size={160} label={Math.round(t.calories).toLocaleString()} sub={`of ${goal.toLocaleString()} kcal`} />
            <div className="day-side">
              <h2>{left >= 0 ? `${left.toLocaleString()} kcal left` : `${Math.abs(left).toLocaleString()} kcal over goal`}</h2>
              <p className="muted small">Daily goal can be changed on the Progress page.</p>
              <div className="macros-app">
                <Macro label="Protein" value={t.protein} cls="m-p" />
                <Macro label="Carbs" value={t.carbs} cls="m-c" />
                <Macro label="Fat" value={t.fat} cls="m-f" />
              </div>
            </div>
          </div>

          {MEAL_TYPES.map((type) => {
            const meals = (day?.meals || []).filter((m) => m.mealType === type);
            return (
              <section className="card meal-sec" key={type} aria-label={type}>
                <div className="meal-sec-head">
                  <h3><MealIcon type={type} size={18} /> <span className="cap">{type}</span></h3>
                  <span className="muted">{Math.round(day?.byType?.[type]?.calories || 0)} kcal</span>
                  <button className="btn btn-ghost" onClick={() => setModal({ defaults: { date, mealType: type } })}>+ Add</button>
                </div>
                {meals.length === 0 ? <p className="muted small">Nothing logged yet.</p> : meals.map((m) => (
                  <div className="meal-line" key={m._id}>
                    <div>
                      <strong>{itemsText(m)}</strong>
                      <div className="muted small">P {m.totals.protein}g · C {m.totals.carbs}g · F {m.totals.fat}g{m.notes ? ` · ${m.notes}` : ''}</div>
                    </div>
                    <span className="kcal">{Math.round(m.totals.calories)} kcal</span>
                    <div className="row-actions">
                      <button className="btn btn-ghost" onClick={() => setModal({ meal: m })}>Edit</button>
                      <button className="btn btn-ghost danger" onClick={() => remove(m)}>Delete</button>
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
        </>
      )}

      {tab === 'history' && (
        <>
          <div className="card filters4">
            <input aria-label="Search food" placeholder="Search food or notes..." value={filters.search} onChange={(e) => setF('search', e.target.value)} />
            <Dropdown label="Meal type" value={filters.mealType} onChange={(v) => setF('mealType', v)}
              options={[{ value: '', label: 'All meals' }, ...MEAL_TYPES.map((x) => ({ value: x, label: `${x[0].toUpperCase()}${x.slice(1)}` }))]} />
            <label className="inline-f">From<input type="date" value={filters.from} onChange={(e) => setF('from', e.target.value)} /></label>
            <label className="inline-f">To<input type="date" value={filters.to} onChange={(e) => setF('to', e.target.value)} /></label>
          </div>
          <p className="muted">{hist.total} entries</p>
          {hist.items.length === 0 ? <EmptyState icon="nutrition" title="No meals logged" text="Log what you eat to track calories and macros against your daily goal." to="/nutrition?add=1" action="+ Add a meal" /> : (
            <div className="card">
              {hist.items.map((m) => (
                <div className="meal-line" key={m._id}>
                  <div>
                    <strong>{itemsText(m)}</strong>
                    <div className="muted small">{fmtDate(m.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · <span className="cap"><MealIcon type={m.mealType} size={14} /> {m.mealType}</span></div>
                  </div>
                  <span className="kcal">{Math.round(m.totals.calories)} kcal</span>
                  <div className="row-actions">
                    <button className="btn btn-ghost" onClick={() => setModal({ meal: m })}>Edit</button>
                    <button className="btn btn-ghost danger" onClick={() => remove(m)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {hist.pages > 1 && (
            <div className="pager">
              <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
              <span>Page {hist.page} of {hist.pages}</span>
              <button className="btn btn-ghost" disabled={page >= hist.pages} onClick={() => setPage(page + 1)}>Next →</button>
            </div>
          )}
        </>
      )}

      {modal && <MealForm meal={modal.meal} defaults={modal.defaults} onClose={() => setModal(null)} onSaved={refresh} />}
    </>
  );
}
