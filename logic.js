/* =====================================================================
 *  LOGIQUE PURE DE BLOKKO
 *  Aucune dépendance au navigateur : utilisée par le jeu (game.js) ET par
 *  les tests automatiques (tests/, lancés avec `npm test`).
 *
 *  Conventions :
 *  - board : tableau N×N, case vide = null, sinon un nombre (couleur, -1 = or)
 *  - g     : grille compacte (Uint8Array N*N, 1 = occupée), pour le solveur
 *  - pièce : { cells: [[r,c],...], w, h, color? }
 * ===================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BlokkoLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GOLD = -1;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  /* ----------------------------- Formes ----------------------------- */
  function normalize(cells) {
    const minR = Math.min(...cells.map((p) => p[0]));
    const minC = Math.min(...cells.map((p) => p[1]));
    return cells.map(([r, c]) => [r - minR, c - minC]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  function parseShape(rows) {
    const cells = [];
    rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.' && ch !== ' ') cells.push([r, c]); }));
    return normalize(cells);
  }
  const rotate = (cells) => normalize(cells.map(([r, c]) => [c, -r]));
  const mirror = (cells) => normalize(cells.map(([r, c]) => [r, -c]));
  const keyOf = (cells) => cells.map((p) => p.join(',')).join(';');
  const sizeOf = (cells) => ({ h: Math.max(...cells.map((p) => p[0])) + 1, w: Math.max(...cells.map((p) => p[1])) + 1 });

  // Développe les définitions de config.js (rotations/miroirs) en formes jouables
  function expandDefs(defs, n) {
    const out = [];
    for (const def of defs) {
      const base = parseShape(def.shape);
      const variants = new Map();
      const seeds = def.mirror ? [base, mirror(base)] : [base];
      for (const s of seeds) {
        let x = s;
        variants.set(keyOf(x), x);
        if (def.rotate) for (let i = 0; i < 3; i++) { x = rotate(x); variants.set(keyOf(x), x); }
      }
      const list = [...variants.values()];
      for (const cells of list) {
        const { w, h } = sizeOf(cells);
        if (w > n || h > n) continue;
        out.push({ cells, w, h, weight: (def.weight ?? 1) / list.length });
      }
    }
    return out;
  }
  function weightedPick(list, rng = Math.random) {
    const total = list.reduce((a, b) => a + b.weight, 0);
    let x = rng() * total;
    for (const p of list) { x -= p.weight; if (x <= 0) return p; }
    return list[list.length - 1];
  }

  /* ------------------------- Plateau (board) ------------------------ */
  function canPlace(board, p, r0, c0) {
    const N = board.length;
    for (const [r, c] of p.cells) {
      const rr = r0 + r, cc = c0 + c;
      if (rr < 0 || cc < 0 || rr >= N || cc >= N || board[rr][cc] != null) return false;
    }
    return true;
  }
  function fitsAnywhere(board, p) {
    const N = board.length;
    for (let r = 0; r <= N - p.h; r++) for (let c = 0; c <= N - p.w; c++) if (canPlace(board, p, r, c)) return true;
    return false;
  }
  // Lignes et colonnes qui seraient complètes si on posait la pièce
  function linesIfPlaced(board, p, r0, c0) {
    const N = board.length;
    const own = new Set(p.cells.map(([r, c]) => (r0 + r) * N + (c0 + c)));
    const occ = (r, c) => board[r][c] != null || own.has(r * N + c);
    const rows = [], cols = [];
    for (let r = r0; r < r0 + p.h; r++) { let full = true; for (let c = 0; c < N && full; c++) full = occ(r, c); if (full) rows.push(r); }
    for (let c = c0; c < c0 + p.w; c++) { let full = true; for (let r = 0; r < N && full; r++) full = occ(r, c); if (full) cols.push(c); }
    return { rows, cols };
  }
  const isEmpty = (board) => board.every((row) => row.every((v) => v == null));
  const filledCount = (board) => board.reduce((a, row) => a + row.filter((v) => v != null).length, 0);

  /* ---------------------- Grille compacte (solveur) ----------------- */
  function toGrid(board) {
    const N = board.length, g = new Uint8Array(N * N);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (board[r][c] != null) g[r * N + c] = 1;
    return g;
  }
  function fitsG(g, N, p, r0, c0) {
    for (const [r, c] of p.cells) if (g[(r0 + r) * N + c0 + c]) return false;
    return true;
  }
  function anyFitG(g, N, p) {
    for (let r = 0; r <= N - p.h; r++) for (let c = 0; c <= N - p.w; c++) if (fitsG(g, N, p, r, c)) return true;
    return false;
  }
  // Pose sur une copie et efface les lignes/colonnes complètes
  function placeG(g, N, p, r0, c0) {
    const ng = g.slice();
    for (const [r, c] of p.cells) ng[(r0 + r) * N + c0 + c] = 1;
    const rows = [], cols = [];
    for (let r = r0; r < r0 + p.h; r++) { let f = true; for (let c = 0; c < N && f; c++) f = ng[r * N + c] === 1; if (f) rows.push(r); }
    for (let c = c0; c < c0 + p.w; c++) { let f = true; for (let r = 0; r < N && f; r++) f = ng[r * N + c] === 1; if (f) cols.push(c); }
    for (const r of rows) ng.fill(0, r * N, r * N + N);
    for (const c of cols) for (let r = 0; r < N; r++) ng[r * N + c] = 0;
    return ng;
  }

  /* ----------------------------- Solveur -----------------------------
   * Cherche un ORDRE et des POSITIONS pour poser toutes les pièces,
   * en tenant compte des lignes effacées entre deux poses.
   * Limité par un nombre de nœuds ET une échéance (deadline, en ms) :
   * le jeu ne peut jamais se bloquer dans un calcul trop long.
   * ------------------------------------------------------------------ */
  const STOP = {};
  function limiter(opts) {
    let nodes = (opts && opts.budget) || 250000;
    const deadline = opts && opts.deadline;
    let k = 0;
    return () => {
      if (--nodes < 0) throw STOP;
      if (deadline && (++k & 1023) === 0 && now() > deadline) throw STOP;
    };
  }

  /** Solution [{i,r,c},...] ; null = impossible ; undefined = indéterminé (limite atteinte) */
  function solve(g, N, pieces, opts) {
    const step = limiter(opts);
    const dfs = (grid, remaining) => {
      const tried = new Set(); // pièces identiques : un seul ordre à tester
      for (const i of remaining) {
        const p = pieces[i];
        const k = keyOf(p.cells);
        if (tried.has(k)) continue;
        tried.add(k);
        const rest = remaining.filter((x) => x !== i);
        for (let r = 0; r <= N - p.h; r++) for (let c = 0; c <= N - p.w; c++) {
          if (!fitsG(grid, N, p, r, c)) continue;
          if (rest.length === 0) return [{ i, r, c }];
          step();
          const ng = placeG(grid, N, p, r, c);
          if (rest.length === 1) {
            const q = pieces[rest[0]];
            for (let r2 = 0; r2 <= N - q.h; r2++) for (let c2 = 0; c2 <= N - q.w; c2++)
              if (fitsG(ng, N, q, r2, c2)) return [{ i, r, c }, { i: rest[0], r: r2, c: c2 }];
            continue;
          }
          const sub = dfs(ng, rest);
          if (sub) return [{ i, r, c }, ...sub];
        }
      }
      return null;
    };
    const idx = pieces.map((_, i) => i).filter((i) => pieces[i]);
    if (!idx.length) return [];
    try { return dfs(g, idx); } catch (e) { if (e === STOP) return undefined; throw e; }
  }

  /** Nombre de façons de poser tout le lot (plafonné à cap). 0 = impossible, undefined = indéterminé */
  function countSolutions(g, N, pieces, cap, opts) {
    const step = limiter(opts);
    let count = 0;
    const CAP = {};
    const dfs = (grid, remaining) => {
      const tried = new Set();
      for (const i of remaining) {
        const p = pieces[i];
        const k = keyOf(p.cells);
        if (tried.has(k)) continue;
        tried.add(k);
        const rest = remaining.filter((x) => x !== i);
        for (let r = 0; r <= N - p.h; r++) for (let c = 0; c <= N - p.w; c++) {
          if (!fitsG(grid, N, p, r, c)) continue;
          if (!rest.length) { if (++count >= cap) throw CAP; continue; }
          step();
          dfs(placeG(grid, N, p, r, c), rest);
        }
      }
    };
    try { dfs(g, pieces.map((_, i) => i)); } catch (e) {
      if (e === CAP) return cap;
      if (e === STOP) return count > 0 ? cap : undefined;
      throw e;
    }
    return count;
  }

  // Rejoue une solution : vérifie qu'elle pose bien toutes les pièces (utile aux tests)
  function replaySolution(g, N, pieces, sol) {
    let grid = g;
    for (const { i, r, c } of sol) {
      if (!fitsG(grid, N, pieces[i], r, c)) return false;
      grid = placeG(grid, N, pieces[i], r, c);
    }
    return new Set(sol.map((m) => m.i)).size === pieces.filter(Boolean).length;
  }

  // Construit un lot faisable en posant virtuellement chaque pièce
  const SINGLE = { cells: [[0, 0]], w: 1, h: 1, weight: 1 };
  function buildSolvableShapes(g, N, shapes, count, rng = Math.random) {
    // Le bloc 1×1 est toujours disponible en secours, même s'il a été retiré de config.js
    if (!shapes.some((s) => s.cells.length === 1)) shapes = shapes.concat([SINGLE]);
    let sim = g;
    const out = [];
    for (let k = 0; k < count; k++) {
      let shape = null;
      for (let t = 0; t < 60 && !shape; t++) { const s = weightedPick(shapes, rng); if (anyFitG(sim, N, s)) shape = s; }
      if (!shape) {
        const fitting = shapes.filter((s) => anyFitG(sim, N, s));
        if (!fitting.length) return null;
        shape = fitting[Math.floor(rng() * fitting.length)];
      }
      const spots = [];
      for (let r = 0; r <= N - shape.h; r++) for (let c = 0; c <= N - shape.w; c++) if (fitsG(sim, N, shape, r, c)) spots.push([r, c]);
      const [r, c] = spots[Math.floor(rng() * spots.length)];
      sim = placeG(sim, N, shape, r, c);
      out.push(shape);
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  /* ------------------------------ Bonus ----------------------------- */
  // Axes de symétrie (cases occupées) : 'v', 'h', 'd1', 'd2', 'rot'
  function symmetries(board, opts = {}) {
    const N = board.length;
    if (filledCount(board) < (opts.minCells || 4)) return [];
    const occ = (r, c) => board[r][c] != null;
    const test = (f) => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (occ(r, c) !== f(r, c)) return false; return true; };
    const axes = [];
    if (test((r, c) => occ(r, N - 1 - c))) axes.push('v');
    if (test((r, c) => occ(N - 1 - r, c))) axes.push('h');
    if (opts.diagonals !== false) {
      if (test((r, c) => occ(c, r))) axes.push('d1');
      if (test((r, c) => occ(N - 1 - c, N - 1 - r))) axes.push('d2');
    }
    if (!(axes.includes('v') && axes.includes('h')) && !(axes.includes('d1') && axes.includes('d2'))
        && test((r, c) => occ(N - 1 - r, N - 1 - c))) axes.push('rot');
    return axes;
  }
  // La pièce (déjà posée sur board) bouche-t-elle un trou exactement ?
  function isSnugFit(board, p, r0, c0, minCells = 1) {
    const N = board.length;
    if (p.cells.length < minCells) return false;
    const own = new Set(p.cells.map(([r, c]) => (r0 + r) * N + (c0 + c)));
    for (const [r, c] of p.cells) {
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r0 + r + dr, cc = c0 + c + dc;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N || own.has(rr * N + cc)) continue;
        if (board[rr][cc] == null) return false;
      }
    }
    return true;
  }
  // Lignes effacées entièrement d'une seule couleur (hors or)
  function monoLineCount(board, rows, cols) {
    const same = (vals) => vals[0] != null && vals[0] !== GOLD && vals.every((v) => v === vals[0]);
    let n = 0;
    rows.forEach((r) => { if (same(board[r])) n++; });
    cols.forEach((c) => { if (same(board.map((row) => row[c]))) n++; });
    return n;
  }
  // Blocs dorés dans les lignes effacées (chaque case comptée une fois)
  function goldCount(board, rows, cols) {
    const N = board.length, gold = new Set();
    rows.forEach((r) => { for (let c = 0; c < N; c++) if (board[r][c] === GOLD) gold.add(r * N + c); });
    cols.forEach((c) => { for (let r = 0; r < N; r++) if (board[r][c] === GOLD) gold.add(r * N + c); });
    return gold.size;
  }

  /* ------------------------------ Score ----------------------------- */
  /**
   * Points d'un coup.
   * cells : cases posées ; lines : lignes+colonnes effacées ; combo : niveau de combo APRÈS le coup ;
   * perfect : grille vide après le coup ; funMult : 1 + somme des bonus surprises ; levelMult : multiplicateur du niveau.
   */
  function moveScore({ cells, lines, combo, perfect, funMult = 1, levelMult = 1 }, scoring) {
    let pts = cells * scoring.perCell;
    if (lines > 0) {
      const bonus = scoring.multiLineBonus[Math.min(lines, scoring.multiLineBonus.length - 1)] || 0;
      pts += Math.round((scoring.perLine * lines + bonus) * (1 + scoring.comboStep * (combo - 1)));
      if (perfect) pts += scoring.perfectClear;
    }
    return Math.round(pts * funMult * levelMult);
  }
  // Évolution du combo après un coup
  function nextCombo({ combo, movesSinceClear }, lines, keepMoves) {
    if (lines > 0) return { combo: combo + 1, movesSinceClear: 0 };
    const m = movesSinceClear + 1;
    return { combo: m >= keepMoves ? 0 : combo, movesSinceClear: m };
  }

  /* -------------------------- Grille de départ ---------------------- */
  // Remplit board (modifié en place) sans jamais compléter de ligne/colonne
  function prefillBoard(board, { lo, hi, maxPieceCells = 4, singleRatio = 0.3 }, shapes, nbColors, rng = Math.random) {
    const N = board.length;
    const target = Math.round((lo + rng() * (hi - lo)) * N * N);
    const maxCells = Math.floor(hi * N * N);
    const pool = shapes.filter((s) => s.cells.length <= maxPieceCells);
    const rowCount = Array(N).fill(0), colCount = Array(N).fill(0);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (board[r][c] != null) { rowCount[r]++; colCount[c]++; }
    let filled = filledCount(board);
    for (let tries = 0; tries < 2000 && filled < target; tries++) {
      const shape = rng() < singleRatio || !pool.length ? { cells: [[0, 0]], w: 1, h: 1 } : weightedPick(pool, rng);
      const r0 = Math.floor(rng() * (N - shape.h + 1));
      const c0 = Math.floor(rng() * (N - shape.w + 1));
      if (filled + shape.cells.length > maxCells || !canPlace(board, shape, r0, c0)) continue;
      const addR = {}, addC = {};
      for (const [r, c] of shape.cells) { addR[r0 + r] = (addR[r0 + r] || 0) + 1; addC[c0 + c] = (addC[c0 + c] || 0) + 1; }
      if (Object.entries(addR).some(([r, n]) => rowCount[r] + n >= N)) continue;
      if (Object.entries(addC).some(([c, n]) => colCount[c] + n >= N)) continue;
      const color = Math.floor(rng() * nbColors);
      for (const [r, c] of shape.cells) { board[r0 + r][c0 + c] = color; rowCount[r0 + r]++; colCount[c0 + c]++; filled++; }
    }
    return filled;
  }

  /* ---------------------------- Un coup ------------------------------
   * Résout la pose d'une pièce, SANS toucher au plateau d'origine :
   * lignes effacées, bonus surprises, combo, points.
   * rules = {
   *   scoring, keepMoves, levelMult,
   *   fun: { snugFit:{mult,minCells}, crossing:{mult}, monoLine:{mult},
   *          golden:{multPerBlock}, symmetry:{mult,minCells,diagonals} }  (absent = désactivé)
   * }
   * ------------------------------------------------------------------ */
  function resolveMove(board, p, r0, c0, st, rules) {
    const N = board.length;
    const b = board.map((row) => row.slice());
    const { rows, cols } = linesIfPlaced(b, p, r0, c0);
    for (const [r, c] of p.cells) b[r0 + r][c0 + c] = p.color;
    const lines = rows.length + cols.length;
    const fun = rules.fun || {};
    const bonuses = []; // [{ type, mult, n }]

    // Bonus vérifiés AVANT l'effacement
    if (fun.snugFit && isSnugFit(b, p, r0, c0, fun.snugFit.minCells || 1)) bonuses.push({ type: 'snugFit', mult: fun.snugFit.mult, n: 1 });
    if (fun.crossing && rows.length && cols.length) bonuses.push({ type: 'crossing', mult: fun.crossing.mult, n: 1 });
    if (fun.monoLine) { const n = monoLineCount(b, rows, cols); if (n) bonuses.push({ type: 'monoLine', mult: fun.monoLine.mult * n, n }); }
    if (fun.golden && lines) { const n = goldCount(b, rows, cols); if (n) bonuses.push({ type: 'golden', mult: fun.golden.multPerBlock * n, n }); }

    // Effacement (une case à l'intersection d'une ligne et d'une colonne n'est comptée qu'une fois)
    const cleared = [], seen = new Set();
    const take = (r, c) => { const k = r * N + c; if (!seen.has(k) && b[r][c] != null) { seen.add(k); cleared.push({ r, c, v: b[r][c] }); } };
    rows.forEach((r) => { for (let c = 0; c < N; c++) take(r, c); });
    cols.forEach((c) => { for (let r = 0; r < N; r++) take(r, c); });
    for (const { r, c } of cleared) b[r][c] = null;

    const { combo, movesSinceClear } = nextCombo(st, lines, rules.keepMoves);
    const perfect = lines > 0 && isEmpty(b);

    // Symétrie : vérifiée sur le plateau final
    let symAxes = [];
    if (fun.symmetry) {
      symAxes = symmetries(b, { minCells: fun.symmetry.minCells || 4, diagonals: fun.symmetry.diagonals });
      if (symAxes.length) bonuses.push({ type: 'symmetry', mult: fun.symmetry.mult * symAxes.length, n: symAxes.length });
    }
    const funMult = 1 + bonuses.reduce((a, x) => a + (x.mult || 0), 0);
    const gained = moveScore({ cells: p.cells.length, lines, combo, perfect, funMult, levelMult: rules.levelMult || 1 }, rules.scoring);
    return { board: b, rows, cols, lines, cleared, perfect, bonuses, symAxes, funMult, combo, movesSinceClear, gained };
  }

  /* --------------------- Sacs de pièces d'un niveau ----------------
   * bag : lots normaux (grosses pièces plus fréquentes selon sizeBias,
   *       pièces de défi mêlées selon extraWeight)
   * challengeBag : lots de défi (pièces d'au moins challengeMinCells cases + pièces de défi)
   * ------------------------------------------------------------------ */
  function buildBags(pieces, extraPieces, lv, n, defaultMinCells = 4) {
    const base = expandDefs(pieces, n);
    const extra = expandDefs(extraPieces || [], n);
    const sized = (s) => Object.assign({}, s, { weight: s.weight * Math.pow(s.cells.length / 3, lv.sizeBias || 0) });
    let bag = base.map(sized);
    if (lv.extraWeight) bag = bag.concat(extra.map((s) => { const x = sized(s); x.weight *= lv.extraWeight; return x; }));
    const challengeBag = base.filter((s) => s.cells.length >= (lv.challengeMinCells || defaultMinCells))
      .concat(extra)
      .map((s) => Object.assign({}, s, { weight: s.weight * s.cells.length }));
    return { bag, challengeBag };
  }

  /* ------------------------- Fin de tour / partie ------------------- */
  const isChallengeRound = (round, every) => !!every && round > 0 && round % every === 0;
  // Plus aucune pièce restante ne rentre : partie terminée
  const isGameOver = (board, tray) => !tray.some((p) => p && fitsAnywhere(board, p));
  // Lot entièrement posé : bonus de défi et montée de niveau éventuels
  function finishRound({ challenge, level, levelCount, challengeBonus, levelMult }) {
    if (!challenge) return { bonus: 0, levelUp: false, level };
    const levelUp = level < levelCount - 1;
    return { bonus: Math.round((challengeBonus || 0) * (levelMult || 1)), levelUp, level: levelUp ? level + 1 : level };
  }

  /* ------------------------- Génération d'un lot -------------------
   * Renvoie { shapes, challenge, fallback } :
   * - lot de défi les tours multiples de `every` (le plus dur parmi des tirages faisables) ;
   * - sinon lot normal : premier lot faisable, ou le plus dur parmi `pick` lots faisables ;
   * - budget de temps strict ; au-delà, lot construit directement (toujours faisable).
   * ------------------------------------------------------------------ */
  function generateShapes(o) {
    const { g, N, bag, challengeBag, trayCount, rng = Math.random } = o;
    const cap = o.cap || 3000;
    const t = o.now || now;
    const opts = (deadline) => ({ budget: o.solverBudget || 250000, deadline });
    const draw = (from) => Array.from({ length: trayCount }, () => weightedPick(from, rng));

    if (isChallengeRound(o.round, o.every) && challengeBag && challengeBag.length) {
      const deadline = t() + (o.challengeBudgetMs ?? 90);
      let best = null, bestScore = Infinity;
      for (let a = 0; a < (o.challengeAttempts || 40); a++) {
        if (best && t() > deadline) break;
        if (!best && t() > deadline + (o.challengeBudgetMs ?? 90)) break;
        const cand = draw(challengeBag);
        const n = countSolutions(g, N, cand, cap, opts(deadline + (o.challengeBudgetMs ?? 90)));
        if (!n) continue;
        const sc = n - cand.reduce((s, p) => s + p.cells.length, 0) / 100;
        if (sc < bestScore) { bestScore = sc; best = cand; }
      }
      if (best) return { shapes: best, challenge: true, fallback: false };
    }

    const deadline = t() + (o.budgetMs ?? 30);
    const pick = Math.max(1, o.pick || 1);
    let best = null, bestN = Infinity, found = 0;
    for (let a = 0; a < (o.attempts || 30) + pick; a++) {
      if (t() > deadline) break;
      const cand = draw(bag);
      if (o.solvable === false) {
        if (o.fairness === false || cand.some((p) => anyFitG(g, N, p))) return { shapes: cand, challenge: false, fallback: false };
        continue;
      }
      if (pick === 1) { if (solve(g, N, cand, opts(deadline))) return { shapes: cand, challenge: false, fallback: false }; continue; }
      const n = countSolutions(g, N, cand, cap, opts(deadline));
      if (!n) continue;
      if (n < bestN) { bestN = n; best = cand; }
      if (++found >= pick) break;
    }
    if (best) return { shapes: best, challenge: false, fallback: false };
    const built = buildSolvableShapes(g, N, bag, trayCount, rng);
    return { shapes: built || draw(bag), challenge: false, fallback: true };
  }

  /* ----------------------------- Textures ---------------------------- */
  // Texture au hasard parmi `keys`, différente de `previous` (s'il y a le choix)
  function pickTexture(keys, previous, rng = Math.random) {
    if (!keys.length) return null;
    const pool = keys.length > 1 ? keys.filter((k) => k !== previous) : keys;
    return pool[Math.floor(rng() * pool.length)];
  }


  /* ------------------------- Temps de jeu -------------------------- */
  // Horloge de session : ne compte que le temps où l'app est à l'écran.
  // Repart de zéro à chaque lancement, et au retour après une longue absence
  // (resetAfterAwayMs). dueReminder() renvoie le numéro du rappel à afficher
  // (1 = premier palier atteint, 2 = deuxième...), ou 0 s'il n'y en a pas.
  function createSessionClock(o, t0) {
    let every = o.remindEveryMs || 0;
    const away = o.resetAfterAwayMs || Infinity;
    let acc = 0, since = t0, hiddenAt = null, shown = 0;
    const c = {
      activeMs: (t) => acc + (hiddenAt == null ? t - since : 0),
      hide(t) { if (hiddenAt != null) return; acc += t - since; hiddenAt = t; },
      // Retour à l'écran ; true si la session a été remise à zéro
      show(t) {
        if (hiddenAt == null) return false;
        const reset = t - hiddenAt >= away;
        if (reset) { acc = 0; shown = 0; }
        hiddenAt = null; since = t;
        return reset;
      },
      // Nouvel intervalle : les paliers déjà dépassés ne déclenchent pas de rappel
      setEvery(ms, t) { every = ms || 0; shown = every ? Math.floor(c.activeMs(t) / every) : 0; },
      dueReminder(t) {
        if (!every || hiddenAt != null) return 0;
        const n = Math.floor(c.activeMs(t) / every);
        return n > shown ? n : 0;
      },
      // Rappel vu : le suivant viendra au palier d'après
      ack(t) { if (every) shown = Math.floor(c.activeMs(t) / every); },
    };
    return c;
  }

  /* ------------------------- Temps du jour ------------------------- */
  // Date locale du jour, ex. "2026-11-06" (le compteur quotidien repart à minuit)
  const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // Ajoute du temps de jeu au jour `day` ; un nouveau jour repart de zéro
  function addPlayTime(rec, day, ms) {
    const same = rec && rec.day === day;
    return Object.assign(same ? Object.assign({}, rec) : {}, { day, ms: (same ? rec.ms : 0) + Math.max(0, ms || 0) });
  }
  const playedToday = (rec, day) => (rec && rec.day === day ? rec.ms : 0);

  /* ---------------------- Annuler le dernier coup ------------------- */
  // Garde l'état d'avant le dernier coup. Une seule annulation par tour
  // (1 tour = 1 lot de pièces) : un coup appartient au tour où il a été joué,
  // même s'il a terminé le lot. Rejouer le même coup redonne le même lot.
  function createUndo() {
    const clone = (x) => JSON.parse(JSON.stringify(x));
    let last = null, usedRound = null, lot = null;
    return {
      canUndo: () => last != null,
      // Tour où l'annulation a déjà servi (sauvegardé avec la partie)
      usedRound: () => usedRound,
      reset(used = null) { last = null; lot = null; usedRound = used; },
      // Avant chaque coup
      record(state) { last = state.round === usedRound ? null : clone(state); },
      // Rend l'état d'avant le coup ; `now` = état actuel, dont on retient le lot s'il est nouveau
      undo(now) {
        if (!last) return null;
        const prev = last;
        last = null;
        usedRound = prev.round;
        lot = now.round > prev.round ? clone({ board: now.board, round: now.round, tray: now.tray, challenge: now.challenge }) : null;
        return prev;
      },
      // Lot déjà tiré pour cette grille à ce tour, ou null
      knownLot(board, round) {
        if (!lot || lot.round !== round || JSON.stringify(lot.board) !== JSON.stringify(board)) return null;
        return clone({ tray: lot.tray, challenge: lot.challenge });
      },
    };
  }

  /* ------------------------- Sauvegarde valide --------------------- */
  // Vérifie qu'une partie sauvegardée est cohérente avant de la reprendre
  // (sauvegarde coupée, ancienne version, modification manuelle...)
  function isValidSave(g, N, trayCount) {
    const isInt = (x) => Number.isInteger(x);
    if (!g || typeof g !== 'object' || g.N !== N) return false;
    if (!Array.isArray(g.board) || g.board.length !== N) return false;
    for (const row of g.board) {
      if (!Array.isArray(row) || row.length !== N) return false;
      for (const v of row) if (v !== null && !(isInt(v) && v >= GOLD)) return false;
    }
    if (!Array.isArray(g.tray) || g.tray.length !== trayCount) return false;
    for (const p of g.tray) {
      if (p === null) continue;
      if (!p || !Array.isArray(p.cells) || !p.cells.length || !isInt(p.w) || !isInt(p.h) || !isInt(p.color)) return false;
      if (p.w < 1 || p.h < 1 || p.w > N || p.h > N || p.color < GOLD) return false;
      for (const c of p.cells) if (!Array.isArray(c) || !isInt(c[0]) || !isInt(c[1]) || c[0] < 0 || c[1] < 0 || c[0] >= p.h || c[1] >= p.w) return false;
    }
    if (!g.tray.some(Boolean)) return false; // un lot vide ne peut pas être repris
    for (const k of ['score', 'combo', 'movesSinceClear', 'round', 'level']) if (g[k] != null && !(isInt(g[k]) && g[k] >= 0)) return false;
    return true;
  }

  // Générateur pseudo-aléatoire reproductible (tests, futur « défi du jour »)
  function seededRng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  return {
    GOLD, now, normalize, parseShape, rotate, mirror, keyOf, sizeOf, expandDefs, weightedPick,
    canPlace, fitsAnywhere, linesIfPlaced, isEmpty, filledCount,
    toGrid, fitsG, anyFitG, placeG, solve, countSolutions, replaySolution, buildSolvableShapes,
    symmetries, isSnugFit, monoLineCount, goldCount,
    moveScore, nextCombo, prefillBoard, isValidSave, seededRng,
    resolveMove, isChallengeRound, isGameOver, finishRound, generateShapes, buildBags, pickTexture, createUndo, createSessionClock, dayKey, addPlayTime, playedToday,
  };
});
