// Tests du déroulé d'un tour et de parties complètes simulées : `npm test`
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('../logic.js');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'config.js'), 'utf8'), ctx);
const CFG = ctx.window.GAME_CONFIG;
const LEVELS = CFG.difficulty.levels;

const empty = (n = 8) => Array.from({ length: n }, () => Array(n).fill(null));
const piece = (rows, color = 0) => { const cells = L.parseShape(rows); return { cells, ...L.sizeOf(cells), color }; };
const fullRules = (levelMult = 1) => ({
  scoring: CFG.scoring, keepMoves: CFG.scoring.comboKeepMoves, levelMult,
  fun: { snugFit: CFG.fun.snugFit, crossing: CFG.fun.crossing, monoLine: CFG.fun.monoLine, golden: CFG.fun.golden, symmetry: CFG.fun.symmetry },
});
const noFun = { scoring: CFG.scoring, keepMoves: CFG.scoring.comboKeepMoves };

/* ------------------------------ Un coup ----------------------------- */
test('coup : pose simple, le plateau d\'origine n\'est pas modifié', () => {
  const b = empty();
  const res = L.resolveMove(b, piece(['XX']), 3, 3, { combo: 0, movesSinceClear: 0 }, noFun);
  assert.equal(res.board[3][3], 0);
  assert.equal(b[3][3], null, 'plateau d\'origine intact');
  assert.equal(res.lines, 0);
  assert.equal(res.gained, 2);
});

test('coup : ligne + colonne, case d\'intersection effacée une seule fois', () => {
  const b = empty();
  for (let c = 0; c < 7; c++) b[0][c] = 2;
  for (let r = 1; r < 8; r++) b[r][7] = 2;
  b[5][2] = 1;
  const res = L.resolveMove(b, piece(['X'], 2), 0, 7, { combo: 0, movesSinceClear: 0 }, fullRules());
  assert.equal(res.lines, 2);
  assert.equal(res.cleared.length, 15, '8 + 8 - 1 case commune');
  assert.equal(res.board[5][2], 1, 'le reste du plateau est conservé');
  // Croisement +0,5 et 2 lignes unies +2 : 41 × 3,5 = 144 (vérifié en jeu)
  assert.deepEqual(res.bonuses.map((x) => x.type).sort(), ['crossing', 'monoLine']);
  assert.equal(res.gained, 144);
  assert.equal(res.combo, 1);
});

test('coup : grille nette', () => {
  const b = empty();
  for (let c = 0; c < 7; c++) b[4][c] = 1;
  const res = L.resolveMove(b, piece(['X']), 4, 7, { combo: 0, movesSinceClear: 0 }, noFun);
  assert.equal(res.perfect, true);
  assert.equal(res.gained, 1 + 10 + CFG.scoring.perfectClear);
});

test('coup : symétrie détectée sur le plateau final', () => {
  const b = empty();
  b[0][0] = 1; b[0][1] = 1;
  const res = L.resolveMove(b, piece(['XX']), 0, 6, { combo: 0, movesSinceClear: 0 }, fullRules());
  assert.deepEqual(res.symAxes, ['v']);
  assert.equal(res.gained, Math.round(2 * 1.25));
});

test('coup : bonus désactivés = aucun bonus', () => {
  const b = empty();
  b[0][0] = 1; b[0][1] = 1;
  const res = L.resolveMove(b, piece(['XX']), 0, 6, { combo: 0, movesSinceClear: 0 }, noFun);
  assert.equal(res.bonuses.length, 0);
  assert.equal(res.funMult, 1);
});

test('coup : le multiplicateur de niveau s\'applique', () => {
  const b = empty();
  const r1 = L.resolveMove(b, piece(['XXX']), 0, 0, { combo: 0, movesSinceClear: 0 }, noFun);
  const r2 = L.resolveMove(b, piece(['XXX']), 0, 0, { combo: 0, movesSinceClear: 0 }, Object.assign({}, noFun, { levelMult: 2.5 }));
  assert.equal(r2.gained, Math.round(r1.gained * 2.5));
});

