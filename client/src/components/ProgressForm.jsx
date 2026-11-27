import { useState } from 'react';
import Icon from './Icon';
import api, { errMsg } from '../api/client';
import { todayStr } from '../utils/date';
import { useUnits } from '../utils/units';
import ExerciseInput from './ExerciseInput';

export const M_KEYS = [['chest', 'Chest'], ['waist', 'Waist'], ['hips', 'Hips'], ['arms', 'Arms'], ['thighs', 'Thighs']];
const SUGGEST = ['5K run time', 'Bench press 1RM', 'Squat 1RM', 'Deadlift 1RM', 'Push-ups (max)', 'Plank hold'];

export default function ProgressForm({ entry, onClose, onSaved }) {
  const editing = !!entry;
  const U = useUnits();
  const [f, setF] = useState({
    date: entry?.date || todayStr(),
    weight: U.fromKg(entry?.weight ?? ''),
    bodyFat: entry?.bodyFat ?? '',
    measurements: Object.fromEntries(['chest', 'waist', 'hips', 'arms', 'thighs'].map((k) => [k, U.fromCm(entry?.measurements?.[k] ?? '')])),
    performance: entry?.performance?.length ? entry.performance.map((p) => ({ ...p })) : [],
    notes: entry?.notes || '',
  });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setPerf = (i, k, v) => set('performance', f.performance.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const body = { ...f, weight: U.toKg(f.weight), measurements: Object.fromEntries(Object.entries(f.measurements).map(([k, v]) => [k, U.toCm(v)])) };
      if (editing) await api.put(`/progress/${entry._id}`, body);
      else await api.post('/progress', body);
      onSaved();
    } catch (e2) { setErr(errMsg(e2)); }
    finally { setSaving(false); }
  };

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label={editing ? 'Edit progress' : 'Add progress'}>
      <div className="modal">
        <div className="modal-head">
          <h2>{editing ? 'Edit progress entry' : 'Record progress'}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </div>
        <form onSubmit={submit}>
          {err && <div className="alert alert-error" role="alert">{err}</div>}
          <div className="grid-3">
            <label className="field">Date<input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} required /></label>
            <label className="field">Weight ({U.w})<input type="number" min={U.lim(20)} max={U.lim(500)} step="0.1" value={f.weight} onChange={(e) => set('weight', e.target.value)} /></label>
            <label className="field">Body fat (%)<input type="number" min="1" max="70" step="0.1" value={f.bodyFat} onChange={(e) => set('bodyFat', e.target.value)} /></label>
          </div>

          <h3 className="sub">Body measurements ({U.l})</h3>
          <div className="grid-5">
            {M_KEYS.map(([k, label]) => (
              <label className="field" key={k}>{label}
                <input type="number" min={U.limL(10)} max={U.limL(300)} step="0.1" value={f.measurements[k] ?? ''}
                  onChange={(e) => set('measurements', { ...f.measurements, [k]: e.target.value })} />
              </label>
            ))}
          </div>

          <h3 className="sub">Performance metrics</h3>
          {f.performance.map((p, i) => (
            <div className="perf-row" key={i}>
              <ExerciseInput label="Metric name" placeholder="e.g. 5K run time" suggestions={SUGGEST} value={p.name} onChange={(v) => setPerf(i, 'name', v)} />
              <input aria-label="Value" type="number" step="any" placeholder="Value" value={p.value} onChange={(e) => setPerf(i, 'value', e.target.value)} />
              <input aria-label="Unit" placeholder="kg / min" value={p.unit} onChange={(e) => setPerf(i, 'unit', e.target.value)} />
              <button type="button" className="icon-btn danger" aria-label="Remove metric" onClick={() => set('performance', f.performance.filter((_, j) => j !== i))}>🗑</button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost" onClick={() => set('performance', [...f.performance, { name: '', value: '', unit: '' }])}>+ Add metric</button>

          <label className="field" style={{ marginTop: '1rem' }}>Notes (optional)
            <textarea rows="2" value={f.notes} onChange={(e) => set('notes', e.target.value)} />
          </label>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Save entry'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
