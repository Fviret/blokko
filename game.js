/* =====================================================================
 *  BLOKKO — fichier principal (module)
 *  État de la partie, affichage de la grille, déroulé des tours.
 *  Les règles (testées) sont dans logic.js ; le reste est dans src/ :
 *    storage.js  sauvegarde et réglages      audio.js     sons et musique
 *    haptics.js  vibrations                  fx.js        effets de destruction
 *    quality.js  mode économie automatique   drag.js      glisser-déposer
 *    settings-ui.js  fenêtre des Réglages    playtime.js  rappel de pause, limite du jour
 *    sudoku-ui.js    Sudoku proposé quand la limite du jour est atteinte (règles : sudoku.js)
 * ===================================================================== */
import { store, loadSettings, saveSettings } from './src/storage.js';
import { createHaptics } from './src/haptics.js';
import { createQuality } from './src/quality.js';
import { createFx } from './src/fx.js';
import { createAudio } from './src/audio.js';
import { createDrag } from './src/drag.js';
import { createSettingsUI } from './src/settings-ui.js';
import { createPlayTime } from './src/playtime.js';
import { createSudoku } from './src/sudoku-ui.js';
import { deviceName, deviceProfile } from './src/device.js';

const CFG = window.GAME_CONFIG;
const L = window.BlokkoLogic;
const S = CFG.scoring;
const T = CFG.texts;
const F = CFG.fun || {};
const GOLD = L.GOLD;
const $ = (s) => document.querySelector(s);
const now = () => performance.now();

/* ============================ Réglages & modules ============================ */
const settings = loadSettings(CFG);
const save = () => saveSettings(settings);
const reduceMotionMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const reduceMotion = () => !!(reduceMotionMq && reduceMotionMq.matches);

const { HAP, buzz, buzzLines } = createHaptics(settings, CFG.haptics);
const quality = createQuality({ settings, store, cfg: CFG.quality, onChange: () => applyQuality() });
const isLite = () => quality.isLite();
const device = deviceProfile(CFG.devices, deviceName()); // règles propres au téléphone, ou null
const boardEl = $('#board');

// Relance une animation CSS. Les demandes d'un même coup sont regroupées :
// un seul recalcul de mise en page au lieu d'un par élément.
let replayQ = [];
function replay(el, cls, ...others) {
  el.classList.remove(cls, ...others);
  if (!replayQ.length) queueMicrotask(() => {
    const q = replayQ;
    replayQ = [];
    void document.body.offsetWidth;
    q.forEach(([e, c]) => e.classList.add(c));
  });
  replayQ = replayQ.filter(([e]) => e !== el);
  replayQ.push([el, cls]);
}
const fx = createFx({ boardEl, isLite, reduceMotion, replay, cfg: CFG.effects });
const { prewarm, sfx, music } = createAudio({ settings, isLite, cfg: CFG.music });

/* ================================= État ================================= */
const LEVELS = (CFG.difficulty && CFG.difficulty.levels) || [{ name: '', sizeBias: 0, hardPick: 1, extraWeight: 0, scoreMult: 1 }];
const GEN = Object.assign({ budgetMs: 30, challengeBudgetMs: 90 }, CFG.generation || {});
let N, board, tray, score, combo, movesSinceClear, gameOver, bestAtStart;
let round = 0, challenge = false, level = 0;
let texture = null; // texture des blocs de la partie en cours (tirée au hasard)
let best = store.get('best', 0);
let bestLevel = store.get('bestLevel', 0);
let bag = [], challengeBag = [];
let busy = false; // vrai pendant la préparation d'un nouveau lot (une image)
const undo = L.createUndo(); // état d'avant le dernier coup
let turnTimers = []; // annonces et effets différés du dernier coup (arrêtés si on l'annule)
const later = (fn, ms) => { turnTimers.push(setTimeout(fn, ms)); };
const clearing = new Map(); // "r,c" -> { color, id } pendant l'animation d'effacement
let clearId = 0;
const justPlaced = new Set(); // cases qui jouent l'animation « pop » de pose

