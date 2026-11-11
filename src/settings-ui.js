// Fenêtre des Réglages : construction, choix du joueur, et façons de la fermer
// (croix, glisser la poignée vers le bas, toucher hors de la fenêtre, Échap).
//
// ctx : { CFG, T, settings, save, LEVELS, fmtMult, quality, applyTheme, applyQuality,
//         repaint, newGame, sfx, music, buzz, playTime }
export function createSettingsUI(ctx) {
  const { CFG, T, settings, LEVELS } = ctx;
  const F = CFG.fun || {};
  const $ = (s) => document.querySelector(s);
  const modal = $('#modal-settings');

  const isOpen = () => !modal.classList.contains('hidden');
  const open = () => { build(); modal.classList.remove('hidden'); };
  const close = () => modal.classList.add('hidden');

  // Groupe de boutons à choix unique
  function seg(el, items, cur, onPick) {
    el.innerHTML = '';
    for (const [val, label] of items) {
      const b = document.createElement('button');
      b.textContent = label;
      if (val === cur) b.className = 'on';
      b.onclick = () => onPick(val);
      el.appendChild(b);
    }
  }
  const set = (k, v) => { settings[k] = v; ctx.save(); build(); };

  function build() {
    const tl = $('#theme-list');
    tl.innerHTML = '';
    for (const [id, t] of Object.entries(CFG.themes)) {
      const b = document.createElement('button');
      b.className = 'theme-opt' + (id === settings.theme ? ' on' : '');
      b.style.background = t.board;
      b.style.color = t.text;
      b.innerHTML = `<div class="sw">${t.blocks.slice(0, 5).map((c) => `<i style="background:${c}"></i>`).join('')}</div>${t.name}`;
      b.onclick = () => { set('theme', id); ctx.applyTheme(); ctx.repaint(); };
      tl.appendChild(b);
    }
    seg($('#style-list'), [['flat', 'Plat'], ['bevel', 'Relief'], ['glossy', 'Brillant']], settings.blockStyle, (v) => { set('blockStyle', v); ctx.applyTheme(); });
    seg($('#quality-list'), [['auto', T.qualityAuto], ['high', T.qualityHigh], ['lite', T.qualityLite]], settings.quality, (v) => {
      settings.quality = v;
      if (v === 'auto') ctx.quality.resetAuto(); // nouvelle mesure
      ctx.save(); ctx.applyQuality(); build();
    });
    $('#quality-hint').textContent = settings.quality === 'auto' ? (ctx.quality.autoLite ? T.qualityAutoLite : T.qualityAutoHigh) : '';
    seg($('#size-list'), CFG.boardSizeChoices.map((n) => [n, `${n}×${n}`]), settings.boardSize, (v) => {
      if (v === settings.boardSize) return;
      set('boardSize', v); ctx.newGame(); close();
    });
    if (CFG.startGrid) {
      seg($('#start-list'), [['random', 'Aléatoire'], ['empty', 'Vierge'], ['prefilled', 'Pré-remplie']], settings.startMode, (v) => set('startMode', v));
      seg($('#fill-list'), Object.keys(CFG.startGrid.levels).map((k) => [k, (CFG.startGrid.levelNames || {})[k] || k]), settings.prefillLevel, (v) => set('prefillLevel', v));
      $('#fill-section').classList.toggle('disabled', settings.startMode === 'empty');
    } else $('#start-section').hidden = $('#fill-section').hidden = true;
    if (LEVELS.length > 1) {
      const cur = Math.min(LEVELS.length, Math.max(1, settings.startLevel || 1));
      seg($('#startlevel-list'), LEVELS.map((_, i) => [i + 1, String(i + 1)]), cur, (v) => set('startLevel', v));
      const Lv = LEVELS[cur - 1];
      $('#startlevel-list').style.setProperty('--lv', Lv.color || 'var(--accent)');
      $('#startlevel-name').textContent = `${Lv.name} · ${T.points} ×${String(Lv.scoreMult || 1).replace('.', ',')}`;
    } else $('#level-section').hidden = true;
    const pt = ctx.playTime;
    if (pt) {
      seg($('#break-list'), pt.choices.map((m) => [m, m ? `${m} min` : T.breakOff]), settings.breakEvery, (v) => { pt.setEvery(v); ctx.save(); build(); });
      let txt = T.breakSession.replace('{t}', pt.fmt(pt.sessionMs()));
      if (pt.limitMs) txt += ' · ' + T.breakToday.replace('{t}', pt.fmt(pt.todayMs())).replace('{max}', pt.fmt(pt.limitMs));
      $('#break-session').textContent = txt;
    } else $('#break-section').hidden = true;
    $('#opt-sound').checked = settings.sound;
    $('#opt-music').checked = settings.music;
    $('#opt-haptics').checked = settings.haptics;
    $('#opt-textures').checked = settings.textures;
    $('#opt-fun').checked = settings.fun;
    const fm = ctx.fmtMult;
    const legend = [
      ['symmetry', T.symmetry, (x) => `+${fm(x.mult)} ${T.funPerAxis}`, T.funSymmetryHow],
      ['snugFit', T.snugFit, (x) => `+${fm(x.mult)}`, T.funSnugHow],
      ['crossing', T.crossing, (x) => `+${fm(x.mult)}`, T.funCrossingHow],
      ['monoLine', T.monoLine, (x) => `+${fm(x.mult)}`, T.funMonoHow],
      ['golden', T.golden, (x) => `+${fm(x.multPerBlock)} ${T.funPerBlock}`, T.funGoldenHow],
    ].filter(([k]) => F[k] && F[k].enabled !== false);
    $('#fun-legend').innerHTML = legend.map(([k, name, m, how]) => `<li><b>${name}</b> <em>${m(F[k])}</em><br><span>${how}</span></li>`).join('');
    $('#fun-legend').classList.toggle('off', !settings.fun);
  }

  /* ----------------------------- Interactions ---------------------------- */
  $('#btn-settings').onclick = open;
  $('#btn-close').onclick = close;
  $('#btn-x').onclick = close;
  $('#btn-restart').onclick = () => { close(); ctx.newGame(); };
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  $('#opt-sound').onchange = (e) => { settings.sound = e.target.checked; ctx.save(); if (settings.sound) ctx.sfx.pick(); };
  $('#opt-music').onchange = (e) => { settings.music = e.target.checked; ctx.save(); if (settings.music) ctx.music.start(); else ctx.music.stop(); };
  $('#opt-haptics').onchange = (e) => { settings.haptics = e.target.checked; ctx.save(); ctx.buzz(15); };
  $('#opt-textures').onchange = (e) => { settings.textures = e.target.checked; ctx.save(); ctx.applyTexture(); };
  $('#opt-fun').onchange = (e) => { settings.fun = e.target.checked; ctx.save(); build(); };

  // Glisser l'en-tête vers le bas pour fermer
  const head = $('#settings-head'), sheet = $('#settings-sheet');
  let sw = null;
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#btn-x')) return;
    sw = { y0: e.clientY, t0: performance.now(), dy: 0, pid: e.pointerId };
    try { head.setPointerCapture(e.pointerId); } catch (err) { /* événement simulé */ }
    sheet.classList.add('dragging');
  });
  head.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.pid) return;
    sw.dy = Math.max(0, e.clientY - sw.y0);
    sheet.style.transform = `translateY(${sw.dy}px)`;
    modal.style.background = `rgba(5, 8, 25, ${Math.max(0, 0.55 - sw.dy / 600)})`;
  });
  const endSwipe = (e) => {
    if (!sw || e.pointerId !== sw.pid) return;
    const speed = sw.dy / Math.max(1, performance.now() - sw.t0); // px/ms
    const shut = sw.dy > 90 || (sw.dy > 30 && speed > 0.5);
    sw = null;
    sheet.classList.remove('dragging');
    if (shut) {
      sheet.style.transform = `translateY(${innerHeight}px)`;
      close();
      setTimeout(() => { sheet.style.transform = ''; modal.style.background = ''; }, 260);
    } else {
      sheet.style.transform = '';
      modal.style.background = '';
    }
  };
  head.addEventListener('pointerup', endSwipe);
  head.addEventListener('pointercancel', endSwipe);

  return { open, close, isOpen, build };
}
