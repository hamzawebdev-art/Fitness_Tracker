// Tiny canvas confetti (no library). Respects "reduce motion".
export function confetti() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
  const W = (cv.width = window.innerWidth), H = (cv.height = window.innerHeight);
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const colors = ['#ff5b14', '#ffb703', '#a3e635', '#0ea5e9', '#e879f9', '#ffffff'];
  const bits = Array.from({ length: 120 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * 120, y: H * 0.35,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
    s: 5 + Math.random() * 6, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  let t = 0;
  (function frame() {
    ctx.clearRect(0, 0, W, H);
    bits.forEach((b) => {
      b.vy += 0.35; b.x += b.vx; b.y += b.vy; b.r += b.vr; b.vx *= 0.99;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c;
      ctx.globalAlpha = Math.max(0, 1 - t / 110); ctx.fillRect(-b.s / 2, -b.s / 3, b.s, b.s / 1.6); ctx.restore();
    });
    t += 1;
    if (t < 110) requestAnimationFrame(frame); else cv.remove();
  })();
}
