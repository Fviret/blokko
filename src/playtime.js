// Temps de jeu :
//  - rappel de pause : compte le temps passé à l'écran pendant la session et
//    propose une pause à chaque palier (30 min par défaut), après un coup ;
//  - limite du jour : Blokko n'est jouable que `dailyLimitMin` par jour. Une fois
//    la limite atteinte, la partie est sauvegardée, Blokko se bloque jusqu'à
//    minuit et un Sudoku est proposé à la place (son temps ne compte pas).
//
// ctx : { CFG, T, L, settings, store, buzz, toast, canInterrupt, isAway,
//         onPause, onLock, onUnlock, openSudoku }
export function createPlayTime(ctx) {
  const { T, L, settings, store } = ctx;
  const P = Object.assign({ remindEveryMin: 30, resetAfterAwayMin: 5, choices: [0, 15, 30, 45, 60], dailyLimitMin: 0, warnBeforeMin: 10 }, ctx.CFG.playTime || {});
  const $ = (s) => document.querySelector(s);
  const breakModal = $('#modal-break'), limitModal = $('#modal-limit');
  const MIN = 60000;
  const limitMs = (P.dailyLimitMin | 0) * MIN;
  let skew = 0; // décalage d'horloge pour les tests (console)
  const t = () => performance.now() + skew;
  const everyMs = () => (settings.breakEvery | 0) * MIN;
  const today = () => L.dayKey(new Date());

  const clock = L.createSessionClock({ remindEveryMs: everyMs(), resetAfterAwayMs: P.resetAfterAwayMin * MIN }, t());
  const stats = { moves: 0, lines: 0, points: 0 };
  let lastMoveAt = t();
  let day = store.get('playDay', null); // { day: "2026-11-06", ms, warned }
  if (!day || typeof day.ms !== 'number') day = null;
  let lastTick = t(), locked = false, started = false;

  const fmt = (ms) => {
    const m = Math.floor(Math.max(0, ms) / MIN);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60), r = m % 60;
    return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
  };
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
  const playedMs = () => L.playedToday(day, today());
  const msToMidnight = () => { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); return m - n; };
  // Le temps compte quand Blokko est à l'écran, pas bloqué, et que le Sudoku n'est pas ouvert
  const counting = () => !document.hidden && !locked && !ctx.isAway();

  /* ---------------------------- Temps du jour ---------------------------- */
  function tick(wasCounting = counting()) {
    const n = t();
    day = L.addPlayTime(day, today(), wasCounting ? Math.min(n - lastTick, MIN) : 0);
    lastTick = n;
    store.set('playDay', day);
    if (!limitMs) return;
    if (locked) {
      if (playedMs() < limitMs) unlock(); // minuit est passé
      else renderLimit();
      return;
    }
    const left = limitMs - playedMs();
    if (left <= 0) { if (ctx.canInterrupt()) lock(); }
    else if (P.warnBeforeMin && left <= P.warnBeforeMin * MIN && !day.warned) {
      day.warned = true;
      store.set('playDay', day);
      ctx.toast(fill(T.limitWarn, { t: fmt(left + MIN - 1) }), true);
    }
  }

  function renderLimit() {
    $('#limit-title').textContent = T.limitTitle;
    $('#limit-text').textContent = fill(T.limitText, { t: fmt(limitMs) });
    $('#limit-back').textContent = fill(T.limitBack, { t: fmt(msToMidnight() + MIN - 1) });
  }
  function lock() {
    locked = true;
    if (isOpen()) breakModal.classList.add('hidden');
    ctx.onLock();
    renderLimit();
    limitModal.classList.remove('hidden');
    ctx.buzz([30, 60, 30]);
  }
  function unlock() {
    locked = false;
    lastTick = t();
    limitModal.classList.add('hidden');
    ctx.onUnlock();
  }
  $('#btn-sudoku').textContent = T.limitSudoku;
  $('#btn-sudoku').onclick = () => { limitModal.classList.add('hidden'); ctx.openSudoku(); };

  /* ---------------------------- Rappel de pause ---------------------------- */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      tick(!locked && !ctx.isAway()); // compte les dernières secondes avant de partir
      clock.hide(t());
      return;
    }
    lastTick = t();
    if (clock.show(t())) { stats.moves = stats.lines = stats.points = 0; lastMoveAt = t(); } // nouvelle session
    tick();
  });

  const isOpen = () => !breakModal.classList.contains('hidden');
  function close() { breakModal.classList.add('hidden'); clock.ack(t()); }

  function open(n) {
    $('#break-title').textContent = fill(T.breakTitle, { t: fmt(n * everyMs()) });
    $('#break-text').textContent = T.breakText;
    const lines = [];
    if (stats.moves) lines.push(fill(T.breakStats, { moves: stats.moves, lines: stats.lines, points: stats.points.toLocaleString('fr-FR') }));
    if (limitMs) lines.push(fill(T.breakToday, { t: fmt(playedMs()), max: fmt(limitMs) }));
    $('#break-stats').textContent = lines.join(' · ');
    // Un toucher déjà en cours ne doit pas valider un bouton par erreur
    breakModal.classList.add('arming');
    setTimeout(() => breakModal.classList.remove('arming'), 700);
    breakModal.classList.remove('hidden');
    ctx.buzz([20, 60, 20]);
  }

  function check() {
    if (!started) return;
    tick();
    if (locked || isOpen() || document.hidden || ctx.isAway() || !ctx.canInterrupt()) return;
    const n = clock.dueReminder(t());
    if (n) open(n);
  }

  $('#btn-break-continue').textContent = T.breakContinue;
  $('#btn-break-pause').textContent = T.breakPause;
  $('#btn-break-continue').onclick = close;
  $('#btn-break-pause').onclick = () => { close(); ctx.onPause(); };

  // Toutes les 5 s : temps du jour ; si le joueur ne joue pas depuis un moment, rappel quand même
  setInterval(() => {
    if (!started) return;
    if (t() - lastMoveAt > 15000) check(); else tick();
  }, 5000);

  return {
    choices: P.choices,
    limitMs,
    isOpen, close, fmt,
    isLocked: () => locked,
    isLimitOpen: () => !limitModal.classList.contains('hidden'),
    // Retour du Sudoku : écran de limite si Blokko est encore bloqué
    backFromSudoku() { lastTick = t(); if (locked) { renderLimit(); limitModal.classList.remove('hidden'); } },
    // Au démarrage, une fois le jeu affiché (bloque tout de suite si la limite est déjà atteinte)
    start() { started = true; lastTick = t(); check(); },
    // Après chaque coup joué
    afterMove(lines, points) {
      stats.moves += 1; stats.lines += lines; stats.points += points;
      lastMoveAt = t();
      check();
    },
    addPoints(points) { stats.points += points; },
    // Coup annulé : retiré du bilan de la session
    undoMove(lines, points) {
      stats.moves = Math.max(0, stats.moves - 1);
      stats.lines = Math.max(0, stats.lines - lines);
      stats.points = Math.max(0, stats.points - points);
      lastMoveAt = t();
    },
    sessionMs: () => clock.activeMs(t()),
    todayMs: playedMs,
    setEvery(min) { settings.breakEvery = min; clock.setEvery(min * MIN, t()); },
    // Console : avance de `min` minutes le compteur de session ET celui du jour
    skip(min) {
      skew += min * MIN; lastTick += min * MIN;
      day = L.addPlayTime(day, today(), min * MIN);
      check();
      return { session: fmt(clock.activeMs(t())), today: fmt(playedMs()) };
    },
    // Console : fixe le temps joué aujourd'hui (en minutes)
    setToday(min) {
      day = { day: today(), ms: min * MIN, warned: limitMs - min * MIN <= P.warnBeforeMin * MIN };
      store.set('playDay', day);
      check();
      return fmt(playedMs());
    },
  };
}
