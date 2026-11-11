// Tests automatiques de la logique du jeu : `npm test`
// Ils vérifient les règles (solveur, lignes, score, bonus, grille de départ)
// pour qu'une modification ne casse pas une règle sans qu'on le voie.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const L = require('../logic.js');

// Charge config.js comme le navigateur (window.GAME_CONFIG)
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'config.js'), 'utf8'), ctx);
const CFG = ctx.window.GAME_CONFIG;

// Outils
const empty = (n = 8) => Array.from({ length: n }, () => Array(n).fill(null));
const fromRows = (rows) => rows.map((row) => [...row].map((ch) => (ch === '.' ? null : ch === 'G' ? L.GOLD : Number(ch) || 0)));
const piece = (rows) => { const cells = L.parseShape(rows); return { cells, ...L.sizeOf(cells) }; };
const single = piece(['X']);
const domino = piece(['XX']);

/* ------------------------------ Formes ------------------------------ */
test('formes : rotations et miroirs', () => {
  const variants = (def) => L.expandDefs([def], 8).length;
  assert.equal(variants({ shape: ['XX', 'XX'] }), 1, 'le carré n\'a qu\'une orientation');
  assert.equal(variants({ shape: ['XXX'], rotate: true }), 2, 'barre : horizontale + verticale');
  assert.equal(variants({ shape: ['XXX', '.X.'], rotate: true }), 4, 'T : 4 rotations');
  assert.equal(variants({ shape: ['X.', 'X.', 'XX'], rotate: true, mirror: true }), 8, 'L : 4 rotations × 2 miroirs');
  assert.equal(variants({ shape: ['XXXXX'], rotate: true }), 2);
  assert.equal(L.expandDefs([{ shape: ['XXXXX'], rotate: true }], 4).length, 0, 'trop grande pour une grille 4×4');
});

test('formes : toutes les pièces de config.js sont valides', () => {
  const all = L.expandDefs(CFG.pieces.concat(CFG.challenge.extraPieces), 8);
  assert.ok(all.length > 20);
  for (const s of all) {
    assert.ok(s.cells.length > 0 && s.w > 0 && s.h > 0);
    assert.ok(s.weight > 0, 'poids positif');
  }
});

/* --------------------------- Lignes & pose -------------------------- */
test('lignes : une pose peut compléter une ligne ET une colonne', () => {
  const b = empty();
  for (let c = 0; c < 7; c++) b[0][c] = 1;
  for (let r = 1; r < 8; r++) b[r][7] = 2;
  assert.deepEqual(L.linesIfPlaced(b, single, 0, 7), { rows: [0], cols: [7] });
  assert.deepEqual(L.linesIfPlaced(b, single, 3, 3), { rows: [], cols: [] });
});

test('pose : interdite hors grille ou sur une case occupée', () => {
  const b = empty();
  b[2][2] = 0;
  assert.equal(L.canPlace(b, domino, 2, 1), false);
  assert.equal(L.canPlace(b, domino, 0, 7), false, 'déborde à droite');
  assert.equal(L.canPlace(b, domino, 0, 6), true);
});

test('grille compacte : placeG efface les lignes complètes', () => {
  const b = empty();
  for (let c = 0; c < 6; c++) b[4][c] = 0;
  const g = L.toGrid(b);
  const ng = L.placeG(g, 8, domino, 4, 6);
  assert.equal(ng.reduce((a, v) => a + v, 0), 0, 'la ligne 4 a sauté');
  assert.equal(g.reduce((a, v) => a + v, 0), 6, 'la grille d\'origine n\'est pas modifiée');
});

/* ------------------------------ Solveur ----------------------------- */
test('solveur : damier + domino = impossible', () => {
  const b = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 0 : null)));
  assert.equal(L.solve(L.toGrid(b), 8, [single, domino, single]), null);
});

test('solveur : trouve un ordre qui passe par un effacement de ligne', () => {
  // La barre de 5 ne rentre qu'après avoir effacé la ligne 7 avec la barre de 4
  const b = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r < 7 ? (c !== 7 ? 0 : null) : (c >= 4 ? 0 : null))));
  const I5 = piece(['XXXXX']), I4 = piece(['XXXX']);
  const pieces = [I5, I4, piece(['X', 'X', 'X'])];
  const sol = L.solve(L.toGrid(b), 8, pieces);
  assert.ok(sol, 'une solution existe');
  assert.equal(sol[0].i, 1, 'il faut commencer par la barre de 4');
  assert.ok(L.replaySolution(L.toGrid(b), 8, pieces, sol), 'la solution se rejoue sans erreur');
});