const lvl = () => LEVELS[Math.min(level, LEVELS.length - 1)];
const theme = () => CFG.themes[settings.theme];
const funOn = (k) => settings.fun && F[k] && F[k].enabled !== false;
const colorOf = (i) => { if (i === GOLD) return (F.golden && F.golden.color) || '#ffd23f'; const b = theme().blocks; return b[i % b.length]; };
const fmtMult = (x) => String(+x.toFixed(2)).replace('.', ',');
const canPlace = (p, r, c) => L.canPlace(board, p, r, c);
const fitsAnywhere = (p) => L.fitsAnywhere(board, p);

function buildBags() {
  ({ bag, challengeBag } = L.buildBags(CFG.pieces, (CFG.challenge || {}).extraPieces, lvl(), N, (CFG.challenge || {}).minCells || 4));
}

// Règles du coup pour logic.resolveMove (bonus surprises actifs, multiplicateur du niveau)
function rules() {
  const fun = {};
  if (settings.fun) for (const k of ['snugFit', 'crossing', 'monoLine', 'golden', 'symmetry']) if (funOn(k)) fun[k] = F[k];
  return { scoring: S, keepMoves: S.comboKeepMoves, levelMult: lvl().scoreMult || 1, fun };
}

function makePiece(usedColors, s) {
  const nb = theme().blocks.length;
  let color = Math.floor(Math.random() * nb);
  for (let i = 0; i < 6 && usedColors.includes(color); i++) color = Math.floor(Math.random() * nb);
  usedColors.push(color);
  if (funOn('golden') && Math.random() < (F.golden.chance || 0)) color = GOLD; // pièce dorée !
  return { cells: s.cells, w: s.w, h: s.h, color };
}

// Nouveau lot : toujours faisable, calcul limité dans le temps (voir logic.generateShapes)
function generateTray() {
  round += 1;
  // Même coup rejoué après une annulation : même lot
  const known = undo.knownLot(board, round);
  if (known) { tray = known.tray; challenge = known.challenge; return; }
  const lv = lvl(), ch = CFG.challenge || {};
  const gen = L.generateShapes({
    g: L.toGrid(board), N, bag, challengeBag, trayCount: CFG.trayCount,
    round, every: ch.every, pick: lv.hardPick, attempts: CFG.solverAttempts,
    challengeAttempts: lv.challengeAttempts || ch.attempts, cap: ch.solutionCap,
    solvable: CFG.solvable, fairness: CFG.fairness, solverBudget: CFG.solverBudget,
    budgetMs: GEN.budgetMs, challengeBudgetMs: GEN.challengeBudgetMs,
  });
  challenge = gen.challenge;
  const used = [];
  tray = gen.shapes.map((s) => makePiece(used, s));
}

/* ================================ Affichage ================================ */
const trayEl = $('#tray'), scoreEl = $('#score'), bestEl = $('#best');
const comboEl = $('#combo'), comboBox = $('#combo-box'), gaugeFill = $('#combo-gauge i');
const fxEl = $('#fx'), toastEl = $('#toast'), roundEl = $('#round'), levelEl = $('#level');
let cellEls = [], slots = [];

function buildBoard() {
  drag.resetPool();
  document.documentElement.style.setProperty('--n', N);
  boardEl.innerHTML = '';
  cellEls = [];
  for (let r = 0; r < N; r++) {
    const row = [];
    for (let c = 0; c < N; c++) { const d = document.createElement('div'); d.className = 'cell'; boardEl.appendChild(d); row.push(d); }
    cellEls.push(row);
  }
  trayEl.style.setProperty('--tray-count', CFG.trayCount);
  trayEl.dataset.label = T.challengeLabel || 'DÉFI';
  trayEl.innerHTML = '';
  slots = [];
  for (let i = 0; i < CFG.trayCount; i++) {
    const s = document.createElement('div');
    s.className = 'slot';
    s.addEventListener('pointerdown', (e) => drag.start(i, e));
    trayEl.appendChild(s);
    slots.push(s);
  }
}

function measure() {
  const a = cellEls[0][0].getBoundingClientRect();
  const b = cellEls[0][1].getBoundingClientRect();
  return { ox: a.left, oy: a.top, cell: a.width, pitch: b.left - a.left, gap: b.left - a.right };
}

