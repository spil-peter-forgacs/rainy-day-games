/* Game state, grid and input. Menus, scores, clock and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null; // what createLevel() returned
  let n = 9;
  let number = 1;
  let grid = []; // the digits now, 0 for empty
  let marks = []; // pencil notes as bit masks
  let history = [];
  let hints = 0;
  let won = false;
  let picked = -1;
  let noting = false;
  let hinted = null;
  let cells = [];

  const shell = window.createShell({
    store: 'sudoku-v1',
    done: 'Solved in',
    timed: true,
    settings: { tidy: true },
    onLevel: (k) => startLevel(k),
  });

  function startLevel(k, saved) {
    level = L.createLevel(k);
    n = level.layout.n;
    number = k;
    grid = saved ? saved.grid : level.grid.slice();
    marks = saved ? saved.marks : new Array(n * n).fill(0);
    history = saved ? saved.history : [];
    hints = saved ? saved.hints : 0;
    won = false;
    picked = -1;
    hinted = null;
    setNoting(false);
    shell.setMoves(saved ? saved.time : 0);
    shell.enter(k);
    build();
    relayout();
    refresh();
    shell.say(k === 1 && !history.length ? 'Every row, column and box gets 1 to 6'
      : `${level.name}${level.puddles ? ', with puddles for boxes' : ''}`);
  }

  const snapshot = () => ({ grid: grid.slice(), marks: marks.slice() });

  function save() {
    if (!won) shell.save({ level: number, ...snapshot(), history, hints, time: shell.time() });
  }

  /* ---------- Playing ---------- */

  function change(work) {
    const before = snapshot();
    work();
    if (before.grid.every((v, i) => v === grid[i]) && before.marks.every((m, i) => m === marks[i])) return false;
    history.push(before);
    if (history.length > 150) history.shift();
    clearHint();
    refresh();
    save();
    return true;
  }

  function put(cell, value) {
    grid[cell] = value;
    marks[cell] = 0;
    if (value && shell.progress.settings.tidy) for (const p of level.layout.peers[cell]) marks[p] &= ~L.bit(value);
  }

  function enter(value) {
    if (won) return;
    if (picked < 0) { shell.say('Pick a cell first'); return; }
    if (level.grid[picked]) { Sound.nope(); shell.buzz(20); return; }
    if (noting) {
      if (grid[picked]) return;
      change(() => { marks[picked] ^= L.bit(value); });
      Sound.drop();
      return;
    }
    const cell = picked;
    change(() => put(cell, grid[cell] === value ? 0 : value));
    shell.say('');
    if (grid[cell]) {
      cells[cell].classList.add('set');
      if (clashes().has(cell)) { Sound.nope(); shell.buzz(25); }
      else if (left(value) === 0) { Sound.pop(4); shell.buzz(15); }
      else { Sound.pick(); shell.buzz(8); }
      if (grid.every((v, i) => v === level.solution[i])) win(cell);
      else if (grid.every(Boolean)) shell.say('Full, but something is not right yet');
    } else Sound.drop();
  }

  function erase() {
    if (won || picked < 0 || level.grid[picked]) return;
    const cell = picked;
    if (change(() => put(cell, 0))) Sound.drop();
  }

  function win(from) {
    won = true;
    shell.stopClock();
    shell.save({ level: number + 1 });
    const last = from;
    picked = -1;
    refresh();
    cells.forEach((el, c) => { // the digits ripple outwards, like a drop falling in water
      el.classList.remove('set');
      el.style.setProperty('--far', Math.hypot((c % n) - (last % n), Math.floor(c / n) - Math.floor(last / n)));
      el.classList.add('wave');
    });
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    setTimeout(() => {
      if (level === mine && won) shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '' });
    }, 1500);
  }

  function undo() {
    if (won || !history.length) return;
    ({ grid, marks } = history.pop());
    Sound.drop();
    clearHint();
    refresh();
    save();
  }

  /** Restarting can be undone, so it never needs a confirmation. The clock keeps running. */
  function restart() {
    if (won) return;
    change(() => { grid = level.grid.slice(); marks = new Array(n * n).fill(0); });
    Sound.drop();
  }

  /* ---------- Hints ---------- */

  function clearHint() {
    if (hinted) shell.say('');
    hinted = null;
    for (const el of cells) el.classList.remove('hinted', 'look');
  }

  /** The first press shows where to look and why, the second one fills it in. */
  function hint() {
    if (won) return;
    if (hinted) {
      const { cell, value } = hinted;
      picked = cell;
      if (value) {
        change(() => put(cell, value));
        cells[cell].classList.add('set');
        Sound.pick();
        if (grid.every((v, i) => v === level.solution[i])) win(cell);
      } else { change(() => put(cell, 0)); Sound.drop(); }
      return;
    }
    const wrong = grid.findIndex((v, c) => v && v !== level.solution[c]);
    const step = wrong >= 0 ? { cell: wrong, value: 0, cells: [], why: `This ${grid[wrong]} is not right` } : L.hint(level.layout, grid);
    if (!step) return;
    hints++;
    picked = -1;
    refresh();
    hinted = step;
    for (const c of step.cells) cells[c].classList.add('look');
    cells[step.cell].classList.remove('look');
    cells[step.cell].classList.add('hinted');
    shell.say(`${step.why}.`);
    shell.announce(`Row ${Math.floor(step.cell / n) + 1}, column ${(step.cell % n) + 1}. ${step.why}. Press Hint again to do it.`);
    save();
  }

  /* ---------- Grid ---------- */

  const left = (value) => n - grid.filter((v) => v === value).length;

  /** Cells whose digit appears twice in a row, column or box. */
  function clashes() {
    const bad = new Set();
    grid.forEach((v, c) => { if (v && level.layout.peers[c].some((p) => grid[p] === v)) bad.add(c); });
    return bad;
  }

  /** Gives neighbouring puddles different tints, square boxes a quiet chequered look. */
  function tints() {
    const { boxes } = level.layout;
    if (!level.puddles) {
      const across = n === 6 ? 2 : 3;
      return Array.from({ length: n }, (_, b) => ((Math.floor(b / across) + (b % across)) % 2 ? 0 : 1));
    }
    const touching = Array.from({ length: n }, () => new Set());
    boxes.forEach((b, c) => {
      for (const d of [c % n < n - 1 ? c + 1 : -1, c + n]) {
        if (d >= 0 && d < n * n && boxes[d] !== b) { touching[b].add(boxes[d]); touching[boxes[d]].add(b); }
      }
    });
    const tint = new Array(n).fill(-1);
    const paint = (b) => {
      if (b === n) return true;
      for (let t = 0; t < 4; t++) {
        if ([...touching[b]].some((o) => tint[o] === t)) continue;
        tint[b] = t;
        if (paint(b + 1)) return true;
      }
      tint[b] = -1;
      return false;
    };
    paint(0);
    return tint;
  }

  function build() {
    const { boxes } = level.layout;
    const tint = tints();
    cells = level.grid.map((value, c) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `cell t${tint[boxes[c]]}`;
      el.classList.toggle('given', !!value);
      el.classList.toggle('br', c % n < n - 1 && boxes[c + 1] !== boxes[c]);
      el.classList.toggle('bb', c + n < n * n && boxes[c + n] !== boxes[c]);
      el.addEventListener('click', () => pick(c));
      return el;
    });
    $('board').replaceChildren(...cells);
    $('pad').replaceChildren(...Array.from({ length: n }, (_, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.append(String(i + 1), document.createElement('small'));
      el.addEventListener('click', () => enter(i + 1));
      return el;
    }));
  }

  function pick(c) {
    if (won) return;
    clearHint();
    picked = picked === c ? -1 : c;
    shell.say('');
    refresh();
  }

  function refresh() {
    const bad = clashes();
    const value = picked >= 0 ? grid[picked] : 0;
    const near = new Set(picked >= 0 ? level.layout.peers[picked] : []);
    cells.forEach((el, c) => {
      el.classList.toggle('picked', c === picked);
      el.classList.toggle('reach', near.has(c));
      el.classList.toggle('same', c !== picked && !!value && grid[c] === value);
      el.classList.toggle('bad', bad.has(c));
      const key = `${grid[c]}/${marks[c]}`;
      if (el.key !== key) {
        el.key = key;
        el.classList.remove('set');
        const inner = document.createElement('span');
        if (grid[c]) inner.textContent = grid[c];
        else if (marks[c]) {
          inner.className = 'marks';
          for (let v = 1; v <= n; v++) {
            const mark = document.createElement('i');
            mark.style.fontStyle = 'normal';
            mark.textContent = marks[c] & L.bit(v) ? v : '';
            inner.append(mark);
          }
        }
        el.replaceChildren(inner);
      }
      const content = grid[c] ? `${grid[c]}${level.grid[c] ? ', given' : ''}${bad.has(c) ? ', clashes' : ''}`
        : marks[c] ? `notes ${L.digits(marks[c]).join(' ')}` : 'empty';
      el.setAttribute('aria-label', `Row ${Math.floor(c / n) + 1}, column ${(c % n) + 1}: ${content}`);
    });
    [...$('pad').children].forEach((el, i) => {
      const rest = left(i + 1);
      el.lastChild.textContent = rest > 0 ? rest : '';
      el.disabled = rest <= 0 && !noting;
      el.classList.toggle('on', noting ? picked >= 0 && !!(marks[picked] & L.bit(i + 1)) : value === i + 1);
      el.setAttribute('aria-label', `${i + 1}, ${Math.max(0, rest)} left`);
    });
    $('undo').disabled = !history.length;
    $('restart').disabled = grid.every((v, c) => v === level.grid[c]) && !marks.some(Boolean);
    $('erase').disabled = picked < 0 || !!level.grid[picked] || (!grid[picked] && !marks[picked]);
  }

  function setNoting(on) {
    noting = on;
    $('notes').setAttribute('aria-pressed', String(on));
    $('stage').classList.toggle('noting', on);
    if (cells.length) refresh();
  }

  function relayout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const tall = Math.min(area.width - 5, area.height - 80) / n;
    const wide = Math.min(area.width - 230, area.height - 6) / n;
    $('stage').classList.toggle('wide', wide > tall);
    $('stage').style.setProperty('--n', n);
    $('stage').style.setProperty('--s', `${Math.floor(Math.min(Math.max(tall, wide), 66))}px`);
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const step = { arrowleft: -1, arrowright: 1, arrowup: -n, arrowdown: n }[key];
    if (step) {
      e.preventDefault();
      const from = picked < 0 ? 0 : picked;
      const to = picked < 0 ? 0 : from + step;
      if (to < 0 || to >= n * n || (Math.abs(step) === 1 && Math.floor(to / n) !== Math.floor(from / n))) return;
      clearHint();
      picked = to;
      refresh();
      cells[to].focus({ preventScroll: true });
    } else if (key >= '1' && key <= String(n)) enter(Number(key));
    else if (key === 'backspace' || key === 'delete' || key === '0') erase();
    else if (key === 'n') setNoting(!noting);
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('erase').addEventListener('click', erase);
  $('notes').addEventListener('click', () => setNoting(!noting));
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.grid) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