test('solveur : la limite de temps arrête le calcul (indéterminé)', () => {
  const res = L.solve(L.toGrid(empty()), 8, [piece(['XXX', 'XXX', 'XXX']), piece(['XXX', 'XXX', 'XXX']), piece(['XXX', 'XXX', 'XXX'])], { budget: 1 });
  assert.ok(res === undefined || Array.isArray(res));
  assert.equal(L.countSolutions(L.toGrid(empty()), 8, [single, single, single], 5000, { budget: 2 }), 5000, 'budget atteint avec des solutions = facile');
});

test('solveur : comptage des solutions plafonné et cohérent', () => {
  const g = L.toGrid(empty());
  assert.equal(L.countSolutions(g, 8, [single, single, single], 100), 100, 'plafond respecté');
  const b = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 ? 0 : null)));
  assert.equal(L.countSolutions(L.toGrid(b), 8, [single, domino, single], 100), 0);
});

test('solveur : 300 grilles aléatoires, toute solution trouvée est valide', () => {
  const rng = L.seededRng(42);
  const shapes = L.expandDefs(CFG.pieces, 8);
  let found = 0;
  for (let k = 0; k < 300; k++) {
    const b = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => (rng() < 0.45 ? 0 : null)));
    const pieces = [0, 1, 2].map(() => L.weightedPick(shapes, rng));
    const g = L.toGrid(b);
    const sol = L.solve(g, 8, pieces);
    if (sol) { found++; assert.ok(L.replaySolution(g, 8, pieces, sol), `grille ${k}`); }
  }
  assert.ok(found > 0);
});

test('lot de secours : toujours faisable', () => {
  const rng = L.seededRng(7);
  const shapes = L.expandDefs(CFG.pieces, 8);
  for (let k = 0; k < 200; k++) {
    const b = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => (rng() < 0.6 ? 0 : null)));
    for (let r = 0; r < 8; r++) if (b[r].every((v) => v != null)) b[r][0] = null;
    const g = L.toGrid(b);
    const tray = L.buildSolvableShapes(g, 8, shapes, 3, rng);
    if (!tray) continue; // grille pleine : aucun lot possible
    assert.ok(L.solve(g, 8, tray), `grille ${k} : le lot construit doit être faisable`);
  }
});

/* ------------------------------- Score ------------------------------ */
test('score : pose simple sans ligne', () => {
  assert.equal(L.moveScore({ cells: 4, lines: 0, combo: 0, perfect: false }, CFG.scoring), 4);
});

test('score : exemples vérifiés en jeu', () => {
  const S = CFG.scoring;
  // 1 case + 2 lignes (10×2 + bonus 20) = 41 ; croisement +0,5 et 2 lignes unies +2 → ×3,5 = 144
  assert.equal(L.moveScore({ cells: 1, lines: 2, combo: 1, perfect: false, funMult: 3.5 }, S), 144);
  // Ligne + colonne + grille nette : 1 + 40 + 300 = 341
  assert.equal(L.moveScore({ cells: 1, lines: 2, combo: 1, perfect: true }, S), 341);
  // Or ×2 : (1 + 10) × 1,5 = 16,5 → 17
  assert.equal(L.moveScore({ cells: 1, lines: 1, combo: 1, perfect: false, funMult: 1.5 }, S), 17);
});

test('score : le combo et le niveau multiplient', () => {
  const S = CFG.scoring;
  const base = L.moveScore({ cells: 2, lines: 1, combo: 1 }, S);
  const combo3 = L.moveScore({ cells: 2, lines: 1, combo: 3 }, S);
  assert.ok(combo3 > base, 'combo ×3 rapporte plus');
  assert.equal(L.moveScore({ cells: 2, lines: 1, combo: 1, levelMult: 2 }, S), base * 2);
});