function paint() {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const el = cellEls[r][c], k = r + ',' + c, v = board[r][c];
    let cls = 'cell', color = null;
    if (v != null) { cls += v === GOLD ? ' blk gold' : ' blk'; color = colorOf(v); } else if (clearing.has(k)) { cls += ' blk clearing'; color = clearing.get(k).color; }
    if (justPlaced.has(k) && v != null) cls += ' pop';
    // On ne touche au DOM que si quelque chose a changé
    if (el._cls !== cls) { el.className = cls; el._cls = cls; }
    if (el._col !== color) { if (color) el.style.setProperty('--c', color); else el.style.removeProperty('--c'); el._col = color; }
  }
}

function updateBevel() {
  const m = cellEls[0][0].getBoundingClientRect().width;
  boardEl.style.setProperty('--bev', Math.max(2, Math.round(m * 0.1)) + 'px');
}

function makePieceEl(p, cell, gap) {
  const el = document.createElement('div');
  el.className = 'piece';
  el.style.gridTemplateColumns = `repeat(${p.w}, ${cell}px)`;
  el.style.gridTemplateRows = `repeat(${p.h}, ${cell}px)`;
  el.style.gap = gap + 'px';
  el.style.setProperty('--c', colorOf(p.color));
  if (p.color === GOLD) el.classList.add('gold-piece');
  el.style.setProperty('--bev', Math.max(1.5, Math.round(cell * 0.1)) + 'px');
  for (const [r, c] of p.cells) {
    const b = document.createElement('div');
    b.className = p.color === GOLD ? 'blk gold' : 'blk';
    b.style.gridRow = r + 1;
    b.style.gridColumn = c + 1;
    el.appendChild(b);
  }
  return el;
}

function trayCellSize() {
  const m = measure();
  const sw = slots[0].clientWidth, sh = slots[0].clientHeight;
  return Math.max(8, Math.floor(Math.min(m.cell * 0.6, (sw - 10) / 4 - 2, (sh - 10) / 4 - 2)));
}

function renderTray(spawn, keep = false) {
  trayEl.classList.toggle('challenge', challenge);
  renderRound();
  // keep : mêmes pièces qu'avant le coup, on retire celle qui est posée sans redessiner les autres
  if (keep) {
    tray.forEach((p, i) => {
      if (!p) { slots[i].innerHTML = ''; slots[i].className = 'slot'; } else slots[i].classList.toggle('nofit', !fitsAnywhere(p));
    });
    return;
  }
  // Toutes les lectures de taille AVANT les modifications du DOM (un seul calcul de mise en page)
  const tc = trayCellSize();
  const sw = slots[0].clientWidth, sh = slots[0].clientHeight;
  const toSpawn = [];
  tray.forEach((p, i) => {
    const s = slots[i];
    s.innerHTML = '';
    // La pièce en cours de déplacement reste masquée dans son emplacement
    s.className = drag.index === i ? 'slot dragging' : 'slot';
    if (!p) return;
    const size = Math.max(8, Math.floor(Math.min(tc, (sw - 8) / p.w - 2, (sh - 8) / p.h - 2)));
    s.appendChild(makePieceEl(p, size, 2));
    if (!fitsAnywhere(p)) s.classList.add('nofit');
    if (spawn) toSpawn.push(s);
  });
  if (toSpawn.length) { void trayEl.offsetWidth; toSpawn.forEach((s) => s.classList.add('spawn')); }
}

