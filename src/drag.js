/* Glisser-déposer des pièces.
 * - la pièce suit le doigt comme sur un ressort amorti (effet glissé), avec une
 *   légère inclinaison selon la vitesse ;
 * - l'aperçu (pièce fantôme + lignes qui vont sauter) est sur un calque séparé :
 *   la grille n'est jamais redessinée pendant le déplacement ;
 * - les barres de surbrillance sont créées une seule fois puis réutilisées ;
 * - aimant vers l'emplacement valide le plus proche, sans tremblement ;
 * - un simple tapotement ne pose jamais une pièce.
 *
 * ctx : { CFG, reduceMotion, getN, getTray, isBlocked, slots, measure, makePieceEl,
 *         colorOf, canPlace, linesIfPlaced, trayCellSize, onPick, onDrop, quality, deviceDrag }
 */
export function createDrag(ctx) {
  const DRAG = Object.assign({
    followMs: 38, scaleMs: 70, tilt: 0.9, maxTilt: 7,
    snapRadius: 0.85, stickiness: 0.62, minMovePx: 12, settleMs: 0,
  }, ctx.CFG.drag || {}, ctx.deviceDrag || {}); // règles propres au téléphone en dernier
  const layer = document.createElement('div');
  layer.id = 'drag-fx';
  document.body.appendChild(layer);
  let drag = null;

  /* ---------------- Calques d'aperçu (réutilisés) ---------------- */
  const pool = { rows: [], cols: [], key: '', ghost: null };
  function ensurePool(m) {
    const N = ctx.getN();
    const key = [N, m.ox, m.oy, m.pitch, m.cell].join('|');
    if (pool.key === key && pool.rows.length === N) return;
    pool.key = key;
    if (pool.rows.length !== N) {
      pool.rows.concat(pool.cols).forEach((b) => b.remove());
      pool.rows = []; pool.cols = [];
      for (let i = 0; i < N; i++) {
        const rb = document.createElement('div'), cb = document.createElement('div');
        rb.className = cb.className = 'hint-bar';
        layer.appendChild(rb); layer.appendChild(cb);
        pool.rows.push(rb); pool.cols.push(cb);
      }
    }
    const len = N * m.pitch - m.gap;
    for (let i = 0; i < N; i++) {
      pool.rows[i].style.cssText = `width:${len}px;height:${m.cell}px;transform:translate3d(${m.ox}px,${m.oy + i * m.pitch}px,0)`;
      pool.cols[i].style.cssText = `width:${m.cell}px;height:${len}px;transform:translate3d(${m.ox + i * m.pitch}px,${m.oy}px,0)`;
    }
  }
  function buildPreview(d) {
    ensurePool(d.m);
    if (pool.ghost) pool.ghost.remove();
    const g = ctx.makePieceEl(d.p, d.m.cell, d.m.gap);
    g.classList.add('ghost-piece');
    g.style.setProperty('--bev', Math.max(2, Math.round(d.m.cell * 0.1)) + 'px');
    layer.appendChild(g);
    pool.ghost = g;
    layer.style.setProperty('--c', ctx.colorOf(d.p.color));
  }
  function showPreview(d, t) {
    if (!t) { pool.ghost.classList.remove('on'); pool.rows.concat(pool.cols).forEach((b) => b.classList.remove('on')); return; }
    pool.ghost.style.transform = `translate3d(${d.m.ox + t.c * d.m.pitch}px, ${d.m.oy + t.r * d.m.pitch}px, 0)`;
    pool.ghost.classList.add('on');
    const { rows, cols } = ctx.linesIfPlaced(d.p, t.r, t.c);
    pool.rows.forEach((b, i) => b.classList.toggle('on', rows.includes(i)));
    pool.cols.forEach((b, i) => b.classList.toggle('on', cols.includes(i)));
  }
  function clearPreview() {
    if (pool.ghost) { pool.ghost.remove(); pool.ghost = null; }
    pool.rows.concat(pool.cols).forEach((b) => b.classList.remove('on'));
  }

  /* ------------------------- Déplacement ------------------------- */
  const setTransform = (d) => { d.el.style.transform = `translate3d(${d.px}px, ${d.py}px, 0) rotate(${d.rot}deg) scale(${d.s})`; };

  // Position visée sous le doigt (coin haut-gauche de la pièce en taille réelle)
  function fingerPos(d) {
    const left = d.x - d.W / 2;
    const top = d.touch ? d.y - d.H - ctx.CFG.touchLiftCells * d.m.pitch * 0.5 : d.y - d.H / 2;
    return { left, top };
  }
  // Emplacement visé, avec aimant et anti-tremblement
  function findTarget(d, left, top) {
    const fr = (top - d.m.oy) / d.m.pitch, fc = (left - d.m.ox) / d.m.pitch;
    const cur = d.target;
    if (cur && Math.hypot(fr - cur.r, fc - cur.c) < DRAG.stickiness && ctx.canPlace(d.p, cur.r, cur.c)) return cur;
    let best = null, bd = DRAG.snapRadius;
    for (let r = Math.floor(fr) - 1; r <= Math.ceil(fr) + 1; r++) {
      for (let c = Math.floor(fc) - 1; c <= Math.ceil(fc) + 1; c++) {
        const dist = Math.hypot(fr - r, fc - c);
        if (dist < bd && ctx.canPlace(d.p, r, c)) { bd = dist; best = { r, c }; }
      }
    }
    return best;
  }

  function start(i, e) {
    const tray = ctx.getTray();
    if (drag || ctx.isBlocked() || !tray[i]) return;
    e.preventDefault();
    const p = tray[i];
    const m = ctx.measure();
    const slot = ctx.slots()[i];
    const W = p.w * m.pitch - m.gap, H = p.h * m.pitch - m.gap;
    const src = (slot.firstChild || slot).getBoundingClientRect();
    const k0 = Math.min(1, src.width / W);
    const el = ctx.makePieceEl(p, m.cell, m.gap);
    el.classList.add('floating');
    el.style.setProperty('--bev', Math.max(2, Math.round(m.cell * 0.1)) + 'px');
    drag = {
      i, p, el, m, W, H, pid: e.pointerId,
      touch: e.pointerType !== 'mouse',
      x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false,
      px: src.left - (W * (1 - k0)) / 2, py: src.top - (H * (1 - k0)) / 2, s: k0, rot: 0,
      last: performance.now(), target: null, raf: 0, frames: 0,
    };
    setTransform(drag);
    document.body.appendChild(el);
    buildPreview(drag);
    slot.classList.add('dragging');
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    drag.raf = requestAnimationFrame(tick);
    // Son et vibration après la première image, pour ne pas la retarder
    requestAnimationFrame(() => setTimeout(ctx.onPick, 0));
  }

  function onMove(e) {
    const d = drag;
    if (!d || e.pointerId !== d.pid) return;
    e.preventDefault();
    d.x = e.clientX; d.y = e.clientY;
    if (!d.moved && Math.hypot(d.x - d.x0, d.y - d.y0) > DRAG.minMovePx) d.moved = true;
  }

  function tick(t) {
    const d = drag;
    if (!d) return;
    const rawDt = t - d.last;
    const dt = Math.min(50, Math.max(1, rawDt));
    d.last = t;
    if (d.frames++ > 1) ctx.quality.sample(rawDt); // les 2 premières images (prise) ne comptent pas
    const { left, top } = fingerPos(d);
    // Ressort amorti : indépendant du nombre d'images par seconde
    const a = 1 - Math.exp(-dt / DRAG.followMs);
    const vx = (left - d.px) * a;
    d.px += vx;
    d.py += (top - d.py) * a;
    d.s += (1 - d.s) * (1 - Math.exp(-dt / DRAG.scaleMs));
    const tilt = ctx.reduceMotion() ? 0 : DRAG.tilt;
    const targetRot = Math.max(-DRAG.maxTilt, Math.min(DRAG.maxTilt, (vx / dt) * 16 * tilt));
    d.rot += (targetRot - d.rot) * (1 - Math.exp(-dt / 90));
    setTransform(d);
    // L'aimant suit le doigt (pas la pièce animée) : réactif
    const tg = findTarget(d, left, top);
    if ((tg && tg.r + ',' + tg.c) !== (d.target && d.target.r + ',' + d.target.c)) {
      d.target = tg;
      showPreview(d, tg);
    }
    d.raf = requestAnimationFrame(tick);
  }

  function end(e) {
    const d = drag;
    if (!d || e.pointerId !== d.pid) return;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    cancelAnimationFrame(d.raf);
    drag = null;
    // Position exacte au lâcher ; un simple tapotement ne pose rien
    let target = null;
    if (e.type === 'pointerup') {
      d.x = e.clientX; d.y = e.clientY;
      if (!d.moved && Math.hypot(d.x - d.x0, d.y - d.y0) > DRAG.minMovePx) d.moved = true;
      if (d.moved) { const { left, top } = fingerPos(d); target = findTarget(d, left, top); }
    }
    if (target) {
      clearPreview();
      const settle = ctx.reduceMotion() ? 0 : DRAG.settleMs;
      if (settle > 0) {
        // Le coup est joué tout de suite ; la pièce finit seulement sa course par-dessus
        // sa case en s'effaçant (animation gérée par la carte graphique).
        const from = d.el.style.transform;
        const to = `translate3d(${d.m.ox + target.c * d.m.pitch}px, ${d.m.oy + target.r * d.m.pitch}px, 0) rotate(0deg) scale(1)`;
        const anim = d.el.animate([{ transform: from, opacity: 1 }, { transform: to, opacity: 1, offset: 0.7 }, { transform: to, opacity: 0 }],
          { duration: settle / 0.7, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
        anim.onfinish = anim.oncancel = () => d.el.remove();
      } else d.el.remove();
      ctx.onDrop(d.i, target, d.p, settle > 0);
    } else {
      // Retour au plateau d'attente
      clearPreview();
      const slot = ctx.slots()[d.i];
      const sr = slot.getBoundingClientRect();
      const kk = ctx.trayCellSize() / d.m.cell;
      d.px = sr.left + sr.width / 2 - d.W / 2; d.py = sr.top + sr.height / 2 - d.H / 2; d.s = kk; d.rot = 0;
      d.el.style.transition = 'transform .24s cubic-bezier(.3,1.2,.5,1)';
      setTransform(d);
      setTimeout(() => { d.el.remove(); if (!drag || drag.i !== d.i) ctx.slots()[d.i].classList.remove('dragging'); }, 250);
    }
    ctx.quality.evaluate();
  }

  return {
    start,
    // Annule le glisser en cours (bouton retour, app en arrière-plan) : la pièce revient
    cancel() { if (drag) end({ type: 'pointercancel', pointerId: drag.pid }); },
    get index() { return drag ? drag.i : -1; },
    resetPool() { pool.key = ''; },
  };
}
