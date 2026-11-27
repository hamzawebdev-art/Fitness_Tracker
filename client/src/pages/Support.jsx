import Dropdown from '../components/Dropdown';
import EmptyState from '../components/EmptyState';
import { useEffect, useState, useCallback } from 'react';
import Icon from '../components/Icon';
import api, { errMsg } from '../api/client';
import StatusBadge, { CATEGORY } from '../components/StatusBadge';

const ago = (d) => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function Stars({ value, onChange }) {
  return (
    <div className="stars" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= value ? 'on' : ''} onClick={() => onChange(value === n ? 0 : n)}>★</button>
      ))}
    </div>
  );
}

export default function Support() {
  const [list, setList] = useState(null);
  const [view, setView] = useState(null); // null | 'new' | ticket id
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState({ category: 'question', subject: '', message: '', rating: 0 });
  const [detail, setDetail] = useState(null);
  const [reply, setReply] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get('/support').then((r) => setList(r.data.items)).catch((e) => setMsg({ type: 'error', text: errMsg(e) })), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (list && list.length && view === null) setView(list[0]._id); }, [list, view]);
  useEffect(() => {
    if (!view || view === 'new') { setDetail(null); return; }
    api.get(`/support/${view}`).then((r) => setDetail(r.data)).catch((e) => setMsg({ type: 'error', text: errMsg(e) }));
  }, [view]);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setMsg({ type: '', text: '' });
    try {
      const body = { ...form }; if (form.category !== 'feedback' || !form.rating) delete body.rating;
      const r = await api.post('/support', body);
      setForm({ category: 'question', subject: '', message: '', rating: 0 });
      await load(); setView(r.data._id);
      setMsg({ type: 'success', text: 'Thanks! Your ticket was sent. We will reply here.' });
    } catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
    setBusy(false);
  };
  const send = async (e) => {
    e.preventDefault(); if (!reply.trim()) return; setBusy(true);
    try { const r = await api.post(`/support/${detail._id}/reply`, { message: reply }); setDetail(r.data); setReply(''); load(); }
    catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
    setBusy(false);
  };
  const close = async () => {
    if (!window.confirm('Close this ticket? You will not be able to reply afterwards.')) return;
    try { const r = await api.patch(`/support/${detail._id}/close`); setDetail(r.data); load(); } catch (er) { setMsg({ type: 'error', text: errMsg(er) }); }
  };

  const shown = (list || []).filter((t) => filter === 'all' || (filter === 'closed' ? t.status === 'closed' : t.status !== 'closed'));
  const newTicket = () => { setMsg({ type: '', text: '' }); setView('new'); };

  return (
    <div className="support">
      <div className="page-head">
        <div><h1>Support</h1><p className="muted">Report a problem, ask a question or tell us what you think. We usually reply within a day.</p></div>
        <button className="btn btn-primary" onClick={newTicket}><Icon name="plus" size={16} stroke={2.2} /> New ticket</button>
      </div>
      {msg.text && <div className={`alert alert-${msg.type}`} role="status">{msg.text}</div>}

      <div className="sp-layout">
        <aside className="card sp-list">
          <div className="seg" role="tablist" aria-label="Filter tickets">
            {[['all', 'All'], ['open', 'Open'], ['closed', 'Closed']].map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
          </div>
          {!list && <p className="muted small sp-pad">Loading…</p>}
          {list && shown.length === 0 && <p className="muted small sp-pad">{list.length === 0 ? 'No tickets yet.' : 'No tickets in this filter.'}</p>}
          <div className="sp-items">
            {shown.map((t) => (
              <button key={t._id} className={`sp-item ${view === t._id ? 'on' : ''}`} onClick={() => { setMsg({ type: '', text: '' }); setView(t._id); }}>
                <span className="sp-top"><b>{t.subject}</b><StatusBadge status={t.status} /></span>
                <small>{CATEGORY[t.category]} · {ago(t.updatedAt)} · {t.replies} repl{t.replies === 1 ? 'y' : 'ies'}</small>
              </button>
            ))}
          </div>
        </aside>

        <section className="card sp-pane">
          {view === 'new' && (
            <form onSubmit={submit}>
              <div className="sec-head"><div className="ico"><Icon name="chat" size={19} /></div><div><h2>New ticket</h2><p className="muted small">Tell us what is going on</p></div></div>
              <div className="field"><span>Type</span>
                <Dropdown label="Type" value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={Object.entries(CATEGORY).map(([k, v]) => ({ value: k, label: v }))} />
              </div>
              <label className="field">Subject
                <input value={form.subject} maxLength={100} minLength={3} required onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Short summary" />
              </label>
              <label className="field">Message
                <textarea rows={6} value={form.message} maxLength={2000} minLength={5} required onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Describe what happened or what you would like to see" />
                <small className="muted">{form.message.length}/2000</small>
              </label>
              {form.category === 'feedback' && <div className="field">How would you rate FitTrack? (optional)<Stars value={form.rating} onChange={(n) => setForm({ ...form, rating: n })} /></div>}
              <div className="pf-actions"><button type="button" className="btn btn-ghost" style={{ marginRight: '.6rem' }} onClick={() => setView(list?.[0]?._id || null)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button></div>
            </form>
          )}

          {view !== 'new' && !detail && (
            <div className="sp-empty">
              <div className="ico"><Icon name="support" size={22} /></div>
              <h3>{list && list.length === 0 ? 'No tickets yet' : 'Select a ticket'}</h3>
              <p className="muted">{list && list.length === 0 ? 'Need help or want to share feedback? Create a ticket and we will reply here.' : 'Pick a ticket on the left to read the conversation.'}</p>
              {list && list.length === 0 && <button className="btn btn-primary" onClick={newTicket}>New ticket</button>}
            </div>
          )}

          {detail && view !== 'new' && (<>
            <div className="sp-head"><div><h2>{detail.subject}</h2><p className="muted small">{CATEGORY[detail.category]} · opened {ago(detail.createdAt)}{detail.rating ? ` · ${'★'.repeat(detail.rating)}` : ''}</p></div><StatusBadge status={detail.status} /></div>
            <div className="thread">
              <div className="bubble me"><p>{detail.message}</p><small>You · {ago(detail.createdAt)}</small></div>
              {detail.replies.map((r) => (
                <div key={r._id} className={`bubble ${r.role === 'admin' ? 'staff' : 'me'}`}><p>{r.message}</p><small>{r.role === 'admin' ? 'Support team' : 'You'} · {ago(r.createdAt)}</small></div>
              ))}
            </div>
            {detail.status === 'closed' ? <p className="muted sp-closed">This ticket is closed.</p> : (
              <form onSubmit={send} className="sp-reply">
                <textarea rows={2} aria-label="Your reply" placeholder="Write a reply…" value={reply} maxLength={2000} onChange={(e) => setReply(e.target.value)} />
                <div className="sp-reply-btns"><button className="btn btn-primary" disabled={busy || !reply.trim()}>Send</button><button type="button" className="btn btn-ghost" onClick={close}>Close ticket</button></div>
              </form>
            )}
          </>)}
        </section>
      </div>
    </div>
  );
}