let shownScore = 0, scoreAnim = 0;
function renderScore(animate) {
  bestEl.textContent = best;
  cancelAnimationFrame(scoreAnim);
  if (!animate) { shownScore = score; scoreEl.textContent = score; return; }
  const from = shownScore, to = score, t0 = now(), dur = 450;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    shownScore = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    scoreEl.textContent = shownScore;
    if (k < 1) scoreAnim = requestAnimationFrame(step);
  };
  scoreAnim = requestAnimationFrame(step);
  replay(scoreEl, 'bump');
}
function renderRound() {
  const ch = CFG.challenge;
  if (!ch || !ch.every) { roundEl.textContent = ''; return; }
  if (challenge) { roundEl.textContent = T.challengeNow; roundEl.classList.add('hot'); return; }
  roundEl.classList.remove('hot');
  const left = ch.every - (round % ch.every);
  roundEl.textContent = `${T.round} ${round} · ` + (left === 1 ? T.challengeNext : `${T.challengeIn} ${left}`);
}
// Jauge de combo : pleine après une ligne, perd un cran à chaque coup sans ligne
let lastCombo = 0;
function renderCombo() {
  const life = combo ? Math.max(0, 1 - movesSinceClear / S.comboKeepMoves) : 0;
  comboBox.classList.toggle('on', combo >= 1);
  comboBox.classList.toggle('hot', combo >= music.accelFrom);
  gaugeFill.style.transform = `scaleX(${life})`;
  if (combo >= 1) comboEl.textContent = `${T.combo} ×${combo}`;
  if (combo > lastCombo) replay(comboBox, 'up');
  lastCombo = combo;
  music.tempo(combo);
}
// Textures des blocs : tirées au hasard, indépendantes du niveau (classe tex-xxx sur <body>)
const TEX = Object.assign({ changeOnLevelUp: true, list: {} }, CFG.textures || {});
const TEX_KEYS = Object.keys(TEX.list);
const newTexture = () => { texture = L.pickTexture(TEX_KEYS, texture); };
function applyTexture() {
  for (const c of [...document.body.classList]) if (c.startsWith('tex-')) document.body.classList.remove(c);
  if (settings.textures && texture) document.body.classList.add('tex-' + texture);
}
function renderLevel(pulse) {
  const Lv = lvl();
  levelEl.querySelector('.lv-num').textContent = `${T.levelShort} ${level + 1}`;
  levelEl.querySelector('.lv-name').textContent = Lv.name;
  levelEl.querySelector('.lv-pips').innerHTML = LEVELS.map((_, i) => `<i class="${i <= level ? 'on' : ''}"></i>`).join('');
  levelEl.style.setProperty('--lv', Lv.color || 'var(--accent)');
  if (pulse) replay(levelEl, 'up');
}

function popup(text, x, y) {
  const d = document.createElement('div');
  d.className = 'popup';
  d.textContent = text;
  d.style.left = x + 'px';
  d.style.top = y + 'px';
  fxEl.appendChild(d);
  setTimeout(() => d.remove(), 950);
}

// Annonces : elles s'enchaînent, accélèrent s'il y en a plusieurs et ne s'accumulent pas.
// important = true : jamais supprimée (défi, niveau, grille nette...)
const toastQ = [];
let toastBusy = false;
function toast(text, important = false) {
  if (toastQ.length >= 3) {
    const i = toastQ.findIndex((q) => !q.important);
    if (i >= 0) toastQ.splice(i, 1);
    else if (!important) return;
  }
  toastQ.push({ text, important });
  if (!toastBusy) nextToast();
}
function nextToast() {
  const q = toastQ.shift();
  if (q == null) { toastBusy = false; return; }
  toastBusy = true;
  toastEl.textContent = q.text;
  replay(toastEl, 'show');
  setTimeout(nextToast, toastQ.length ? 560 : 850);
}

/* ================================ Un coup ================================ */
const bonusText = (b) => ({
  snugFit: T.snugFit,
  crossing: T.crossing,
  monoLine: T.monoLine + (b.n > 1 ? ` x${b.n}` : ''),
  golden: `${T.golden} ×${b.n}`,
  symmetry: b.n === 1 ? T.symmetry : b.n === 2 ? T.symmetry2 : T.symmetryN,
}[b.type]);