/* --------------------------- Fin de tour ---------------------------- */
test('défi : tous les N tours seulement', () => {
  const every = CFG.challenge.every;
  assert.equal(L.isChallengeRound(every, every), true);
  assert.equal(L.isChallengeRound(every * 3, every), true);
  assert.equal(L.isChallengeRound(every - 1, every), false);
  assert.equal(L.isChallengeRound(0, every), false);
  assert.equal(L.isChallengeRound(every, 0), false, 'défis désactivés');
});

test('défi réussi : bonus et montée de niveau, plafonnée au dernier niveau', () => {
  const base = { challenge: true, levelCount: LEVELS.length, challengeBonus: 150, levelMult: 1.2 };
  assert.deepEqual(L.finishRound({ ...base, level: 0 }), { bonus: 180, levelUp: true, level: 1 });
  assert.deepEqual(L.finishRound({ ...base, level: LEVELS.length - 1 }), { bonus: 180, levelUp: false, level: LEVELS.length - 1 });
  assert.deepEqual(L.finishRound({ ...base, challenge: false, level: 2 }), { bonus: 0, levelUp: false, level: 2 });
});

test('fin de partie : quand aucune pièce restante ne rentre', () => {
  const b = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 0 : null)));
  assert.equal(L.isGameOver(b, [null, piece(['XX']), null]), true);
  assert.equal(L.isGameOver(b, [piece(['X']), piece(['XX']), null]), false);
  assert.equal(L.isGameOver(empty(), [null, null, null]), true, 'lot vide');
});

/* ----------------------- Génération d'un lot ------------------------ */
const genOpts = (b, levelIdx, round, rng) => {
  const lv = LEVELS[levelIdx];
  const { bag, challengeBag } = L.buildBags(CFG.pieces, CFG.challenge.extraPieces, lv, 8, CFG.challenge.minCells);
  return {
    g: L.toGrid(b), N: 8, bag, challengeBag, trayCount: CFG.trayCount, round, every: CFG.challenge.every,
    pick: lv.hardPick, attempts: CFG.solverAttempts, challengeAttempts: lv.challengeAttempts,
    solvable: true, rng, now: () => 0, // temps figé : résultats reproductibles
  };
};

test('génération : lot de défi au bon tour, avec des grosses pièces', () => {
  const rng = L.seededRng(5);
  const normal = L.generateShapes(genOpts(empty(), 0, CFG.challenge.every - 1, rng));
  const defi = L.generateShapes(genOpts(empty(), 0, CFG.challenge.every, rng));
  assert.equal(normal.challenge, false);
  assert.equal(defi.challenge, true);
  for (const s of defi.shapes) assert.ok(s.cells.length >= CFG.challenge.minCells, 'pièces de défi assez grosses');
});

test('génération : budget de temps dépassé = lot de secours, toujours faisable', () => {
  const rng = L.seededRng(11);
  let t = 0;
  for (let k = 0; k < 50; k++) {
    const b = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => (rng() < 0.5 ? 0 : null)));
    for (let r = 0; r < 8; r++) if (b[r].every((v) => v != null)) b[r][0] = null;
    const o = Object.assign(genOpts(b, 7, 3, rng), { now: () => (t += 1000) }); // chaque lecture d'horloge dépasse le budget
    const res = L.generateShapes(o);
    assert.equal(res.fallback, true);
    assert.ok(L.solve(L.toGrid(b), 8, res.shapes), `grille ${k}`);
  }
});

test('génération : le lot de secours marche même sans bloc 1×1 dans config', () => {
  const big = L.expandDefs([{ shape: ['XXX', 'XXX', 'XXX'] }], 8);
  const b = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 0 : null)));
  const shapes = L.buildSolvableShapes(L.toGrid(b), 8, big, 3, L.seededRng(1));
  assert.ok(shapes, 'le bloc 1×1 de secours est utilisé');
  assert.ok(shapes.every((s) => s.cells.length === 1));
});

