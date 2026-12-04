import { useState, useRef, useEffect, useCallback } from 'react';
import api, { errMsg } from '../api/client';
import { todayStr } from '../utils/date';
import { useAuth } from '../context/AuthContext';

const SpeechRec = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

const Sparkle = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
  </svg>
);
const Mic = () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></svg>);
const Send = () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>);
const Check = () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="cc-tick" d="M5 12l5 5 9-10" /></svg>);

const STARTERS = ['Aaj ka workout complete kardo', 'Lunch mein 2 roti aur daal add kardo', 'Meri recent workouts dikhao', 'Aaj kitni calories hui?'];
const KEY = 'coach_chat_v1';

const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { return []; } };

export default function CoachChat() {
  const { user, refreshUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState(load);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('coach_lang') || 'ur-PK'; } catch { return 'ur-PK'; } });
  const [voiceErr, setVoiceErr] = useState('');
  const idRef = useRef(Date.now());
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef(null);
  const sendRef = useRef(null);

  const nid = () => ++idRef.current;
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-40))); } catch { /* ignore */ } }, [msgs]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, busy, open]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 250); }, [open]);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && open) setOpen(false); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open]);
  useEffect(() => () => recRef.current?.abort?.(), []);

  const changed = useCallback(() => {
    window.dispatchEvent(new CustomEvent('coach:changed'));
    refreshUser?.();
  }, [refreshUser]);

  const send = useCallback(async (raw) => {
    const t = String(raw ?? '').trim();
    if (!t || busy) return;
    setText(''); setVoiceErr('');
    const mine = { id: nid(), role: 'user', text: t };
    const next = [...msgs, mine];
    setMsgs(next); setBusy(true);
    try {
      const history = next.filter((m) => m.text).slice(-12).map((m) => ({ role: m.role, text: m.text }));
      const { data } = await api.post('/coach/chat', { messages: history, date: todayStr() });
      setMsgs((m) => [...m, { id: nid(), role: 'model', text: data.reply, actions: data.actions || [], pending: data.pending || null }]);
      if (data.actions?.length) changed();
    } catch (e) {
      setMsgs((m) => [...m, { id: nid(), role: 'model', text: errMsg(e), error: true }]);
    } finally { setBusy(false); }
  }, [msgs, busy, changed]);
  sendRef.current = send;

  const patch = (id, fn) => setMsgs((list) => list.map((m) => (m.id === id ? fn(m) : m)));

  const confirm = async (m) => {
    patch(m.id, (x) => ({ ...x, pendingState: 'saving' }));
    try {
      const { data } = await api.post('/coach/confirm', { tool: m.pending.tool, args: m.pending.args, date: todayStr() });
      patch(m.id, (x) => ({ ...x, pendingState: 'saved', actions: [...(x.actions || []), data.action] }));
      changed();
    } catch (e) { patch(m.id, (x) => ({ ...x, pendingState: 'error', pendingError: errMsg(e) })); }
  };

  const undo = async (m, i) => {
    const a = m.actions[i];
    try {
      await api.post('/coach/undo', { undo: a.undo });
      patch(m.id, (x) => ({ ...x, actions: x.actions.map((y, j) => (j === i ? { ...y, undone: true } : y)) }));
      changed();
    } catch (e) { patch(m.id, (x) => ({ ...x, actions: x.actions.map((y, j) => (j === i ? { ...y, undoError: errMsg(e) } : y)) })); }
  };

  const clear = () => { setMsgs([]); setVoiceErr(''); };

  const toggleLang = () => { const n = lang === 'ur-PK' ? 'en-IN' : 'ur-PK'; setLang(n); try { localStorage.setItem('coach_lang', n); } catch { /* ignore */ } };

  const listen = () => {
    if (!SpeechRec) { setVoiceErr('Is browser mein voice support nahi hai. Chrome ya Edge use karo.'); return; }
    if (listening) { recRef.current?.stop(); return; }
    setVoiceErr('');
    const rec = new SpeechRec();
    recRef.current = rec; rec.lang = lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let finalText = '';
    rec.onstart = () => setListening(true);
    rec.onresult = (e) => {
      let interim = ''; finalText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; }
      setText((finalText || interim).trim());
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setVoiceErr('Mic ki ijazat do (browser ke address bar mein mic allow karo).');
      else if (e.error === 'no-speech') setVoiceErr('Awaaz nahi aayi, dobara try karo.');
      else if (e.error !== 'aborted') setVoiceErr('Voice mein masla aaya, dobara try karo.');
    };
    rec.onend = () => { setListening(false); if (finalText.trim()) setTimeout(() => sendRef.current(finalText), 250); };
    try { rec.start(); } catch { setListening(false); }
  };

  const onSubmit = (e) => { e.preventDefault(); if (text.trim()) send(text); else listen(); };
  const first = (user?.name || '').split(' ')[0] || 'dost';
  const empty = msgs.length === 0;

  return (
    <>
      <button className={`cc-fab ${open ? 'cc-fab-open' : ''}`} aria-label={open ? 'Close Coach chat' : 'Open Coach chat'} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="cc-ring" aria-hidden="true" /><span className="cc-ring cc-ring2" aria-hidden="true" />
        <span className="cc-fab-icon"><Sparkle size={28} /></span>
        <span className="cc-fab-x" aria-hidden="true">×</span>
      </button>

      <section className={`cc-panel ${open ? 'cc-in' : ''}`} role="dialog" aria-label="FitTrack Coach" aria-hidden={!open} {...(!open ? { inert: '' } : {})}>
        <header className="cc-head">
          <span className={`cc-avatar ${busy ? 'cc-think' : ''}`}><Sparkle size={20} /></span>
          <div className="cc-title"><b>FitTrack Coach</b><small>{busy ? 'Soch raha hai...' : listening ? 'Sun raha hai...' : 'Powered by Gemini'}</small></div>
          {!empty && <button className="cc-icon" onClick={clear} aria-label="Start a new chat" title="Naya chat"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5" /></svg></button>}
          <button className="cc-icon" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
        </header>

        <div className="cc-body" aria-live="polite">
          {empty && (
            <div className="cc-welcome">
              <div className="cc-orb"><Sparkle size={30} /></div>
              <h3>Hi {first}, main aapka Coach hoon</h3>
              <p>Bas bolo ya likho. Main workout tick karunga, meal log karunga, progress aur profile sambhalunga.</p>
              <div className="cc-starters">{STARTERS.map((s, i) => <button key={s} style={{ animationDelay: `${0.12 * i + 0.1}s` }} onClick={() => send(s)}>{s}</button>)}</div>
            </div>
          )}

          {msgs.map((m) => (
            <div key={m.id} className={`cc-row ${m.role === 'user' ? 'me' : 'ai'}`}>
              {m.text && <div className={`cc-bub ${m.error ? 'err' : ''}`}>{m.text}</div>}
              {(m.actions || []).map((a, i) => (
                <div key={i} className={`cc-card ${a.undone ? 'undone' : ''}`}>
                  <div className="cc-card-h"><span className="cc-ok"><Check /></span><b>{a.undone ? `${a.title} (undone)` : a.title}</b></div>
                  {(a.rows || []).map((r, j) => <div key={j} className={`cc-line ${r[2] ? 'tot' : ''}`}><span>{r[0]}</span><span>{r[1]}</span></div>)}
                  <div className="cc-card-f">
                    {a.notified && <span className="cc-tag">Notification sent</span>}
                    {a.undo && !a.undone && <button className="cc-link" onClick={() => undo(m, i)}>Undo</button>}
                    {a.undoError && <span className="cc-small">{a.undoError}</span>}
                  </div>
                </div>
              ))}
              {m.pending && !m.pendingState?.startsWith('saved') && (
                <div className="cc-card cc-confirm">
                  <div className="cc-card-h"><b>{m.pending.title}</b></div>
                  {m.pending.rows.map((r, j) => <div key={j} className="cc-line"><span>{r[0]}</span><span>{r[1]}</span></div>)}
                  {m.pendingError && <div className="cc-small err">{m.pendingError}</div>}
                  {m.pendingState === 'cancelled'
                    ? <div className="cc-small">Cancelled</div>
                    : <div className="cc-btns"><button className="cc-btn ghost" disabled={m.pendingState === 'saving'} onClick={() => patch(m.id, (x) => ({ ...x, pendingState: 'cancelled' }))}>Cancel</button>
                      <button className="cc-btn" disabled={m.pendingState === 'saving'} onClick={() => confirm(m)}>{m.pendingState === 'saving' ? 'Saving...' : 'Save'}</button></div>}
                </div>
              )}
            </div>
          ))}

          {busy && <div className="cc-row ai"><div className="cc-bub cc-typing" aria-label="Coach is typing"><i /><i /><i /></div></div>}
          <div ref={endRef} />
        </div>

        {!empty && !busy && (
          <div className="cc-chips">{[['Meri history dikhao', 'Meri recent workouts aur meals dikhao'], ['Pani add karo', 'Aaj 1 glass pani add karo'], ['Progress dikhao', 'Meri recent progress dikhao']].map(([l, q]) => <button key={l} onClick={() => send(q)}>{l}</button>)}</div>
        )}
        {voiceErr && <div className="cc-voice-err" role="alert">{voiceErr}</div>}

        <form className={`cc-input ${listening ? 'live' : ''}`} onSubmit={onSubmit}>
          {listening ? (
            <div className="cc-wave" aria-label="Listening"><span className="cc-wave-txt">{text || 'Bolo...'}</span><span className="cc-bars" aria-hidden="true"><i /><i /><i /><i /><i /></span></div>
          ) : (
            <>
              <label htmlFor="cc-msg" className="sr-only">Message to Coach</label>
              <input id="cc-msg" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Coach ko batao..." maxLength={600} autoComplete="off" disabled={busy} />
            </>
          )}
          {SpeechRec && !text && !listening && <button type="button" className="cc-lang" onClick={toggleLang} aria-label={`Voice language: ${lang === 'ur-PK' ? 'Urdu' : 'English'}. Tap to change`}>{lang === 'ur-PK' ? 'اردو' : 'EN'}</button>}
          <button type="submit" className={`cc-go ${listening ? 'rec' : ''} ${text.trim() ? 'send' : ''}`} disabled={busy} aria-label={text.trim() ? 'Send' : listening ? 'Stop listening' : 'Speak'}>
            {text.trim() ? <Send /> : <Mic />}
          </button>
        </form>
      </section>
    </>
  );
}