function place(i, r0, c0) {
  const p = tray[i];
  const res = L.resolveMove(board, p, r0, c0, { combo, movesSinceClear }, rules());
  const m = measure();
  undo.record({ board, tray, score, combo, movesSinceClear, round, challenge, level, texture, best, bestLevel, lines: res.lines });
  turnTimers = [];
  tray[i] = null;
  board = res.board;
  combo = res.combo;
  movesSinceClear = res.movesSinceClear;

  const restart = [];
  if (res.lines > 0) {
    // Animation d'effacement : chaque effacement ne retire que ses propres cases
    const id = ++clearId, keys = [], shards = [];
    for (const { r, c, v } of res.cleared) {
      const k = r + ',' + c, col = colorOf(v);
      if (clearing.has(k)) restart.push(cellEls[r][c]); // case réeffacée : on relance son animation
      clearing.set(k, { color: col, id });
      keys.push(k);
      shards.push({ x: m.ox + c * m.pitch + m.cell / 2, y: m.oy + r * m.pitch + m.cell / 2, color: col });
    }
    setTimeout(() => { keys.forEach((k) => { const e = clearing.get(k); if (e && e.id === id) clearing.delete(k); }); paint(); }, CFG.clearAnimMs + 20);
    // Effets : éclats, flash, secousse, boum, vibration
    fx.burst(shards, Math.min(1.8, 0.8 + 0.2 * res.lines + (res.perfect ? 0.4 : 0)), m.cell);
    fx.flashLines(m, N, res.rows, res.cols, res.perfect);
    fx.shake(res.lines);
    sfx.clear(res.lines, combo);
    buzzLines(res.lines);
    if (res.perfect) toast(T.perfect, true);
    else if (res.lines >= 2 || combo >= 2) toast(T.lines[Math.min(res.lines, T.lines.length - 1)] || T.lines[T.lines.length - 1]);
  } else {
    sfx.place();
    buzz(HAP.place);
  }

  if (res.bonuses.length) {
    res.bonuses.forEach((b) => toast(`${bonusText(b)} +${fmtMult(b.mult)}`));
    sfx.bonus(res.bonuses.length);
    if (!res.lines) buzz([15, 25, 15]); // sinon on garde la vibration des lignes
    if (res.symAxes.length) fx.flashSymmetry(res.symAxes);
  }

  score += res.gained;
  if (score > best) { best = score; store.set('best', best); }
  popup('+' + res.gained + (res.funMult > 1 ? `  ×${fmtMult(res.funMult)}` : ''), m.ox + (c0 + p.w / 2) * m.pitch, m.oy + (r0 + p.h / 2) * m.pitch);

  paint();
  if (restart.length) {
    restart.forEach((el) => { el.style.animation = 'none'; });
    void boardEl.offsetWidth;
    restart.forEach((el) => { el.style.animation = ''; });
  }
  renderScore(true);
  renderCombo();

  // On peut attraper la pièce suivante tout de suite ; seul un nouveau lot
  // demande d'attendre une image, le temps de le préparer.
  const refill = tray.every((x) => x == null);
  if (refill) busy = true;
  requestAnimationFrame(() => setTimeout(() => { finishTurn(res.lines, refill); busy = false; renderUndo(); playTime.afterMove(res.lines, res.gained); }, 0));
}

// Fin du tour, exécutée après l'affichage de la pièce posée
function finishTurn(lines, refill) {
  let spawn = false;
  if (refill) {
    const fin = L.finishRound({ challenge, level, levelCount: LEVELS.length, challengeBonus: (CFG.challenge || {}).bonus, levelMult: lvl().scoreMult || 1 });
    if (challenge) {
      score += fin.bonus;
      playTime.addPoints(fin.bonus);
      if (score > best) { best = score; store.set('best', best); }
      renderScore(true);
      const t0 = lines ? 700 : 0;
      later(() => toast(T.challengeDone + (fin.bonus ? ` +${fin.bonus}` : ''), true), t0);
      sfx.clear(4, 4);
      if (fin.levelUp) {
        level = fin.level;
        if (level > bestLevel) { bestLevel = level; store.set('bestLevel', bestLevel); }
        buildBags();
        later(levelUpFx, t0 + 1200);
      }
    }
    generateTray();
    spawn = true;
    if (challenge) later(() => { toast(T.challenge, true); sfx.challenge(); buzz([30, 40, 30]); }, lines ? 700 : 300);
  }
  renderTray(spawn, !refill);
  if (L.isGameOver(board, tray)) endGame();
  else saveGame();
}

/* ======================== Annuler le dernier coup ======================== */
const undoBtn = $('#btn-undo'), overUndoBtn = $('#btn-over-undo');
const canUndo = () => undo.canUndo() && !busy && drag.index < 0 && !playTime.isLocked();
function renderUndo() {
  undoBtn.disabled = !undo.canUndo();
  overUndoBtn.hidden = !undo.canUndo();
}
function undoMove() {
  if (!canUndo()) return;
  const points = score, s = undo.undo({ board, tray, round, challenge });
  turnTimers.forEach(clearTimeout);
  turnTimers = [];
  toastQ.length = 0;
  ({ board, tray, score, combo, movesSinceClear, round, challenge, level, texture } = s);
  // Un record battu par le coup annulé ne compte pas
  if (best !== s.best) { best = s.best; store.set('best', best); }
  if (bestLevel !== s.bestLevel) { bestLevel = s.bestLevel; store.set('bestLevel', bestLevel); }
  gameOver = false;
  $('#modal-over').classList.add('hidden');
  clearing.clear();
  justPlaced.clear();
  buildBags();
  applyTexture();
  paint();
  renderTray(false);
  renderScore(false);
  renderCombo();
  renderLevel(false);
  renderUndo();
  playTime.undoMove(s.lines, points - score);
  saveGame();
  toast(T.undone);
  sfx.pick();
  buzz(HAP.pickup);
}