/* ---------------------- Parties complètes simulées ------------------
 * Un « joueur parfait » suit toujours la solution du solveur.
 * Comme chaque lot est garanti faisable, il ne doit JAMAIS perdre, et :
 * - un défi arrive exactement tous les N tours ;
 * - chaque défi réussi fait monter d'un niveau (jusqu'au dernier) ;
 * - le score ne baisse jamais ; aucune ligne pleine ne reste sur le plateau.
 * ------------------------------------------------------------------ */
function playGame(seed, rounds) {
  const rng = L.seededRng(seed);
  let board = empty();
  let st = { combo: 0, movesSinceClear: 0 }, score = 0, level = 0, round = 0;
  const log = { challenges: [], levels: [], lost: false, fallbacks: 0 };
  for (let k = 0; k < rounds; k++) {
    round += 1;
    const gen = L.generateShapes(genOpts(board, level, round, rng));
    if (gen.fallback) log.fallbacks++;
    if (gen.challenge) log.challenges.push(round);
    const tray = gen.shapes.map((s, i) => ({ ...s, color: i }));
    const sol = L.solve(L.toGrid(board), 8, tray);
    assert.ok(sol, `partie ${seed}, tour ${round} : lot généré infaisable`);
    for (const m of sol) {
      assert.ok(L.canPlace(board, tray[m.i], m.r, m.c), 'coup de la solution valide');
      const res = L.resolveMove(board, tray[m.i], m.r, m.c, st, fullRules(LEVELS[level].scoreMult));
      assert.ok(res.gained > 0);
      score += res.gained;
      board = res.board;
      st = { combo: res.combo, movesSinceClear: res.movesSinceClear };
      tray[m.i] = null;
      for (let r = 0; r < 8; r++) assert.ok(board[r].some((v) => v == null), 'aucune ligne pleine ne reste');
      for (let c = 0; c < 8; c++) assert.ok(board.some((row) => row[c] == null), 'aucune colonne pleine ne reste');
    }
    const fin = L.finishRound({ challenge: gen.challenge, level, levelCount: LEVELS.length, challengeBonus: CFG.challenge.bonus, levelMult: LEVELS[level].scoreMult });
    score += fin.bonus;
    if (fin.levelUp) log.levels.push(round);
    level = fin.level;
  }
  return { score, level, log };
}

test('parties simulées : un joueur parfait ne perd jamais, défis et niveaux réguliers', () => {
  const every = CFG.challenge.every;
  for (const seed of [1, 2, 3]) {
    const rounds = every * 4; // 4 défis
    const { score, level, log } = playGame(seed, rounds);
    assert.deepEqual(log.challenges, [every, every * 2, every * 3, every * 4], `partie ${seed} : défis tous les ${every} tours`);
    assert.deepEqual(log.levels, log.challenges, 'chaque défi réussi fait monter d\'un niveau');
    assert.equal(level, 4);
    assert.ok(score > 0);
  }
});

test('temps de jeu : rappel tous les N minutes de temps à l\'écran, remise à zéro après une longue absence', () => {
  const MIN = 60000;
  const ck = L.createSessionClock({ remindEveryMs: 30 * MIN, resetAfterAwayMs: 5 * MIN }, 0);
  assert.equal(ck.dueReminder(29 * MIN), 0, 'pas de rappel avant 30 min');
  // 2 min en arrière-plan : non comptées, et pas de remise à zéro
  ck.hide(20 * MIN);
  assert.equal(ck.dueReminder(25 * MIN), 0, 'aucun rappel quand l\'app est cachée');
  assert.equal(ck.show(22 * MIN), false);
  assert.equal(ck.activeMs(22 * MIN), 20 * MIN, 'le temps en arrière-plan ne compte pas');
  assert.equal(ck.dueReminder(31 * MIN), 0, '29 min à l\'écran seulement');
  assert.equal(ck.dueReminder(32 * MIN), 1, 'premier rappel à 30 min d\'écran');
  ck.ack(33 * MIN);
  assert.equal(ck.dueReminder(40 * MIN), 0, 'rappel vu : on attend le palier suivant');
  assert.equal(ck.dueReminder(62 * MIN), 2, 'deuxième rappel à 60 min');
  // Longue absence : nouvelle session
  ck.hide(62 * MIN);
  assert.equal(ck.show(70 * MIN), true, 'retour après 8 min : nouvelle session');
  assert.equal(ck.activeMs(70 * MIN), 0);
  assert.equal(ck.dueReminder(99 * MIN), 0);
  assert.equal(ck.dueReminder(100 * MIN), 1);
});