test('combo : se perd après N coups sans ligne', () => {
  const keep = CFG.scoring.comboKeepMoves;
  let st = { combo: 0, movesSinceClear: 0 };
  st = L.nextCombo(st, 1, keep); assert.deepEqual(st, { combo: 1, movesSinceClear: 0 });
  st = L.nextCombo(st, 2, keep); assert.equal(st.combo, 2);
  for (let i = 1; i < keep; i++) { st = L.nextCombo(st, 0, keep); assert.equal(st.combo, 2, `encore actif après ${i} coup(s)`); }
  st = L.nextCombo(st, 0, keep); assert.equal(st.combo, 0, 'perdu');
});

/* ------------------------------- Bonus ------------------------------ */
test('symétrie : axes détectés', () => {
  assert.deepEqual(L.symmetries(fromRows([
    '1......1', '........', '........', '...11...', '...11...', '........', '........', '1......1',
  ])), ['v', 'h', 'd1', 'd2']);
  assert.deepEqual(L.symmetries(fromRows([
    '11....11', '........', '........', '........', '........', '........', '........', '........',
  ])), ['v']);
  assert.deepEqual(L.symmetries(fromRows([
    '1.......', '........', '........', '........', '........', '........', '........', '.......1',
  ])), [], 'moins de 4 cases : pas de bonus');
  assert.deepEqual(L.symmetries(fromRows([
    '111.....', '1.......', '1.......', '........', '........', '........', '........', '........',
  ])), ['d1'], 'symétrie diagonale');
  assert.deepEqual(L.symmetries(fromRows([
    '111.....', '1.......', '1.......', '........', '........', '........', '........', '........',
  ]), { diagonals: false }), [], 'diagonales désactivables');
});

test('symétrie : demi-tour seul', () => {
  const axes = L.symmetries(fromRows([
    '11......', '1.......', '........', '........', '........', '........', '.......1', '......11',
  ]));
  assert.ok(axes.includes('d2') || axes.includes('rot'));
  const rotOnly = L.symmetries(fromRows([
    '11......', '.1......', '........', '........', '........', '........', '......1.', '......11',
  ]));
  assert.deepEqual(rotOnly, ['rot']);
});

test('pile poil : trou bouché exactement', () => {
  const b = fromRows(['........', '........', '...11...', '..1..1..', '...11...', '........', '........', '........']);
  b[3][3] = 2; b[3][4] = 2; // domino posé dans le trou
  assert.equal(L.isSnugFit(b, domino, 3, 3, 2), true);
  const open = fromRows(['........', '........', '...1....', '..1..1..', '...11...', '........', '........', '........']);
  open[3][3] = 2; open[3][4] = 2;
  assert.equal(L.isSnugFit(open, domino, 3, 3, 2), false, 'une case voisine reste libre');
  assert.equal(L.isSnugFit(b, domino, 3, 3, 3), false, 'pièce trop petite pour le minimum');
});

test('ligne unie et or', () => {
  const b = fromRows(['22222222', '1234G123', '........', '........', '........', '........', '........', '........']);
  assert.equal(L.monoLineCount(b, [0, 1], []), 1);
  assert.equal(L.goldCount(b, [0, 1], []), 1);
  const g = fromRows(['GGGGGGGG', '........', '........', '........', '........', '........', '........', '........']);
  assert.equal(L.monoLineCount(g, [0], []), 0, 'une ligne dorée ne compte pas comme unie');
  assert.equal(L.goldCount(g, [0], [0]), 8, 'case à l\'intersection comptée une fois');
});

/* -------------------------- Grille de départ ------------------------ */
test('grille de départ : jamais de ligne pleine, densité respectée', () => {
  const shapes = L.expandDefs(CFG.pieces, 8);
  for (const [lvl, [lo, hi]] of Object.entries(CFG.startGrid.levels)) {
    const rng = L.seededRng(lvl.length * 99);
    for (let k = 0; k < 100; k++) {
      const b = empty();
      const n = L.prefillBoard(b, { lo, hi, maxPieceCells: 4, singleRatio: 0.3 }, shapes, 6, rng);
      assert.ok(n <= Math.floor(hi * 64), `${lvl} : ${n} cases > max`);
      for (let r = 0; r < 8; r++) assert.ok(b[r].some((v) => v == null), 'ligne pleine');
      for (let c = 0; c < 8; c++) assert.ok(b.some((row) => row[c] == null), 'colonne pleine');
    }
  }
});