function levelUpFx() {
  toast(`${T.level} ${level + 1} : ${lvl().name}`, true);
  if (TEX.changeOnLevelUp && TEX_KEYS.length > 1) {
    newTexture();
    applyTexture();
    if (settings.textures) toast(`${T.newTexture} ${TEX.list[texture]}`, true);
    saveGame();
  }
  sfx.levelUp();
  buzz([20, 30, 20, 30, 60]);
  renderLevel(true);
}

/* ================================ Partie ================================ */
function saveGame() {
  store.set('game', { N, board, tray, score, combo, movesSinceClear, bestAtStart, round, challenge, level, texture, undoUsed: undo.usedRound() });
}

function shouldPrefill() {
  const sg = CFG.startGrid;
  if (!sg) return false;
  if (settings.startMode === 'prefilled') return true;
  if (settings.startMode === 'empty') return false;
  return Math.random() < (sg.chance ?? 0.5);
}

function newGame() {
  N = settings.boardSize;
  level = Math.max(0, Math.min(LEVELS.length - 1, (settings.startLevel || 1) - 1));
  buildBags();
  board = Array.from({ length: N }, () => Array(N).fill(null));
  if (shouldPrefill()) {
    const sg = CFG.startGrid;
    const [lo, hi] = sg.levels[settings.prefillLevel] || [0.2, 0.3];
    if (L.prefillBoard(board, { lo, hi, maxPieceCells: sg.maxPieceCells || 4, singleRatio: sg.singleRatio ?? 0.3 }, bag, theme().blocks.length)) {
      setTimeout(() => toast(T.prefilled), 350);
    }
  }
  score = 0; combo = 0; movesSinceClear = 0; gameOver = false; bestAtStart = best; round = 0; lastCombo = 0; challenge = false;
  undo.reset();
  turnTimers.forEach(clearTimeout);
  turnTimers = [];
  renderUndo();
  newTexture();
  applyTexture();
  clearing.clear();
  buildBoard();
  updateBevel();
  generateTray();
  paint();
  renderTray(true);
  renderScore(false);
  renderCombo();
  renderLevel(false);
  $('#modal-over').classList.add('hidden');
  saveGame();
}

function resume() {
  const g = store.get('game', null);
  if (!g) return false;
  // Sauvegarde coupée, ancienne version... : on repart sur une partie neuve (le record est gardé)
  if (!L.isValidSave(g, settings.boardSize, CFG.trayCount)) { store.del('game'); return false; }
  N = g.N;
  board = g.board; tray = g.tray; score = g.score | 0; combo = g.combo | 0; movesSinceClear = g.movesSinceClear | 0;
  bestAtStart = g.bestAtStart ?? best;
  round = g.round | 0; challenge = !!g.challenge;
  undo.reset(g.undoUsed ?? null); // déjà annulé pendant ce tour : reste vrai après relance
  renderUndo();
  level = Math.min(LEVELS.length - 1, g.level | 0);
  texture = TEX.list[g.texture] ? g.texture : null;
  if (!texture) newTexture();
  applyTexture();
  lastCombo = combo;
  buildBags();
  gameOver = false;
  buildBoard();
  updateBevel();
  paint();
  renderTray(true);
  renderScore(false);
  renderCombo();
  renderLevel(false);
  if (L.isGameOver(board, tray)) endGame();
  return true;
}

function endGame() {
  gameOver = true;
  music.stop(0.6);
  store.del('game');
  const isRecord = score > bestAtStart;
  renderUndo();
  later(() => {
    sfx.over();
    buzz([40, 60, 80]);
    $('#over-title').textContent = T.gameOver;
    $('#over-score').textContent = score;
    const rec = $('#over-record');
    rec.textContent = isRecord ? T.newRecord : `${T.best} : ${best}`;
    rec.classList.toggle('new', isRecord);
    $('#over-level').textContent = `${T.levelReached} : ${T.levelShort} ${level + 1} · ${lvl().name}`
      + (bestLevel > 0 ? ` (${T.levelBest} : ${T.levelShort} ${bestLevel + 1})` : '');
    $('#modal-over').classList.remove('hidden');
  }, 650);
}

