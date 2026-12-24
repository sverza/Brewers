/* 404: un tiro libero vero. Trascina la palla come una fionda; niente librerie, niente rete. */
(function () {
  'use strict';
  const c = document.getElementById('tiro'), x = c.getContext('2d'), esito = document.getElementById('tiro-punti');
  let W, H, R, palla, presa = null, serie = 0, volo = false, dentro = false, vivo = false, festa = 0; const ferro = {};
  function misura() { const d = Math.min(2, devicePixelRatio || 1); W = c.clientWidth; H = c.clientHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); R = Math.max(22, Math.min(38, W * .03)); ferro.x = W * (W < 760 ? .7 : .8); ferro.y = H * (W < 760 ? .24 : .36); ferro.r = R * 1.75; rimetti(); }
  function rimetti() { palla = {x: W * (W < 760 ? .2 : .52), y: W < 760 ? ferro.y + R * 3.2 : H - R * 2.6, vx: 0, vy: 0, a: 0}; volo = dentro = false; disegna(); }
  function sfera() {
    x.save(); x.translate(palla.x, palla.y); x.rotate(palla.a); x.fillStyle = '#ec5a33'; x.beginPath(); x.arc(0, 0, R, 0, 7); x.fill(); x.strokeStyle = '#2a120b'; x.lineWidth = 2.4; x.stroke();
    x.beginPath(); x.moveTo(-R, 0); x.lineTo(R, 0); x.moveTo(0, -R); x.lineTo(0, R); x.stroke(); x.beginPath(); x.arc(-R * 1.25, 0, R * .95, -.95, .95); x.stroke(); x.beginPath(); x.arc(R * 1.25, 0, R * .95, Math.PI - .95, Math.PI + .95); x.stroke(); x.restore();
  }
  function disegna() {
    x.clearRect(0, 0, W, H); const {x: fx, y: fy, r} = ferro, tab = fx + r + 14;
    x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, H - 4); x.lineTo(W, H - 4); x.stroke(); x.beginPath(); x.ellipse(fx - R * 7, H - 4, R * 6, R * 1.5, 0, Math.PI, 0); x.stroke();
    x.fillStyle = '#f5f6f4'; x.fillRect(tab, fy - r * 2.3, 7, r * 2.9); x.fillStyle = '#6b6462'; x.fillRect(tab + 7, fy - r * .8, W - tab, 9);
    x.strokeStyle = '#1476d3'; x.lineWidth = 2; for (let i = 0; i <= 6; i++) { const k = i / 6; x.beginPath(); x.moveTo(fx - r + 2 * r * k, fy); x.lineTo(fx - r * .55 + 1.1 * r * k, fy + r * 1.5); x.stroke(); x.beginPath(); x.moveTo(fx - r + 2 * r * k, fy); x.lineTo(fx - r * .55 + 1.1 * r * Math.min(1, k + .34), fy + r * 1.5); x.stroke(); }
    sfera(); x.strokeStyle = festa > 0 ? '#ffc65a' : '#f0a51f'; x.lineWidth = 7; x.beginPath(); x.moveTo(fx - r, fy); x.lineTo(tab, fy); x.stroke();
    if (presa) { const vx = (presa.x - palla.x) * -.115, vy = (presa.y - palla.y) * -.115; x.fillStyle = 'rgba(255,255,255,.75)'; let px = palla.x, py = palla.y, a = vx, b = vy; for (let i = 0; i < 26; i++) { px += a; py += b; b += .34; if (i % 3 === 2) { x.beginPath(); x.arc(px, py, 2.6, 0, 7); x.fill(); } } }
  }
  function passo() {
    if (!volo) { vivo = false; return; }
    const py = palla.y; palla.vy += .34; palla.x += palla.vx; palla.y += palla.vy; palla.a += palla.vx * .02; const {x: fx, y: fy, r} = ferro, tab = fx + r + 14;
    if (palla.x + R > tab && palla.x - R < tab + 7 && palla.y > fy - r * 2.3 && palla.y < fy + r * .6 && palla.vx > 0) { palla.x = tab - R; palla.vx *= -.55; }
    for (const bx of [fx - r, fx + r]) { const dx = palla.x - bx, dy = palla.y - fy, d = Math.hypot(dx, dy); if (d < R && d > 0) { const n = {x: dx / d, y: dy / d}, v = palla.vx * n.x + palla.vy * n.y; if (v < 0) { palla.vx -= 1.6 * v * n.x; palla.vy -= 1.6 * v * n.y; } palla.x = bx + n.x * R; palla.y = fy + n.y * R; } }
    if (!dentro && py < fy && palla.y >= fy && Math.abs(palla.x - fx) < r - R * .3) { dentro = true; festa = 30; serie++; palla.vx *= .35; esito.textContent = serie === 1 ? 'Canestro! 🍺' : `${serie} di fila! 🍺`; }
    if (palla.y > H + R * 2 || palla.x < -R * 3 || palla.x > W + R * 3) { if (!dentro && serie) { esito.textContent = `Ferro. Serie chiusa a ${serie}.`; serie = 0; } else if (!dentro) esito.textContent = 'Fuori. Riprova.'; rimetti(); vivo = false; return; }
    if (festa > 0) festa--; disegna(); requestAnimationFrame(passo);
  }
  const punto = e => { const b = c.getBoundingClientRect(); return {x: e.clientX - b.left, y: e.clientY - b.top}; };
  c.addEventListener('pointerdown', e => { const p = punto(e); if (volo || Math.hypot(p.x - palla.x, p.y - palla.y) > R * 2.2) return; presa = p; c.setPointerCapture(e.pointerId); disegna(); });
  c.addEventListener('pointermove', e => { const p = punto(e); if (presa) { presa = p; disegna(); } else c.style.cursor = !volo && Math.hypot(p.x - palla.x, p.y - palla.y) < R * 2.2 ? 'grab' : ''; });
  c.addEventListener('pointerup', e => { if (!presa) return; const p = punto(e), dx = p.x - palla.x, dy = p.y - palla.y; presa = null; if (Math.hypot(dx, dy) < R) { disegna(); return; } palla.vx = dx * -.115; palla.vy = dy * -.115; volo = true; if (!vivo) { vivo = true; requestAnimationFrame(passo); } });
  c.addEventListener('pointercancel', () => { presa = null; disegna(); }); addEventListener('resize', misura); misura();
})();
