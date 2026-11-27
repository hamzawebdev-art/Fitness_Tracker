import Dropdown from '../components/Dropdown';
import Icon from '../components/Icon';
import { useUnits } from '../utils/units';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Ring from '../components/Ring';
import '../plan.css';

const ACTIVITY = [
  ['sedentary', 'Little or no exercise', 'Desk job, mostly sitting'],
  ['light', 'Light activity', 'Workout 1-3 days a week'],
  ['moderate', 'Moderate activity', 'Workout 3-5 days a week'],
  ['active', 'Very active', 'Hard workout 6-7 days a week'],
];
const DAY_LABEL = { monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday' };
const GOAL_TEXT = { lose: 'Lose weight', gain: 'Gain weight', maintain: 'Maintain weight' };
const GOAL_ICON = { lose: 'flame', gain: 'progress', maintain: 'check' };
// "4×8", "3× 30-45 sec hold", "45 minutes, steady pace"
const exText = (x) => (x.sets === 1 ? (x.notes || '1×')
  : x.reps === 1 && x.notes ? `${x.sets}× ${x.notes}`
  : `${x.sets}×${x.reps}${x.notes ? ` · ${x.notes}` : ''}`);
const todayKey = () => ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date().getDay()];
const addWeeks = (w) => { const d = new Date(); d.setDate(d.getDate() + w * 7); return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }); };

