import { useState } from 'react';
import Icon from './Icon';
import api, { errMsg } from '../api/client';
import { useUnits } from '../utils/units';
import ExerciseInput from './ExerciseInput';

export const CATEGORIES = ['strength', 'cardio', 'flexibility', 'hiit', 'sports', 'other'];
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const CAT_ICON = { strength: 'workouts', cardio: 'flame', flexibility: 'profile', hiit: 'flame', sports: 'star', other: 'info' };
const SUGGEST = ['Squat', 'Bench Press', 'Deadlift', 'Overhead Press', 'Barbell Curl', 'Lat Pulldown', 'Seated Cable Row', 'Leg Press', 'Lunges', 'Romanian Deadlift', 'Incline Dumbbell Press', 'Lateral Raise', 'Tricep Pushdown', 'Plank', 'Treadmill Run', 'Jump Rope', 'Burpees', 'Pull-ups', 'Push-ups', 'Hammer Curl', 'Calf Raise', 'Sun Salutation'];
const blankEx = () => ({ name: '', sets: '', reps: '', weight: '', notes: '' });

export default function WorkoutForm({ workout, onClose, onSaved }) {
  const editing = !!workout;
  const U = useUnits();
  const [f, setF] = useState({
    title: workout?.title || '',
    category: workout?.category || 'strength',
    dayOfWeek: workout?.dayOfWeek || '',
    tags: workout?.tags?.join(', ') || '',
    notes: workout?.notes || '',
    exercises: workout?.exercises?.length ? workout.exercises.map((e) => ({ ...e, weight: e.weight ? U.fromKg(e.weight) : e.weight })) : [blankEx()],
  });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setEx = (i, k, v) => set('exercises', f.exercises.map((e, j) => (j === i ? { ...e, [k]: v } : e)));

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    const exercises = f.exercises.filter((x) => x.name.trim()).map((x) => ({
      name: x.name.trim(), notes: x.notes || '',
      sets: Number(x.sets) || 0, reps: Number(x.reps) || 0, weight: U.toKg(Number(x.weight) || 0),
    }));
    if (!f.title.trim()) return setErr('Please enter a workout title');
    if (!exercises.length) return setErr('Add at least one exercise with a name');

    setSaving(true);
    try {
      const body = { ...f, exercises };
      if (editing) await api.put(`/workouts/${workout._id}`, body);
      else await api.post('/workouts', body);
      onSaved();
    } catch (e2) { setErr(errMsg(e2)); }
    finally { setSaving(false); }
  };

  const nEx = f.exercises.filter((x) => x.name.trim()).length;
  const totalSets = f.exercises.reduce((t, x) => t + (Number(x.sets) || 0), 0);

  return (
    <div className="modal-wrap" role="dialog" aria-modal="true" aria-label={editing ? 'Edit workout' : 'New workout'}>
      <div className="modal wf">
        <div className="wf-hero">
          <button className="wf-x" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
          <small>{editing ? 'Edit workout' : 'New workout'}</small>
          <h2>{f.title.trim() || 'Name your workout'}</h2>
          <div className="wf-chips"><span>{nEx} exercise{nEx === 1 ? '' : 's'}</span><span>{totalSets} set{totalSets === 1 ? '' : 's'}</span>{f.dayOfWeek && <span style={{ textTransform: 'capitalize' }}>📅 {f.dayOfWeek}</span>}</div>
        </div>
        <form onSubmit={submit} className="wf-body">
          {err && <div className="alert alert-error">{err}</div>}
          <label className="field">Title
            <input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Chest Day" required autoFocus />
          </label>

          <div className="field"><span id="cat-l">Category</span>
            <div className="pills" role="radiogroup" aria-labelledby="cat-l">
              {CATEGORIES.map((c) => (
                <button type="button" key={c} role="radio" aria-checked={f.category === c} className={f.category === c ? 'on' : ''} onClick={() => set('category', c)}>
                  <b aria-hidden="true"><Icon name={CAT_ICON[c]} size={16} /></b>{c}
                </button>))}
            </div>
          </div>

          <div className="field"><span id="day-l">Day <em>(optional)</em></span>
            <div className="pills days" role="radiogroup" aria-labelledby="day-l">
              <button type="button" role="radio" aria-checked={!f.dayOfWeek} className={!f.dayOfWeek ? 'on' : ''} onClick={() => set('dayOfWeek', '')}>Any</button>
              {DAYS.map((d) => (
                <button type="button" key={d} role="radio" aria-checked={f.dayOfWeek === d} aria-label={d} className={f.dayOfWeek === d ? 'on' : ''} onClick={() => set('dayOfWeek', d)}>{d.slice(0, 3)}</button>))}
            </div>
          </div>

          <label className="field">Tags <em>(comma separated)</em>
            <input value={f.tags} onChange={(e) => set('tags', e.target.value)} placeholder="push, gym, morning" />
          </label>

          <div className="wf-sec"><h3>Exercises</h3><span>{f.exercises.length}</span></div>
          {f.exercises.map((x, i) => (
            <div className="ex-card" key={i}>
              <span className="ex-n">{i + 1}</span>
              <div className="ex-main">
                <ExerciseInput value={x.name} suggestions={SUGGEST} onChange={(v) => setEx(i, 'name', v)} />
                <div className="ex-nums">
                  <label>Sets<input aria-label="Sets" type="number" min="0" placeholder="3" value={x.sets} onChange={(e) => setEx(i, 'sets', e.target.value)} /></label>
                  <label>Reps<input aria-label="Reps" type="number" min="0" placeholder="10" value={x.reps} onChange={(e) => setEx(i, 'reps', e.target.value)} /></label>
                  <label>Weight ({U.w})<input aria-label={`Weight in ${U.w}`} type="number" min="0" step="0.5" placeholder="0" value={x.weight} onChange={(e) => setEx(i, 'weight', e.target.value)} /></label>
                  <label className="ex-note">Notes<input aria-label="Notes" placeholder="optional" value={x.notes} onChange={(e) => setEx(i, 'notes', e.target.value)} /></label>
                </div>
              </div>
              <button type="button" className="ex-del" aria-label="Remove exercise" disabled={f.exercises.length === 1}
                onClick={() => set('exercises', f.exercises.filter((_, j) => j !== i))}><Icon name="trash" size={15} /></button>
            </div>
          ))}
          <button type="button" className="ex-add" onClick={() => set('exercises', [...f.exercises, blankEx()])}>＋ Add exercise</button>

          <label className="field">Workout notes
            <textarea rows="2" value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Anything to remember for this session…" />
          </label>

          <div className="modal-foot wf-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Create workout'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
