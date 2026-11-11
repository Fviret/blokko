const test = require('node:test');
const assert = require('node:assert');
const S = require('../sudoku.js');
const L = require('../logic.js');

test('sudoku : grilles générées valides, solution unique, nombre de chiffres donnés', () => {
  for (const [seed, clues] of [[1, 40], [2, 32], [3, 27], [4, 27]]) {
    const rng = L.seededRng(seed);
    const { puzzle, solution } = S.makePuzzle(rng, clues);
    assert.ok(S.isValid(solution) && solution.every((v) => v >= 1 && v <= 9), 'solution complète et valide');
    assert.ok(puzzle.every((v, i) => v === 0 || v === solution[i]), 'les chiffres donnés viennent de la solution');
    assert.equal(S.countSolutions(puzzle, 2), 1, 'une seule solution');
    const given = puzzle.filter(Boolean).length;
    assert.ok(given >= clues && given <= clues + 6, `${given} chiffres donnés pour ${clues} demandés`);
  }
});

test('sudoku : outils de base', () => {
  assert.equal(S.PEERS[0].length, 20);
  const g = Array(81).fill(0);
  g[0] = 5;
  assert.equal(S.candidates(g, 1) & (1 << 5), 0, '5 interdit sur la même ligne');
  assert.notEqual(S.candidates(g, 40) & (1 << 5), 0, '5 permis ailleurs');
  g[8] = 5;
  assert.equal(S.isValid(g), false, 'deux 5 sur la même ligne');
  const sol = S.solvedGrid(L.seededRng(7));
  assert.ok(S.isSolved(sol.slice(), sol));
});

test('temps du jour : cumul sur la journée, remise à zéro le lendemain', () => {
  assert.equal(L.dayKey(new Date(2026, 10, 6, 23, 59)), '2026-11-06');
  let rec = null;
  rec = L.addPlayTime(rec, '2026-11-06', 60000);
  rec = L.addPlayTime(rec, '2026-11-06', 30000);
  rec.warned = true;
  rec = L.addPlayTime(rec, '2026-11-06', 0);
  assert.equal(L.playedToday(rec, '2026-11-06'), 90000);
  assert.equal(rec.warned, true, 'les infos du jour sont gardées');
  assert.equal(L.playedToday(rec, '2026-11-07'), 0, 'nouveau jour');
  rec = L.addPlayTime(rec, '2026-11-07', 1000);
  assert.deepEqual(rec, { day: '2026-11-07', ms: 1000 });
});