/* ============================ Thème & qualité ============================ */
function applyTheme() {
  const t = theme();
  const root = document.documentElement.style;
  for (const k of ['bg', 'board', 'cell', 'text', 'muted', 'accent', 'panel']) root.setProperty('--' + k, t[k]);
  root.setProperty('--clear-ms', CFG.clearAnimMs + 'ms');
  document.body.classList.toggle('glow', !!t.glow);
  document.body.classList.remove('style-flat', 'style-bevel', 'style-glossy');
  document.body.classList.add('style-' + settings.blockStyle);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.board);
}
function applyQuality() {
  document.body.classList.toggle('lite', isLite());
  fx.resize();
}

/* ======================== Glisser-déposer & Réglages ======================== */
// Annonce du mode économie quand il s'active tout seul
const qualityForDrag = Object.assign(Object.create(quality), {
  sample: (dt) => quality.sample(dt),
  evaluate: () => { const switched = quality.evaluate(); if (switched) toast(T.liteOn, true); return switched; },
});
const drag = createDrag({
  CFG, reduceMotion, quality: qualityForDrag,
  getN: () => N,
  getTray: () => tray,
  isBlocked: () => gameOver || busy || playTime.isLocked(),
  slots: () => slots,
  measure, makePieceEl, colorOf, canPlace, trayCellSize,
  linesIfPlaced: (p, r, c) => L.linesIfPlaced(board, p, r, c),
  onPick: () => { sfx.pick(); buzz(HAP.pickup); },
  deviceDrag: device && device.drag,
  onDrop: (i, t, p, settling) => {
    // La pièce qui glisse jusqu'à sa case remplace l'animation « pop »
    if (!settling) p.cells.forEach(([r, c]) => justPlaced.add((t.r + r) + ',' + (t.c + c)));
    place(i, t.r, t.c);
    setTimeout(() => justPlaced.clear(), 260);
  },
});

// Sudoku : proposé quand le temps de Blokko du jour est écoulé
const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
const sudoku = createSudoku({ CFG, T, S: window.SudokuLogic, store, buzz, onClose: () => playTime.backFromSudoku() });

// Temps de jeu : rappel de pause et limite du jour
const playTime = createPlayTime({
  CFG, T, L, settings, store, buzz, toast,
  canInterrupt: () => drag.index < 0 && !busy && !settingsUI.isOpen(),
  isAway: () => sudoku.isOpen(),
  onPause: () => {
    if (!gameOver) saveGame();
    music.stop(0.3);
    toast(T.breakSaved, true);
    if (CapApp && CapApp.minimizeApp) setTimeout(() => CapApp.minimizeApp(), 900);
  },
  onLock: () => {
    drag.cancel();
    if (!gameOver) saveGame();
    music.stop(0.3);
    settingsUI.close();
  },
  onUnlock: () => toast(T.limitReturn, true),
  openSudoku: () => sudoku.open(),
});

const settingsUI = createSettingsUI({
  CFG, T, settings, save, LEVELS, fmtMult, quality, applyTheme, applyQuality, applyTexture,
  repaint: () => { paint(); renderTray(false); },
  newGame, sfx, music, buzz, playTime,
});
$('#btn-again').onclick = () => newGame();
$('#btn-again').textContent = T.playAgain;
undoBtn.onclick = undoMove;
undoBtn.setAttribute('aria-label', T.undo);
overUndoBtn.onclick = undoMove;
overUndoBtn.textContent = T.undo;

