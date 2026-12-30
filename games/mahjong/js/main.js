/* Game state, table and input. Menus, scores, clock and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const PICTURES = window.PICTURES;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const PATIENCE = 12000; // tables a hint may look at

  let level = null; // what createLevel() returned
  let number = 1;
  let table = [];
  let history = [];
  let route = null; // known way to clear the table, used for hints
  let hints = 0;
  let shuffles = 0;
  let picked = -1;
  let hinted = null;
  let won = false;
  let tiles = [];
  let unit = [40, 50]; // tile width and height in pixels

  const shell = window.createShell({
    store: 'mahjong-v1',
    done: 'Table cleared in',
    timed: true,
    settings: { free: true },
    onLevel: (k) => startLevel(k),
    onSettings: (settings) => $('board').classList.toggle('show-free', settings.free),
  });
  const nameOf = (i) => PICTURES[table[i]][0];

  function startLevel(k, saved) {
    level = L.createLevel(k);
    number = k;
    table = saved ? saved.table : level.table.slice();
    history = saved ? saved.history : [];
    route = saved ? null : level.route.slice();
    hints = saved ? saved.hints : 0;
    shuffles = saved ? saved.shuffles : 0;
    won = false;
    shell.setMoves(saved ? saved.time : 0);
    shell.enter(k);
    build(!saved);
    refresh();
    if (k === 1 && !history.length) shell.say('Tap two equal tiles that are free on one side');
    else if (!history.length) shell.say(level.layout.name);
  }

  function save() {
    if (!won) shell.save({ level: number, table, history: history.slice(-80), hints, shuffles, time: shell.time() });
  }

  /* ---------- Playing ---------- */

  function press(i) {
    if (won || table[i] === L.GONE) return;
    clearHint();
    if (!L.isFree(level.layout, table, i)) {
      Sound.nope();
      tiles[i].classList.remove('nudge');
      void tiles[i].offsetWidth; // starts the animation again
      tiles[i].classList.add('nudge');
      const covered = level.layout.on[i].some((j) => table[j] !== L.GONE);
      shell.say(covered ? 'Another tile lies on this one' : 'Stuck between two tiles');
      return;
    }
    if (picked === i) { pick(-1); Sound.drop(); return; }
    if (picked >= 0 && table[picked] === table[i]) { const pair = [picked, i]; pick(-1); take(pair); return; }
    pick(i);
    Sound.pick();
    shell.buzz(8);
    shell.say('');
  }

  function pick(i) {
    if (picked >= 0) tiles[picked].classList.remove('picked');
    picked = i;
    if (picked >= 0) tiles[picked].classList.add('picked');
  }

  function take(pair) {
    if (route && String(route[0].slice().sort()) === String(pair.slice().sort())) route = route.slice(1); else route = null;
    history.push(table);
    if (history.length > 200) history.shift();
    const name = nameOf(pair[0]);
    table = L.take(table, pair);
    won = table.every((d) => d === L.GONE);
    meet(pair);
    Sound.merge(4 + Math.min(10, history.length % 12));
    shell.buzz(14);
    shell.say('');
    refresh();
    shell.announce(`Two ${name} tiles gone. ${left()} left.`);
    if (won) win(); else save();
  }

  const left = () => table.filter((d) => d !== L.GONE).length;

  /** Both tiles slide to each other and vanish in a ring. */
  function meet(pair) {
    const [a, b] = pair.map((i) => tiles[i]);
    const middle = [(a.offsetLeft + b.offsetLeft) / 2, (a.offsetTop + b.offsetTop) / 2];
    for (const el of [a, b]) {
      const { offsetLeft: x, offsetTop: y } = el;
      el.className = 'tile going';
      el.style.zIndex = 9000;
      el.style.transform = `translate(${middle[0] - x}px, ${middle[1] - y}px)`;
      setTimeout(() => { if (el.classList.contains('going')) el.hidden = true; }, 360);
    }
    const spark = document.createElement('span');
    spark.className = 'spark';
    spark.style.left = `${middle[0] + unit[0] / 2}px`;
    spark.style.top = `${middle[1] + unit[1] / 2}px`;
    spark.style.zIndex = 9001;
    $('board').append(spark);
    setTimeout(() => spark.remove(), 700);
  }

  function win() {
    shell.stopClock();
    shell.save({ level: number + 1 });
    const sun = document.createElement('div');
    sun.className = 'all-gone';
    sun.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${PICTURES[0][1]}</svg>`;
    $('board').append(sun);
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    const notes = [[hints, 'hint', 'hints'], [shuffles, 'shuffle', 'shuffles']].filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
    setTimeout(() => { if (level === mine && won) shell.finish(0, { note: notes.join(', ') }); }, 1300);
  }

  function setTable(next) {
    table = next;
    route = null;
    pick(-1);
    clearHint();
    build(false);
    refresh();
    save();
  }

  function undo() {
    if (won || !history.length) return;
    shell.say('');
    Sound.drop();
    setTable(history.pop());
  }

  /** Restarting can be undone, so it never needs a confirmation. The clock keeps running. */
  function restart() {
    if (won || !history.length) return;
    history.push(table);
    shell.say('');
    Sound.drop();
    setTable(level.table.slice());
    route = level.route.slice();
  }

  function shuffle() {
    if (won) return;
    const next = L.reshuffle(level.layout, table, number * 100 + shuffles + left() * 7);
    if (!next) { Sound.nope(); shell.say('Shuffling won’t help here. Undo a few.'); return; }
    history.push(table);
    shuffles++;
    shell.say('');
    Sound.turn();
    setTable(next.table);
    route = next.route;
  }

  /* ---------- Hints ---------- */

  function clearHint() {
    if (hinted) { for (const i of hinted) tiles[i].classList.remove('hinted'); shell.say(''); }
    hinted = null;
  }

  /** The first press shows a pair, the second one takes it. */
  function hint() {
    if (won) return;
    if (hinted) { const pair = hinted; clearHint(); take(pair); return; }
    pick(-1);
    if (!route) {
      const way = L.solve(level.layout, table, PATIENCE);
      if (way === null) { shell.say('No way through from here. Undo or shuffle.'); return; }
      if (way === undefined) { shell.say('I can’t find a way from here. Undo or shuffle.'); return; }
      route = way;
    }
    hints++;
    hinted = route[0].slice();
    for (const i of hinted) tiles[i].classList.add('hinted');
    shell.say('Press Hint again to take these two');
    shell.announce(`Hint: two ${nameOf(hinted[0])} tiles. Press Hint again to take them.`);
    save();
  }

  /* ---------- Table ---------- */

  function build(laying) {
    const { places } = level.layout;
    picked = -1;
    tiles = places.map(({ x, y, z }, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'tile';
      el.hidden = table[i] === L.GONE;
      el.style.zIndex = z * 400 + y * 18 + x;
      if (!el.hidden) el.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${PICTURES[table[i]][1]}</svg>`;
      if (laying) { el.classList.add('laid'); el.style.setProperty('--k', z * 12 + y + x / 2); }
      el.addEventListener('click', () => press(i));
      return el;
    });
    $('board').replaceChildren(...tiles);
    relayout();
  }

  function refresh() {
    tiles.forEach((el, i) => {
      if (table[i] === L.GONE) return;
      const free = L.isFree(level.layout, table, i);
      el.classList.toggle('shut', !free);
      el.setAttribute('aria-label', `${nameOf(i)}${free ? '' : ', not free'}`);
    });
    $('undo').disabled = !history.length;
    $('restart').disabled = !history.length;
    if (!won && !L.pairs(level.layout, table).length) shell.say('No pair left. Undo or shuffle.');
  }

  function relayout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const { places } = level.layout;
    const cols = Math.max(...places.map((p) => p.x)) / 2 + 1;
    const rows = Math.max(...places.map((p) => p.y)) / 2 + 1;
    const top = Math.max(...places.map((p) => p.z));
    const w = Math.min((area.width - 4) / (cols + 0.25), (area.height - 4) / (rows * 1.22 + 0.3), 62);
    const h = w * 1.22;
    const d = Math.max(3, w * 0.12);
    unit = [w, h];
    const board = $('board');
    board.style.setProperty('--w', `${w}px`);
    board.style.setProperty('--h', `${h}px`);
    board.style.setProperty('--d', `${d}px`);
    board.style.width = `${cols * w + d}px`;
    board.style.height = `${rows * h + d}px`;
    const lift = (top * d) / 2; // higher tiles stand up and to the left, the pile stays in the middle
    places.forEach(({ x, y, z }, i) => {
      tiles[i].style.left = `${(x / 2) * w - z * d + lift}px`;
      tiles[i].style.top = `${(y / 2) * h - z * d + lift}px`;
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (step) { // to the nearest free tile in that direction
      e.preventDefault();
      const at = tiles.indexOf(document.activeElement);
      const free = tiles.map((_, i) => i).filter((i) => i !== at && L.isFree(level.layout, table, i));
      if (at < 0) { if (free.length) tiles[free[0]].focus(); return; }
      const { x, y } = level.layout.places[at];
      let best = -1;
      let cost = Infinity;
      for (const i of free) {
        const p = level.layout.places[i];
        const along = (p.x - x) * step[0] + (p.y - y) * step[1];
        const off = Math.abs((p.x - x) * step[1]) + Math.abs((p.y - y) * step[0]);
        if (along > 0 && along + off * 2 < cost) { cost = along + off * 2; best = i; }
      }
      if (best >= 0) tiles[best].focus({ preventScroll: true });
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('shuffle').addEventListener('click', shuffle);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.table) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
