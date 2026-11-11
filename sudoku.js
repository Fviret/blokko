/* =====================================================================
 *  LOGIQUE DU SUDOKU (pure, testée par `npm test`)
 *  Grille = tableau de 81 cases, 0 = vide, 1..9 = chiffre.
 *  Les grilles générées ont toujours UNE SEULE solution.
 * ===================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SudokuLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ALL = 0x3fe; // bits 1..9
  const bits = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
  const row = (i) => (i / 9) | 0;
  const col = (i) => i % 9;
  const boxOf = (i) => ((row(i) / 3) | 0) * 3 + ((col(i) / 3) | 0);

  // Les 20 cases qui partagent une ligne, une colonne ou un carré avec la case i
  const PEERS = Array.from({ length: 81 }, (_, i) => {
    const out = [];
    for (let j = 0; j < 81; j++) if (j !== i && (row(j) === row(i) || col(j) === col(i) || boxOf(j) === boxOf(i))) out.push(j);
    return out;
  });

  // Chiffres encore possibles pour la case i (masque de bits)
  function candidates(g, i) {
    let used = 0;
    for (const j of PEERS[i]) used |= 1 << g[j];
    return ALL & ~used;
  }

  // Case vide la plus contrainte (-1 si la grille est pleine)
  function bestEmpty(g) {
    let best = -1, bestN = 10, bestM = 0;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = candidates(g, i), n = bits(m);
      if (n < bestN) { best = i; bestN = n; bestM = m; if (n <= 1) break; }
    }
    return { i: best, m: bestM };
  }

  // Nombre de solutions (on s'arrête à cap)
  function countSolutions(grid, cap = 2) {
    const g = grid.slice();
    let count = 0;
    (function rec() {
      const { i, m } = bestEmpty(g);
      if (i < 0) { count++; return; }
      for (let d = 1; d <= 9 && count < cap; d++) {
        if (!(m & (1 << d))) continue;
        g[i] = d; rec(); g[i] = 0;
      }
    })();
    return count;
  }

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Grille complète et valide, tirée au hasard
  function solvedGrid(rng = Math.random) {
    const g = Array(81).fill(0);
    (function rec() {
      const { i, m } = bestEmpty(g);
      if (i < 0) return true;
      for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng)) {
        if (!(m & (1 << d))) continue;
        g[i] = d;
        if (rec()) return true;
      }
      g[i] = 0;
      return false;
    })();
    return g;
  }

  // Grille à résoudre avec environ `clues` chiffres donnés et une solution unique.
  // Moins de chiffres = plus difficile (le minimum atteignable tourne autour de 24-28).
  function makePuzzle(rng = Math.random, clues = 32) {
    const solution = solvedGrid(rng);
    const puzzle = solution.slice();
    let filled = 81;
    for (const i of shuffle([...Array(81).keys()], rng)) {
      if (filled <= clues) break;
      const v = puzzle[i];
      puzzle[i] = 0;
      if (countSolutions(puzzle, 2) === 1) filled--;
      else puzzle[i] = v; // la retirer donnerait plusieurs solutions
    }
    return { puzzle, solution };
  }

  // Grille valide selon les règles (pas deux fois le même chiffre)
  function isValid(g) {
    for (let i = 0; i < 81; i++) if (g[i] && PEERS[i].some((j) => g[j] === g[i])) return false;
    return true;
  }
  const isSolved = (values, solution) => values.every((v, i) => v === solution[i]);

  return { PEERS, row, col, boxOf, candidates, countSolutions, solvedGrid, makePuzzle, isValid, isSolved };
});