/* ====================== Système : retour, fond, musique ====================== */
// Bouton retour Android : ferme ce qui est ouvert, puis met l'app en arrière-plan (partie sauvegardée)
if (CapApp && CapApp.addListener) {
  CapApp.addListener('backButton', () => {
    if (sudoku.isOpen()) { sudoku.close(); return; }
    if (playTime.isOpen()) { playTime.close(); return; }
    if (settingsUI.isOpen()) { settingsUI.close(); return; }
    if (drag.index >= 0) { drag.cancel(); return; }
    if (!gameOver) saveGame();
    if (CapApp.minimizeApp) CapApp.minimizeApp(); else if (CapApp.exitApp) CapApp.exitApp();
  });
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  music.stop(0.05);
  drag.cancel(); // la pièce en main revient dans le plateau d'attente
});
// La musique démarre APRÈS l'image du toucher (créer le moteur audio prend du temps)
document.addEventListener('pointerdown', () => {
  const quiet = () => gameOver || playTime.isLocked() || sudoku.isOpen();
  if (!music.on && settings.music && !quiet()) setTimeout(() => { if (!quiet()) music.start(); }, 180);
}, true);
setTimeout(prewarm, 600);

let resizeT = 0;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { updateBevel(); paint(); renderTray(false); fx.resize(); }, 80); });

/* ================================ Démarrage ================================ */
document.title = CFG.title;
$('#title').textContent = CFG.title;
applyTheme();
applyQuality();
let resumed = false;
try { resumed = resume(); } catch (e) { store.del('game'); resumed = false; } // filet de sécurité
if (!resumed) newGame();
playTime.start(); // bloque tout de suite si le temps du jour est déjà écoulé

/* ========================= Outils de test (console) =========================
 * Disponibles en développement (serveur local, port 8080) ou si
 * localStorage « blokko:debug » vaut true. Absents de l'app publiée.
 * ============================================================================ */
if (CFG.debugTools || location.port === '8080' || store.get('debug', false)) {
  const randomBoard = (fill) => {
    const b = Array.from({ length: N }, () => Array.from({ length: N }, () => (Math.random() < fill ? 0 : null)));
    for (let r = 0; r < N; r++) if (b[r].every((v) => v != null)) b[r][Math.floor(Math.random() * N)] = null;
    for (let c = 0; c < N; c++) if (b.every((row) => row[c] != null)) b[Math.floor(Math.random() * N)][c] = null;
    return b;
  };
  window.blokko = {
    state: () => ({ N, board, tray, score, combo, movesSinceClear, best, level, round, challenge, texture, lite: isLite(), music: music.on, device: device && device.key, musicSpeed: +music.speed.toFixed(2) }),
    newGame,
    toast,
    playTime: (min) => playTime.skip(min),       // avance les compteurs de session et du jour
    setToday: (min) => playTime.setToday(min),   // fixe le temps joué aujourd'hui (minutes)
    sudoku: () => sudoku.open(),
    toastQueue: () => toastQ.map((q) => q.text),
    solve: () => L.solve(L.toGrid(board), N, tray),
    setLevel(n) { level = Math.max(0, Math.min(LEVELS.length - 1, n - 1)); buildBags(); renderLevel(true); saveGame(); return lvl().name; },
    skipToChallenge() { const e = CFG.challenge.every; round = Math.ceil((round + 1) / e) * e - 1; renderRound(); saveGame(); return round; },
    // Temps de génération des lots (pire cas) et faisabilité, sur grilles aléatoires
    stressTest(runs = 200, fill = 0.55) {
      const saved = { board, tray, round, challenge };
      let ok = 0, ms = 0;
      for (let k = 0; k < runs; k++) {
        board = randomBoard(fill);
        const t0 = now();
        generateTray();
        ms = Math.max(ms, now() - t0);
        if (L.solve(L.toGrid(board), N, tray)) ok++;
      }
      board = saved.board; tray = saved.tray; round = saved.round; challenge = saved.challenge;
      return { runs, solvable: ok, worstMs: Math.round(ms) };
    },
    // Déclenche les effets de destruction sans modifier la partie (pour régler les effets)
    demoBurst(lines = 2) {
      const m = measure(), rows = [], shards = [];
      for (let i = 0; i < lines; i++) rows.push(2 + i);
      rows.forEach((r) => { for (let c = 0; c < N; c++) shards.push({ x: m.ox + c * m.pitch + m.cell / 2, y: m.oy + r * m.pitch + m.cell / 2, color: colorOf(c) }); });
      fx.burst(shards, Math.min(1.8, 0.8 + 0.2 * lines), m.cell); fx.flashLines(m, N, rows, [], false); fx.shake(lines); sfx.clear(lines, 1); buzzLines(lines);
      return fx.count();
    },
  };
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