export default function Plan() {
  const { user, setUser } = useAuth();
  const U = useUnits();
  const [f, setF] = useState({
    gender: user.gender || '', age: user.age || '', height: user.height ? U.fromCm(user.height) : '', weight: user.weight ? U.fromKg(user.weight) : '',
    targetWeight: user.goals?.targetWeight ? U.fromKg(user.goals.targetWeight) : '', activity: 'light', pace: 'steady', daysPerWeek: 4, experience: 'beginner', place: 'gym',
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get('/plan').then((r) => { if (r.data.inputs) { setF((p) => { const i = r.data.inputs; return { ...p, ...i, height: U.fromCm(i.height), weight: U.fromKg(i.weight), targetWeight: U.fromKg(i.targetWeight) }; }); setResult(r.data.result); } })
      .catch((e) => setErr(errMsg(e))).finally(() => setLoading(false));
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = (k) => (v) => setF({ ...f, [k]: v });

  const calculate = async (e) => {
    e.preventDefault();
    setErr(''); setMsg(''); setBusy(true);
    try {
      const { data } = await api.put('/plan', { ...f, height: U.toCm(f.height), weight: U.toKg(f.weight), targetWeight: U.toKg(f.targetWeight) });
      setResult(data.result);
      setTimeout(() => document.getElementById('plan-result')?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (e2) { setErr(errMsg(e2)); }
    finally { setBusy(false); }
  };
  const applyGoals = async () => {
    setErr(''); setMsg('');
    try { const { data } = await api.post('/plan/apply-goals'); setUser(data.user); setMsg('Done! Your daily calories, target weight and weekly workouts goals are updated.'); }
    catch (e) { setErr(errMsg(e)); }
  };
  const createWorkouts = async () => {
    setErr(''); setMsg('');
    try { const { data } = await api.post('/plan/create-workouts'); setMsg(`Done! ${data.created} workouts were added to your Workouts page.`); }
    catch (e) { setErr(errMsg(e)); }
  };

  if (loading) return <p className="muted">Loading...</p>;
  const r = result;
  const today = r?.schedule.find((d) => d.day === todayKey());

  return (
    <>
      <div className="page-head">
        <div><h1>My Smart Plan</h1><p className="muted">Tell us about yourself and get your daily calories, calories to burn and a weekly workout schedule.</p></div>
      </div>

      <form className="card" onSubmit={calculate}>
        <h2>About you</h2>
        {err && <div className="alert alert-error" role="alert">{err}</div>}
        <div className="grid-4">
          <div className="field"><span>Gender</span>
            <Dropdown label="Gender" value={f.gender} onChange={pick('gender')} options={[{ value: '', label: 'Choose...' }, { value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'other', label: 'Other' }]} />
          </div>
          <label className="field">Age (years)<input type="number" min="14" max="90" value={f.age} onChange={set('age')} required /></label>
          <label className="field">Height ({U.l})<input type="number" min={U.limL(120)} max={U.limL(230)} step="0.1" value={f.height} onChange={set('height')} required /></label>
          <label className="field">Current weight ({U.w})<input type="number" min={U.lim(30)} max={U.lim(300)} step="0.1" value={f.weight} onChange={set('weight')} required /></label>
        </div>
        <div className="grid-4">
          <label className="field">Target weight ({U.w})<input type="number" min={U.lim(30)} max={U.lim(300)} step="0.1" value={f.targetWeight} onChange={set('targetWeight')} required /></label>
          <div className="field"><span>How active are you every day?</span>
            <Dropdown label="Daily activity" value={f.activity} onChange={pick('activity')} options={ACTIVITY.map(([k, t, d]) => ({ value: k, label: `${t} - ${d}` }))} />
          </div>
          <div className="field"><span>How fast do you want to change?</span>
            <Dropdown label="Pace" value={f.pace} onChange={pick('pace')} options={[{ value: 'slow', label: 'Slow and easy' }, { value: 'steady', label: 'Steady (recommended)' }, { value: 'fast', label: 'Faster' }]} />
          </div>
          <div className="field"><span>Workout days per week</span>
            <Dropdown label="Workout days per week" value={String(f.daysPerWeek)} onChange={pick('daysPerWeek')} options={[3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} days` }))} />
          </div>
        </div>
        <div className="grid-4">
          <div className="field"><span>Experience</span>
            <Dropdown label="Experience" value={f.experience} onChange={pick('experience')} options={[{ value: 'beginner', label: 'Beginner (new or restarting)' }, { value: 'intermediate', label: 'Intermediate (6+ months)' }]} />
          </div>
          <div className="field"><span>Where will you train?</span>
            <Dropdown label="Where will you train" value={f.place} onChange={pick('place')} options={[{ value: 'gym', label: 'Gym (weights & machines)' }, { value: 'home', label: 'Home (no equipment)' }]} />
          </div>
        </div>
        <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? 'Calculating...' : r ? 'Recalculate my plan' : 'Calculate my plan'}</button>
      </form>

      {r && (
        <div id="plan-result">
          {msg && <div className="alert alert-success" role="status">{msg}</div>}
          {r.warnings.map((w, i) => <div className="alert alert-warn" key={i}>{w}</div>)}

          <div className="card goal-banner">
            <span className="goal-icon" aria-hidden="true"><Icon name={GOAL_ICON[r.goal]} size={24} /></span>
            <div>
              <h2>{GOAL_TEXT[r.goal]}{r.goal !== 'maintain' && <> · {Math.abs(Math.round((U.fromKg(r.targetWeight) - U.fromKg(r.inputs.weight)) * 10) / 10)} {U.w}</>}</h2>
              <p className="muted">
                {r.goal === 'maintain'
                  ? `Your weight is already close to your target. Eat your maintenance calories and stay active.`
                  : `${U.fromKg(r.inputs.weight)} ${U.w} → ${U.fromKg(r.targetWeight)} ${U.w} at about ${U.fromKg(r.change.ratePerWeek)} ${U.w} per week. You can reach it in about ${r.change.weeks} weeks (around ${addWeeks(r.change.weeks)}).`}
              </p>
            </div>
            <div className="bmi-box"><small>BMI now</small><strong>{r.bmi.current}</strong><small className="cap">{r.bmi.category}</small></div>
          </div>

          <div className="plan-two">
            <section className="card plan-eat" aria-label="Calories to eat">
              <h2>Eat every day</h2>
              <div className="plan-ring">
                <Ring value={r.intake} max={r.intake} size={150} label={r.intake.toLocaleString()} sub="kcal per day" />
                <div className="macro-list">
                  <div><span className="mdot p" />Protein<strong>{r.macros.protein} g</strong></div>
                  <div><span className="mdot c" />Carbs<strong>{r.macros.carbs} g</strong></div>
                  <div><span className="mdot f" />Fat<strong>{r.macros.fat} g</strong></div>
                  <div><span className="mdot w" />Water<strong>{r.water} L <small className="muted">({Math.ceil((r.water * 1000) / 250)} glasses)</small></strong></div>
                </div>
              </div>
              <p className="muted small">Maintenance (calories you burn in a normal day): <b>{r.maintenance.toLocaleString()} kcal</b> · Resting (BMR): <b>{r.bmr.toLocaleString()} kcal</b></p>
              {r.goal === 'lose' && <p className="small">You eat <b>{r.change.foodCut} kcal less</b> than maintenance.</p>}
              {r.goal === 'gain' && <p className="small">You eat <b>{Math.abs(r.change.foodCut)} kcal more</b> than maintenance to build muscle.</p>}
            </section>

            <section className="card plan-burn" aria-label="Calories to burn">
              <h2>Burn with exercise</h2>
              {r.goal === 'lose' ? (
                <>
                  <div className="big-num">{r.burn.dailyExtra}<small> kcal / day</small></div>
                  <p className="small">Burn about <b>{r.burn.weeklyExtra.toLocaleString()} kcal per week</b> through workouts, on top of eating {r.change.foodCut} kcal less.</p>
                </>
              ) : (
                <>
                  <div className="big-num">{r.burn.planDaily}<small> kcal / day</small></div>
                  <p className="small">{r.goal === 'gain' ? 'Training burns calories too, so keep eating your target to grow.' : 'Just keep training regularly to stay at this weight.'}</p>
                </>
              )}
              <div className="burn-compare">
                <div><span>Your schedule below burns</span><strong>~{r.burn.planWeekly.toLocaleString()} kcal / week</strong></div>
                <i className="bar"><u style={{ width: `${Math.min(100, r.burn.weeklyExtra ? (r.burn.planWeekly / r.burn.weeklyExtra) * 100 : 100)}%` }} /></i>
              </div>
              {r.burn.extraWalkMinutes > 0 && <p className="small warn-text">Your schedule burns a little less than needed. Add <b>{r.burn.extraWalkMinutes} minutes of walking every day</b> to close the gap.</p>}
              <p className="muted small">Burn numbers are estimates (net of resting calories).</p>
            </section>
          </div>

          <div className="card">
            <div className="chart-head">
              <h2>Your weekly schedule</h2>
              <span className="muted small">{r.burn.sessions} workout days · {r.inputs.place === 'gym' ? 'Gym' : 'Home'} · {r.inputs.experience}</span>
            </div>
            {today && <div className="today-chip">Today ({DAY_LABEL[today.day]}): <b>{today.type === 'rest' ? 'Rest day' : today.title}</b></div>}
            <div className="week-grid">
              {r.schedule.map((d) => (
                <article key={d.day} className={`day-card ${d.type} ${d.day === todayKey() ? 'is-today' : ''}`}>
                  <div className="day-head"><strong>{DAY_LABEL[d.day]}</strong>{d.type !== 'rest' && <span className="day-kcal">~{d.kcal} kcal</span>}</div>
                  <h3>{d.title}</h3>
                  {d.type === 'rest' ? <p className="muted small">{d.note}</p> : (
                    <>
                      <div className="muted small">{d.minutes} min</div>
                      <ul>
                        {d.exercises.map((x) => (
                          <li key={x.name}><span>{x.name}</span><span className="muted small">{exText(x)}</span></li>
                        ))}
                      </ul>
                    </>
                  )}
                </article>
              ))}
            </div>
            <div className="plan-actions">
              <button className="btn btn-primary" onClick={applyGoals}>Use this as my goals</button>
              <button className="btn btn-ghost" onClick={createWorkouts}>Add these workouts to my Workouts</button>
              <Link className="btn btn-ghost" to="/progress">Go to Progress</Link>
            </div>
            <p className="muted small">Start with light weights and add weight slowly. This plan is an estimate for healthy adults and is not medical advice. If you have a health condition, check with a doctor first.</p>
          </div>
        </div>
      )}
    </>
  );
}
