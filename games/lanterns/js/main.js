/* Game state, house and input. Menus, scores, clock and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const LANTERN = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 9a7 7 0 0 1 14 0" fill="none" stroke="#7a4a12" stroke-width="3"/><path d="M13 9h22v5H13zM13 38h22v5H13z" fill="#7a4a12"/><path d="M14 14h20q5 12 0 24H14q-5-12 0-24z" fill="#ff9d1e"/><path d="M24 18q8 9 4 15-4 4-8 0-4-6 4-15z" fill="#fff3c4"/></svg>';

  let house = null;
  let solution = [];
  let number = 1;
  let marks = [];
  let history = [];
  let hints = 0;
  let hinted = null;
  let won = false;
  let cells = [];

  const shell = window.createShell({
    store: 'lanterns-v1',
    done: 'All lit in',
    timed: true,
    onLevel: (k) => startLevel(k),
  });

  function startLevel(k, saved) {
    ({ house, solution } = L.createLevel(k));
    number = k;
    marks = saved ? saved.marks : house.walls.map(() => L.EMPTY);
    history = saved ? saved.history : [];
    hints = saved ? saved.hints : 0;
    won = false;
    hinted = null;
    shell.setMoves(saved ? saved.time : 0);
    shell.enter(k);
    build();
    relayout();
    refresh();
    shell.say(history.length ? '' : k === 1 ? 'Tap a floor to hang a lantern' : k === 2 ? 'Numbers count the lanterns beside them' : '');
  }

  function save() {
    if (!won) shell.save({ level: number, marks, history: history.slice(-80), hints, time: shell.time() });
  }

  /* ---------- Playing ---------- */

  function change(work) {
    const before = marks;
    marks = marks.slice();
    work();
    if (marks.every((m, c) => m === before[c])) { marks = before; return false; }
    history.push(before);
    if (history.length > 300) history.shift();
    clearHint();
    refresh();
    save();
    if (L.isSolved(house, marks)) win();
    return true;
  }

  function press(c) {
    if (won) return;
    if (house.walls[c] !== null) { Sound.nope(); return; }
    clearHint();
    shell.say('');
    // Round and round: lantern, dot, nothing. A lit place can only get a dot.
    const lit = marks[c] !== L.LAMP && L.isLit(house, marks, c);
    const next = marks[c] === L.EMPTY ? (lit ? L.CROSS : L.LAMP) : marks[c] === L.LAMP ? L.CROSS : L.EMPTY;
    if (lit && next === L.CROSS) shell.say('A lantern already shines here');
    change(() => { marks[c] = next; });
    if (next === L.LAMP) { Sound.merge(5); shell.buzz(12); } else Sound.drop();
    shell.announce(`${where(c)}: ${label(c)}`);
  }

  function win() {
    won = true;
    shell.stopClock();
    shell.save({ level: number + 1 });
    refresh();
    for (const el of cells) el.classList.add('wave');
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = house;
    setTimeout(() => { if (house === mine && won) shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '' }); }, 1500);
  }

  function undo() {
    if (won || !history.length) return;
    marks = history.pop();
    shell.say('');
    Sound.drop();
    clearHint();
    refresh();
    save();
  }

  /** Restarting can be undone, so it never needs a confirmation. The clock keeps running. */
  function restart() {
    if (won) return;
    change(() => { marks = marks.map(() => L.EMPTY); });
    Sound.drop();
  }

  /* ---------- Hints ---------- */

  function clearHint() {
    if (hinted) shell.say('');
    hinted = null;
    for (const el of cells) el.classList.remove('hinted', 'look');
  }

  /** The first press shows where to look and why, the second one does it. */
  function hint() {
    if (won) return;
    if (hinted) {
      const { lamps, crosses, wrong } = hinted;
      change(() => {
        if (wrong !== undefined) marks[wrong] = L.EMPTY;
        for (const c of lamps) marks[c] = L.LAMP;
        for (const c of crosses) marks[c] = L.CROSS;
      });
      if (lamps.length) Sound.merge(5); else Sound.drop();
      return;
    }
    const wrong = marks.findIndex((m, c) => house.walls[c] === null && ((m === L.LAMP && solution[c] !== L.LAMP) || (m === L.CROSS && solution[c] === L.LAMP)));
    const step = wrong >= 0
      ? { wrong, lamps: [], crosses: [], from: [], why: marks[wrong] === L.LAMP ? 'No lantern belongs here' : 'This dot is not right' }
      : L.deduce(house, marks);
    if (!step) return;
    hints++;
    hinted = step;
    const places = wrong >= 0 ? [wrong] : step.lamps.concat(step.crosses);
    for (const c of step.from) cells[c].classList.add('look');
    for (const c of places) cells[c].classList.add('hinted');
    const what = wrong >= 0 ? '' : step.lamps.length ? ' → lantern' : ' → dot';
    shell.say(`${step.why}${what}`);
    shell.announce(`${places.map(where).join(', ')}. ${step.why}. Press Hint again to do it.`);
    save();
  }

  /* ---------- House ---------- */

  const where = (c) => `row ${Math.floor(c / house.size) + 1}, column ${(c % house.size) + 1}`;
  function label(c) {
    const w = house.walls[c];
    if (w !== null) return w < 0 ? 'wall' : `wall, ${w}`;
    return `${['', 'lantern, ', 'dot, '][marks[c]]}${L.isLit(house, marks, c) ? 'lit' : 'dark'}`;
  }

  function build() {
    const { size, walls } = house;
    cells = walls.map((w, c) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `cell${w !== null ? ' wall' : ''}${(c + Math.floor(c / size)) % 2 ? ' odd' : ''}`;
      if (w !== null) { el.textContent = w < 0 ? '' : w; if (w < 0) el.tabIndex = -1; }
      el.addEventListener('click', () => press(c));
      return el;
    });
    $('board').replaceChildren(...cells);
  }

  function refresh() {
    const { walls } = L.faults(house, marks);
    cells.forEach((el, c) => {
      const w = house.walls[c];
      if (w !== null) {
        if (w >= 0) {
          el.classList.toggle('bad', walls.includes(c));
          el.classList.toggle('fine', house.beside[c].filter((d) => marks[d] === L.LAMP).length === w);
        }
      } else {
        el.classList.toggle('lit', L.isLit(house, marks, c));
        if (el.mark !== marks[c]) {
          if (marks[c] === L.LAMP) { el.innerHTML = LANTERN; el.firstChild.classList.add('put'); } else el.innerHTML = marks[c] === L.CROSS ? '<i></i>' : '';
          el.mark = marks[c];
        }
      }
      el.setAttribute('aria-label', `${where(c)}: ${label(c)}`);
    });
    $('undo').disabled = !history.length;
    $('restart').disabled = !marks.some(Boolean);
  }

  function relayout() {
    if (!house) return;
    const area = $('stage').getBoundingClientRect();
    const side = Math.min(area.width, area.height) - 12 - (house.size - 1) * 2;
    $('board').style.setProperty('--n', house.size);
    $('board').style.setProperty('--s', `${Math.floor(Math.min(side / house.size, 68))}px`);
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (step) {
      e.preventDefault();
      const at = Math.max(0, cells.indexOf(document.activeElement));
      const x = (at % house.size) + step[0];
      const y = Math.floor(at / house.size) + step[1];
      if (x >= 0 && y >= 0 && x < house.size && y < house.size) cells[y * house.size + x].focus({ preventScroll: true });
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  shell.applySettings();
  const { saved } = shell;
  if (saved && saved.marks) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