/* ---------------------------- Configuration ------------------------- */
test('config : niveaux de difficulté progressifs', () => {
  const lv = CFG.difficulty.levels;
  for (let i = 1; i < lv.length; i++) {
    assert.ok(lv[i].scoreMult >= lv[i - 1].scoreMult, `multiplicateur niveau ${i + 1}`);
    assert.ok(lv[i].hardPick >= lv[i - 1].hardPick, `dureté niveau ${i + 1}`);
  }
});

test('config : vibrations définies pour 1 à 5 lignes', () => {
  assert.equal(CFG.haptics.lines.length, 5);
  const total = (p) => p.reduce((a, b) => a + b, 0);
  for (let i = 1; i < 5; i++) assert.ok(total(CFG.haptics.lines[i]) > total(CFG.haptics.lines[i - 1]), `${i + 1} lignes vibre plus que ${i}`);
});

/* ---------------------------- Sauvegarde ---------------------------- */
test('sauvegarde : une partie valide est acceptée', () => {
  const g = { N: 8, board: empty(), tray: [{ cells: [[0, 0], [0, 1]], w: 2, h: 1, color: 3 }, null, { cells: [[0, 0]], w: 1, h: 1, color: L.GOLD }], score: 12, combo: 1, movesSinceClear: 0, round: 3, level: 0 };
  g.board[2][3] = 4; g.board[5][5] = L.GOLD;
  assert.equal(L.isValidSave(g, 8, 3), true);
});

test('sauvegarde : les parties abîmées sont refusées', () => {
  const ok = () => ({ N: 8, board: empty(), tray: [{ cells: [[0, 0]], w: 1, h: 1, color: 1 }, null, null], score: 0 });
  const bad = [
    null, 'texte', {},
    Object.assign(ok(), { N: 9 }),                                  // autre taille de grille
    Object.assign(ok(), { board: [[null, 1]] }),                    // grille tronquée
    Object.assign(ok(), { board: empty().map((r, i) => (i === 3 ? r.slice(2) : r)) }), // ligne trop courte
    Object.assign(ok(), { board: empty().map((r, i) => (i === 1 ? r.map(() => 'x') : r)) }), // valeur inconnue
    Object.assign(ok(), { tray: [null, null] }),                    // lot de la mauvaise taille
    Object.assign(ok(), { tray: [null, null, null] }),              // lot vide
    Object.assign(ok(), { tray: [{ cells: [[3, 0]], w: 1, h: 1, color: 1 }, null, null] }), // case hors pièce
    Object.assign(ok(), { tray: [{ cells: [], w: 1, h: 1, color: 1 }, null, null] }),
    Object.assign(ok(), { score: -5 }),
  ];
  bad.forEach((g, i) => assert.equal(L.isValidSave(g, 8, 3), false, `cas ${i}`));
});

test('config : chaque texture a son style dans style.css', () => {
  const keys = Object.keys(CFG.textures.list);
  assert.ok(keys.length >= 2);
  const css = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');
  for (const key of keys) assert.ok(css.includes(`body.tex-${key} .blk`), `texture « ${key} » absente de style.css`);
  for (const lv of CFG.difficulty.levels) assert.equal(lv.texture, undefined, `le niveau « ${lv.name} » ne doit plus imposer de texture`);
});

test('textures : tirage au hasard, jamais deux fois la même d\'affilée', () => {
  const keys = Object.keys(CFG.textures.list);
  const rng = L.seededRng(9);
  const firsts = new Set();
  for (let k = 0; k < 200; k++) firsts.add(L.pickTexture(keys, null, rng));
  assert.equal(firsts.size, keys.length, 'la partie peut commencer avec n\'importe quelle texture');
  let prev = null;
  for (let k = 0; k < 500; k++) {
    const t = L.pickTexture(keys, prev, rng);
    assert.ok(keys.includes(t));
    assert.notEqual(t, prev, 'jamais la même texture deux fois de suite');
    prev = t;
  }
  assert.equal(L.pickTexture(['seule'], 'seule', rng), 'seule', 'une seule texture : on la garde');
  assert.equal(L.pickTexture([], null, rng), null);
});
