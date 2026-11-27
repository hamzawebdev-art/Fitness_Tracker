// Small notification chime made with the browser's Web Audio API (no audio file needed).
let ctx;
const getCtx = () => {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); return ctx; } catch { return null; }
};
// browsers only allow sound after the user has clicked/tapped once
['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { const c = getCtx(); if (c && c.state === 'suspended') c.resume(); }, { once: true, passive: true }));

export const soundOn = () => { try { return localStorage.getItem('notifSound') !== 'off'; } catch { return true; } };
export const setSoundOn = (v) => { try { localStorage.setItem('notifSound', v ? 'on' : 'off'); } catch { /* ignore */ } };

// iPhone "Tri-tone" style: three quick glassy bell notes (each note = a sine + soft overtones that fade out)
export function playChime() {
  if (!soundOn()) return;
  const c = getCtx();
  if (!c || c.state !== 'running') return;
  const out = c.createGain();
  out.gain.value = 0.5; out.connect(c.destination);
  const notes = [[1318.5, 0], [1046.5, 0.16], [1568, 0.32]]; // E6, C6, G6
  notes.forEach(([f, t]) => {
    const s = c.currentTime + t;
    [[1, 0.55], [2, 0.18], [3.01, 0.08], [4.2, 0.04]].forEach(([mult, vol]) => {
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'sine'; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(vol, s + 0.008);          // sharp "ting" attack
      g.gain.exponentialRampToValueAtTime(0.0001, s + (mult === 1 ? 0.9 : 0.5 / mult + 0.2)); // bell-like decay
      o.connect(g); g.connect(out); o.start(s); o.stop(s + 1);
    });
  });
}

// Water "bloop": short sine blips whose pitch rises quickly (like a bubble), plus a little filtered splash.
export function playWater() {
  if (!soundOn()) return;
  const c = getCtx();
  if (!c || c.state !== 'running') return;
  const t0 = c.currentTime;
  [[0, 380, 900], [0.09, 460, 1100], [0.19, 330, 800]].forEach(([d, f0, f1]) => {
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t0 + d);
    o.frequency.exponentialRampToValueAtTime(f1, t0 + d + 0.08);
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + d + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.13);
    o.connect(g); g.connect(c.destination); o.start(t0 + d); o.stop(t0 + d + 0.15);
  });
  const len = Math.floor(c.sampleRate * 0.25);
  const buf = c.createBuffer(1, len, c.sampleRate); const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const n = c.createBufferSource(); n.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
  const g = c.createGain(); g.gain.value = 0.06;
  n.connect(f); f.connect(g); g.connect(c.destination); n.start(t0);
}

// Goal reached: two soft rising notes
export function playGoal() {
  if (!soundOn()) return;
  const c = getCtx();
  if (!c || c.state !== 'running') return;
  [[784, 0.28], [1175, 0.42]].forEach(([f, d]) => {
    const s = c.currentTime + d;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.3, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.6);
    o.connect(g); g.connect(c.destination); o.start(s); o.stop(s + 0.7);
  });
}
