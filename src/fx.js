// Effets de destruction : éclats sur un canevas séparé (la grille n'est jamais
// redessinée), flash des lignes, secousse du plateau, axes de symétrie.
// La boucle d'animation ne tourne que tant qu'il reste des éclats à l'écran.
export function createFx({ boardEl, isLite, reduceMotion, cfg }) {
  const EFX = Object.assign({ particles: true, particlesPerCell: 5, maxParticles: 360, flash: true, shake: true }, cfg || {});
  const canvas = document.createElement('canvas');
  canvas.id = 'particles';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const lineFx = document.createElement('div');
  lineFx.id = 'line-fx';
  document.body.appendChild(lineFx);
  let parts = [], raf = 0, last = 0, dpr = 1;

  function resize() {
    dpr = isLite() ? 1 : Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
  }

  // cells : [{ x, y, color }] centres des cases effacées (coordonnées écran)
  function burst(cells, power, cellSize) {
    if (!EFX.particles || reduceMotion() || !cells.length) return;
    const per = Math.max(1, Math.round(EFX.particlesPerCell * (isLite() ? 0.4 : 1)));
    const max = isLite() ? EFX.maxParticles * 0.4 : EFX.maxParticles;
    for (const c of cells) {
      for (let k = 0; k < per && parts.length < max; k++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (60 + Math.random() * 260) * power;
        parts.push({
          x: c.x + (Math.random() - 0.5) * cellSize * 0.6, y: c.y + (Math.random() - 0.5) * cellSize * 0.6,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (120 + Math.random() * 220) * power,
          s: cellSize * (0.14 + Math.random() * 0.2), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
          life: 0.55 + Math.random() * 0.45, t: 0, color: Math.random() < 0.18 ? '#ffffff' : c.color,
        });
      }
    }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  }

  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const W = canvas.width / dpr, H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const alive = [];
    for (const p of parts) {
      p.t += dt;
      if (p.t >= p.life) continue;
      p.vy += 1100 * dt;
      p.vx *= 0.985;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > H + 40) continue;
      const k = p.t / p.life;
      ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = p.color;
      const cs = Math.cos(p.rot) * dpr, sn = Math.sin(p.rot) * dpr;
      ctx.setTransform(cs, sn, -sn, cs, p.x * dpr, p.y * dpr);
      const sz = p.s * (1 - k * 0.5);
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      alive.push(p);
    }
    ctx.globalAlpha = 1;
    parts = alive;
    if (parts.length) raf = requestAnimationFrame(loop);
    else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); raf = 0; }
  }

  // Flash blanc sur les lignes/colonnes effacées (m = mesures de la grille)
  function flashLines(m, N, rows, cols, whole) {
    if (!EFX.flash) return;
    const len = N * m.pitch - m.gap;
    const add = (x, y, w, h, cls) => {
      const d = document.createElement('div');
      d.className = cls;
      d.style.cssText = `width:${w}px;height:${h}px;transform:translate3d(${x}px,${y}px,0)`;
      lineFx.appendChild(d);
      setTimeout(() => d.remove(), 450);
    };
    if (whole) add(m.ox - 6, m.oy - 6, len + 12, len + 12, 'flash-bar big');
    rows.forEach((r) => add(m.ox, m.oy + r * m.pitch, len, m.cell, 'flash-bar'));
    cols.forEach((c) => add(m.ox + c * m.pitch, m.oy, m.cell, len, 'flash-bar'));
  }

  function shake(lines) {
    if (!EFX.shake || reduceMotion() || lines < 2) return;
    const cls = lines >= 3 ? 'shake' : 'shake-s';
    boardEl.classList.remove('shake', 'shake-s'); void boardEl.offsetWidth; boardEl.classList.add(cls);
  }

  function flashSymmetry(axes) {
    for (const a of axes) {
      const d = document.createElement('div');
      d.className = 'sym-axis sym-' + a;
      boardEl.appendChild(d);
      setTimeout(() => d.remove(), 1200);
    }
  }

  return { resize, burst, flashLines, shake, flashSymmetry, count: () => parts.length };
}
