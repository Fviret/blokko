// Écran du Sudoku : grille 9×9, pavé de chiffres, notes, effacer.
// La grille en cours est sauvegardée (on la retrouve en revenant).
//
// ctx : { CFG, T, S (SudokuLogic), store, buzz, onClose }
export function createSudoku(ctx) {
  const { T, S, store } = ctx;
  const C = Object.assign({ level: 'medium', showMistakes: true, levels: { medium: { name: 'Moyen', clues: 32 } } }, ctx.CFG.sudoku || {});
  const $ = (s) => document.querySelector(s);
  const root = $('#sudoku'), gridEl = $('#sdk-grid'), padEl = $('#sdk-pad'), infoEl = $('#sdk-info'), winEl = $('#sdk-win');
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));

  const valid = (g) => g && C.levels[g.level] && [g.puzzle, g.solution, g.values, g.notes].every((a) => Array.isArray(a) && a.length === 81);
  let st = store.get('sudoku', null);
  if (!valid(st)) st = null;
  let sel = -1, notesMode = false, timer = 0;

  // Cases et pavé, construits une seule fois
  const cells = [];
  for (let i = 0; i < 81; i++) {
    const d = document.createElement('div');
    let cls = 'sdk-cell';
    if (S.col(i) % 3 === 2 && S.col(i) < 8) cls += ' br';
    if (S.row(i) % 3 === 2 && S.row(i) < 8) cls += ' bb';
    d.dataset.base = cls;
    d.addEventListener('pointerdown', () => { sel = i; render(); });
    gridEl.appendChild(d);
    cells.push(d);
  }
  const padBtns = [];
  for (let n = 1; n <= 9; n++) {
    const b = document.createElement('button');
    b.textContent = n;
    b.onclick = () => input(n);
    padEl.appendChild(b);
    padBtns.push(b);
  }
  $('#sdk-title').textContent = T.sdkTitle;
  $('#sdk-new').textContent = T.sdkNew;
  $('#sdk-erase').textContent = '⌫ ' + T.sdkErase;
  $('#sdk-notes').textContent = '✎ ' + T.sdkNotes;

  const save = () => { if (st) store.set('sudoku', st); };
  const fmtClock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function newGrid(level) {
    gridEl.classList.add('loading');
    setTimeout(() => {
      const { puzzle, solution } = S.makePuzzle(Math.random, C.levels[level].clues);
      st = { level, puzzle, solution, values: puzzle.slice(), notes: Array(81).fill(0), mistakes: 0, elapsed: 0, done: false };
      sel = -1;
      save();
      render();
      gridEl.classList.remove('loading');
    }, 20);
  }

  function input(n) {
    if (!st || st.done || sel < 0 || st.puzzle[sel]) return;
    if (notesMode) {
      if (st.values[sel]) return;
      st.notes[sel] ^= 1 << n;
      ctx.buzz(8);
    } else if (st.values[sel] === n) {
      st.values[sel] = 0;
    } else {
      st.values[sel] = n;
      st.notes[sel] = 0;
      if (n !== st.solution[sel]) { st.mistakes++; ctx.buzz([30, 40, 30]); }
      else {
        ctx.buzz(12);
        for (const j of S.PEERS[sel]) st.notes[j] &= ~(1 << n); // retire ce chiffre des notes voisines
      }
      if (S.isSolved(st.values, st.solution)) { st.done = true; ctx.buzz([30, 50, 30, 50, 90]); }
    }
    save();
    render();
  }

  function erase() {
    if (!st || st.done || sel < 0 || st.puzzle[sel]) return;
    st.values[sel] = 0; st.notes[sel] = 0;
    save(); render();
  }

  function renderInfo() {
    if (!st) return;
    const parts = [C.levels[st.level].name, fmtClock(st.elapsed)];
    if (st.mistakes) parts.push(fill(st.mistakes > 1 ? T.sdkMistakesN || T.sdkMistakes : T.sdkMistakes, { n: st.mistakes }));
    infoEl.textContent = parts.join(' · ');
  }

  function render() {
    if (!st) return;
    const v = sel >= 0 ? st.values[sel] : 0;
    for (let i = 0; i < 81; i++) {
      const d = cells[i], val = st.values[i];
      let cls = d.dataset.base;
      if (st.puzzle[i]) cls += ' given';
      if (i === sel) cls += ' sel';
      else if (v && val === v) cls += ' same';
      else if (sel >= 0 && S.PEERS[sel].includes(i)) cls += ' peer';
      if (val && C.showMistakes && val !== st.solution[i]) cls += ' bad';
      d.className = cls;
      if (val) d.textContent = val;
      else if (st.notes[i]) {
        let h = '<div class="sdk-notes">';
        for (let n = 1; n <= 9; n++) h += `<i>${st.notes[i] & (1 << n) ? n : ''}</i>`;
        d.innerHTML = h + '</div>';
      } else d.textContent = '';
    }
    // Un chiffre déjà placé 9 fois (correctement) disparaît du pavé
    for (let n = 1; n <= 9; n++) {
      let k = 0;
      for (let i = 0; i < 81; i++) if (st.values[i] === n && st.solution[i] === n) k++;
      padBtns[n - 1].classList.toggle('full', k >= 9);
    }
    $('#sdk-notes').classList.toggle('on', notesMode);
    const levels = $('#sdk-levels');
    levels.innerHTML = '';
    for (const [key, lv] of Object.entries(C.levels)) {
      const b = document.createElement('button');
      b.textContent = lv.name;
      if (key === st.level) b.className = 'on';
      b.onclick = () => { C.level = key; newGrid(key); };
      levels.appendChild(b);
    }
    winEl.classList.toggle('hidden', !st.done);
    if (st.done) {
      winEl.innerHTML = '';
      winEl.append(fill(T.sdkDone, { t: fmtClock(st.elapsed) }));
      const again = document.createElement('button');
      again.className = 'btn';
      again.textContent = T.sdkNew;
      again.onclick = () => newGrid(st.level);
      winEl.appendChild(again);
    }
    renderInfo();
  }

  const isOpen = () => !root.classList.contains('hidden');
  function open() {
    root.classList.remove('hidden');
    if (!st) newGrid(C.level); else render();
    clearInterval(timer);
    let n = 0;
    timer = setInterval(() => {
      if (!st || st.done || document.hidden) return;
      st.elapsed += 1000;
      renderInfo();
      if (++n % 5 === 0) save();
    }, 1000);
  }
  function close() {
    if (!isOpen()) return;
    root.classList.add('hidden');
    clearInterval(timer);
    save();
    ctx.onClose();
  }

  $('#sdk-back').onclick = close;
  $('#sdk-new').onclick = () => newGrid(st ? st.level : C.level);
  $('#sdk-erase').onclick = erase;
  $('#sdk-notes').onclick = () => { notesMode = !notesMode; render(); };
  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key >= '1' && e.key <= '9') input(+e.key);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') erase();
    else if (e.key === 'Escape') close();
    else if (e.key.startsWith('Arrow') && st) {
      if (sel < 0) sel = 0;
      const r = S.row(sel), c = S.col(sel);
      const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      sel = ((r + d[0] + 9) % 9) * 9 + ((c + d[1] + 9) % 9);
      render();
    }
  });

  return { open, close, isOpen };
}