test('temps de jeu : changer l\'intervalle ne déclenche pas de rappel rétroactif, 0 = désactivé', () => {
  const MIN = 60000;
  const ck = L.createSessionClock({ remindEveryMs: 30 * MIN, resetAfterAwayMs: 5 * MIN }, 0);
  ck.setEvery(15 * MIN, 20 * MIN);
  assert.equal(ck.dueReminder(21 * MIN), 0, 'palier de 15 min déjà dépassé : pas de rappel immédiat');
  assert.equal(ck.dueReminder(30 * MIN), 2, 'prochain rappel à 30 min (2 × 15)');
  ck.setEvery(0, 30 * MIN);
  assert.equal(ck.dueReminder(300 * MIN), 0, 'rappels désactivés');
});

test('annuler : un seul coup en arrière, état d\'avant rendu intact', () => {
  const u = L.createUndo();
  assert.equal(u.undo({}), null, 'rien à annuler au départ');
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 7; c++) board[0][c] = 1;
  const tray = [{ cells: [[0, 0]], w: 1, h: 1, color: 2 }, null, null];
  const before = { board, tray, score: 50, combo: 1, movesSinceClear: 0, round: 3 };
  const copy = JSON.parse(JSON.stringify(before));
  u.record(before);
  const res = L.resolveMove(board, tray[0], 0, 7, { combo: 1, movesSinceClear: 0 }, fullRules(1));
  assert.equal(res.lines, 1);
  tray[0] = null;
  assert.deepEqual(u.undo({ board: res.board, tray, round: 3 }), copy);
  assert.equal(u.canUndo(), false, 'pas deux annulations de suite');
});

test('annuler : une seule fois par tour, même pour le coup qui termine le lot', () => {
  const u = L.createUndo();
  const at = (round) => ({ board: [[round]], tray: [], round });
  u.record(at(5)); assert.ok(u.undo(at(5)));
  u.record(at(5)); assert.equal(u.canUndo(), false, 'déjà utilisée pendant ce tour');
  u.record(at(6)); assert.equal(u.canUndo(), true, 'de nouveau possible au tour suivant');
  // Coup qui termine le lot 6 : il compte pour le tour 6, pas pour le 7
  assert.ok(u.undo(at(7)));
  u.record(at(6)); assert.equal(u.canUndo(), false);
  u.record(at(7)); assert.equal(u.canUndo(), true);
  // Partie reprise après relance
  u.reset(7); u.record(at(7)); assert.equal(u.canUndo(), false);
  u.reset(); u.record(at(7)); assert.equal(u.canUndo(), true, 'nouvelle partie');
});

test('annuler : rejouer le même coup redonne le même lot', () => {
  const u = L.createUndo();
  const A = { board: [[0, 1]], tray: ['a'], round: 6, challenge: true };
  u.record({ board: [[0, null]], tray: [], round: 5 });
  u.undo(A);
  u.record({ board: [[0, null]], tray: [], round: 5 });
  assert.deepEqual(u.knownLot(A.board, 6), { tray: ['a'], challenge: true });
  assert.equal(u.knownLot([[1, 1]], 6), null, 'autre grille : nouveau lot');
  assert.equal(u.knownLot(A.board, 7), null, 'autre tour : nouveau lot');
});
