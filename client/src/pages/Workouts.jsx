import Dropdown from '../components/Dropdown';
import EmptyState from '../components/EmptyState';
import { useUnits } from '../utils/units';
import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import WorkoutForm, { CATEGORIES } from '../components/WorkoutForm';

export default function Workouts() {
  const U = useUnits();
  const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [cheer, setCheer] = useState(false);
  const [filters, setFilters] = useState({ search: '', category: '', completed: '', sort: '-createdAt' });
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null); // null | 'new' | workout
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [sp, setSp] = useSearchParams();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 8, tz: new Date().getTimezoneOffset(), ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) };
      const { data } = await api.get('/workouts', { params });
      setData(data); setErr('');
    } catch (e) { setErr(errMsg(e)); }
    finally { setLoading(false); }
  }, [filters, page]);

  // small debounce so we don't call the API on every keystroke
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  // dashboard quick button: /workouts?add=1 opens the form
  useEffect(() => { if (sp.get('add')) { setModal('new'); setSp({}, { replace: true }); } }, []); // eslint-disable-line

  const setF = (k, v) => { setPage(1); setFilters((p) => ({ ...p, [k]: v })); };

  const remove = async (w) => {
    if (!window.confirm(`Delete "${w.title}"?`)) return;
    try { await api.delete(`/workouts/${w._id}`); load(); } catch (e) { setErr(errMsg(e)); }
  };
  const toggle = async (w) => {
    try { await api.patch(`/workouts/${w._id}/complete`); if (!w.completed) { setCheer(true); setTimeout(() => setCheer(false), 2000); } load(); window.dispatchEvent(new Event('notifchange')); } catch (e) { setErr(errMsg(e)); }
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Workouts</h1><p className="muted">{data.total} total</p></div>
        <button className="btn btn-primary" onClick={() => setModal('new')}>+ New workout</button>
      </div>

      <div className="card filters">
        <input aria-label="Search workouts" placeholder="Search by title, exercise or tag..." value={filters.search} onChange={(e) => setF('search', e.target.value)} />
        <Dropdown label="Category" value={filters.category} onChange={(v) => setF('category', v)}
          options={[{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) }))]} />
        <Dropdown label="Status" value={filters.completed} onChange={(v) => setF('completed', v)}
          options={[{ value: '', label: 'All status' }, { value: 'true', label: 'Completed' }, { value: 'false', label: 'Pending' }]} />
        <Dropdown label="Sort" value={filters.sort} onChange={(v) => setF('sort', v)}
          options={[{ value: '-createdAt', label: 'Newest first' }, { value: 'createdAt', label: 'Oldest first' }, { value: 'title', label: 'Title A–Z' }, { value: '-title', label: 'Title Z–A' }]} />
      </div>

      {cheer && <div className="toast-ok" role="status">Workout marked as complete</div>}
      {err && <div className="alert alert-error">{err}</div>}
      {loading && !data.items.length ? <p className="muted">Loading...</p> : data.items.length === 0 ? (
        <EmptyState icon="workouts" title="No workouts here yet" text="Plan your first session and tick it off when you are done. Your streak starts today." to="/workouts?add=1" action="+ Create a workout" />
      ) : (
        <div className="cards">
          {data.items.map((w) => (
            <article className={`card workout wk-${w.category} ${w.completed ? 'done' : ''}`} key={w._id}>
              <div className="w-head">
                <div><h2>{w.title}</h2>
                  <small>{w.dayOfWeek ? `${w.dayOfWeek} · ` : ''}{w.exercises.length} exercise{w.exercises.length === 1 ? '' : 's'}</small></div>
                <span className={`badge cat-${w.category}`}>{w.category}</span>
              </div>
              <ul className="ex-list">
                {w.exercises.map((x) => (
                  <li key={x._id}>
                    <span>{x.name}</span>
                    <span className="muted small">{x.sets}×{x.reps}{x.weight ? ` @ ${U.fromKg(x.weight)}${U.w}` : ''}</span>
                  </li>
                ))}
              </ul>
              {w.tags?.length > 0 && <div className="tags">{w.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>}
              {w.notes && <p className="muted small">{w.notes}</p>}
              <div className="actions">
                <button className={`btn ${w.completed ? 'btn-ghost' : 'btn-success'}`} onClick={() => toggle(w)}>
                  {w.completed ? 'Undo' : 'Complete'}
                </button>
                <button className="btn btn-ghost" onClick={() => setModal(w)}>Edit</button>
                <button className="btn btn-ghost danger" onClick={() => remove(w)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}

      {data.pages > 1 && (
        <div className="pager">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
          <span>Page {data.page} of {data.pages}</span>
          <button className="btn btn-ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next →</button>
        </div>
      )}

      {modal && (
        <WorkoutForm workout={modal === 'new' ? null : modal} onClose={() => setModal(null)}
          onSaved={() => { setModal(null); load(); }} />
      )}
    </>
  );
}
