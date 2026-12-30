/* Game state, meadow and input. Menus, scores, clock and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const LONG = 380; // milliseconds that make a long press
  const [PLAIN, MARKED, SPLASHED] = [0, 1, 2];
  const UMBRELLA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v2M12 13v6a2.4 2.4 0 0 0 4.8 0" fill="none" stroke="#12323b" stroke-width="2" stroke-linecap="round"/><path d="M2 14a10 9.5 0 0 1 20 0q-1.7-1.6-3.3 0-1.7-1.6-3.4 0Q12 12.4 8.7 14q-1.7-1.6-3.4 0-1.6-1.6-3.3 0z" fill="#ffd034" stroke="#12323b" stroke-width="1.3" stroke-linejoin="round"/></svg>';

  let meadow = null; // what createLevel() returned
  let number = 1;
  let opened = [];
  let marks = []; // PLAIN, MARKED, or SPLASHED for a puddle found the wet way
  let history = [];
  let hints = 0;
  let splashes = 0;
  let marking = false;
  let hinted = null;
  let won = false;
  let cells = [];
  let spots = []; // middle of every cell, in cell widths
  let turned = false;

  const shell = window.createShell({
    store: 'dry-feet-v1',
    done: 'Crossed in',
    timed: true,
    onLevel: (k) => startLevel(k),
  });

  const unpack = (text) => text.split('').map(Number);

  function startLevel(k, saved) {
    meadow = L.createLevel(k);
    number = k;
    opened = saved ? unpack(saved.opened) : meadow.start.slice();
    marks = saved ? unpack(saved.marks) : new Array(opened.length).fill(PLAIN);
    history = saved ? saved.history : [];
    hints = saved ? saved.hints : 0;
    splashes = saved ? saved.splashes : 0;
    won = false;
    hinted = null;
    setMarking(false);
    shell.setMoves(saved ? saved.time : 0);
    shell.enter(k);
    build();
    relayout();
    refresh();
    if (k === 1 && !history.length) shell.say('Numbers count the puddles next to them');
    else if (k === 2 && !history.length) shell.say('Hold a cell to mark a puddle');
    else if (k === 6 && !history.length) shell.say('Six sides here, so six neighbours');
    else shell.say('');
  }

  const snapshot = () => [opened.join(''), marks.join('')];

  function save() {
    if (!won) {
      const [o, m] = snapshot();
      shell.save({ level: number, opened: o, marks: m, history: history.slice(-60), hints, splashes, time: shell.time() });
    }
  }

  /* ---------- Playing ---------- */

  function remember() {
    history.push(snapshot());
    if (history.length > 300) history.shift();
  }

  function toggle(cell) {
    if (opened[cell] || marks[cell] === SPLASHED) return;
    remember();
    marks[cell] = marks[cell] ? PLAIN : MARKED;
    if (marks[cell]) Sound.pick(); else Sound.drop();
    shell.buzz(12);
    done();
  }

  /** Steps on these cells, starting from `from`. Puddles splash. */
  function stepOn(list, from) {
    const targets = list.filter((c) => !opened[c] && !marks[c]);
    if (!targets.length) return;
    remember();
    let fresh = [];
    let wet = 0;
    for (const c of targets) {
      if (meadow.wet[c]) { marks[c] = SPLASHED; wet++; } else fresh = fresh.concat(L.open(meadow, opened, c));
    }
    for (const c of fresh) marks[c] = PLAIN;
    splashes += wet;
    done();
    for (const c of targets.concat(fresh)) {
      cells[c].style.setProperty('--far', distance(c, from));
      cells[c].classList.add(marks[c] === SPLASHED ? 'splash' : 'new');
    }
    if (wet) {
      Sound.pour(0.35, 0.9, 0.2);
      shell.buzz(60);
      shell.say(splashes === 1 ? 'Splash! Wet feet.' : `Splash! ${splashes} times now.`);
      shell.announce('Splash, that was a puddle.');
    } else {
      if (fresh.length > 3) Sound.pop(Math.min(8, 2 + fresh.length / 4)); else Sound.drop();
      shell.announce(`${fresh.length} dry. ${meadow.counts[from] ? `This one shows ${meadow.counts[from]}.` : ''}`);
    }
    if (meadow.wet.every((w, c) => w || opened[c])) win(from);
  }

  const distance = (a, b) => Math.hypot(spots[a][0] - spots[b][0], spots[a][1] - spots[b][1]).toFixed(1);

  /** A tap, or with `other` a long press or right click. */
  function press(cell, other) {
    if (won) return;
    if (hinted) clearHint();
    if (opened[cell]) {
      // A number with all its puddles marked opens the rest around it.
      const around = meadow.near[cell].filter((c) => !opened[c]);
      const known = around.filter((c) => marks[c]).length;
      if (meadow.counts[cell] && known === meadow.counts[cell] && known < around.length) stepOn(around, cell);
      return;
    }
    if (marking !== other) toggle(cell);
    else if (marks[cell]) { Sound.nope(); if (marks[cell] === MARKED) shell.say('Marked as a puddle. Hold it to take that away.'); }
    else { shell.say(''); stepOn([cell], cell); }
  }

  function done() {
    clearHint();
    refresh();
    save();
  }

  function win(from) {
    won = true;
    shell.stopClock();
    shell.save({ level: number + 1 });
    marks = marks.map((m, c) => (meadow.wet[c] ? SPLASHED : PLAIN));
    refresh();
    cells.forEach((el, c) => {
      el.classList.remove('new');
      el.style.setProperty('--far', distance(c, from));
      el.classList.add('wave');
    });
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = meadow;
    const notes = [[hints, 'hint', 'hints'], [splashes, 'splash', 'splashes']].filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
    setTimeout(() => { if (meadow === mine && won) shell.finish(0, { note: notes.join(', ') }); }, 1600);
  }

  function undo() {
    if (won || !history.length) return;
    const [o, m] = history.pop();
    opened = unpack(o);
    marks = unpack(m);
    shell.say('');
    Sound.drop();
    done();
  }

  /** Restarting can be undone, so it never needs a confirmation. The clock keeps running. */
  function restart() {
    if (won) return;
    remember();
    opened = meadow.start.slice();
    marks = marks.map(() => PLAIN);
    shell.say('');
    Sound.drop();
    done();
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
      const { dry, wet, wrong } = hinted;
      if (wrong !== undefined) { toggle(wrong); return; }
      if (dry.length) { stepOn(dry, dry[0]); return; }
      remember();
      for (const c of wet) marks[c] = MARKED;
      Sound.pick();
      done();
      return;
    }
    const wrong = marks.findIndex((m, c) => m === MARKED && !meadow.wet[c]);
    const step = wrong >= 0 ? { wrong, dry: [wrong], wet: [], from: [], why: 'This one is dry, it needs no umbrella' } : L.deduce(meadow, opened, marks);
    if (!step) return;
    hints++;
    hinted = step;
    for (const c of step.from) cells[c].classList.add('look');
    for (const c of step.dry.concat(step.wet)) cells[c].classList.add('hinted');
    shell.say(`${step.why}.`);
    shell.announce(`${step.why}. ${step.from.map(where).join(', ')}. Press Hint again to do it.`);
    save();
  }

  /* ---------- Meadow ---------- */

  const where = (c) => `row ${Math.floor(c / meadow.cols) + 1}, column ${(c % meadow.cols) + 1}`;

  function build() {
    const { cols, hex } = meadow;
    spots = opened.map((_, c) => {
      const [x, y] = [c % cols, Math.floor(c / cols)];
      return hex ? [x + (y % 2) / 2 + 0.5, y * 0.866 + 0.577] : [x + 0.5, y + 0.5];
    });
    cells = opened.map((_, c) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.dataset.cell = c;
      return el;
    });
    $('board').classList.toggle('hex', hex);
    $('board').replaceChildren(...cells);
  }

  function refresh() {
    cells.forEach((el, c) => {
      const look = opened[c] ? `cell${meadow.counts[c] ? ` n${Math.min(meadow.counts[c], 6)}` : ''}` : marks[c] === SPLASHED ? 'cell wet' : 'cell closed';
      const key = `${look}${marks[c]}`;
      if (el.key === key) return;
      const first = el.key === undefined;
      el.key = key;
      el.className = look;
      if (opened[c]) el.textContent = meadow.counts[c] || '';
      else if (marks[c] === SPLASHED) el.innerHTML = '<i></i>';
      else if (marks[c] === MARKED) { el.innerHTML = UMBRELLA; if (!first) el.firstChild.classList.add('put'); } else el.textContent = '';
      el.setAttribute('aria-label', `${where(c)}: ${opened[c] ? meadow.counts[c] || 'dry' : ['closed', 'marked', 'puddle'][marks[c]]}`);
    });
    const left = meadow.puddles - marks.filter(Boolean).length;
    $('mark').lastChild.textContent = `Mark (${left})`;
    $('mark').setAttribute('aria-label', `Mark puddles, ${left} left`);
    $('undo').disabled = !history.length;
    $('restart').disabled = opened.every((o, c) => o === meadow.start[c]) && !marks.some(Boolean);
  }

  function setMarking(on) {
    marking = on;
    $('mark').setAttribute('aria-pressed', String(on));
  }

  /** The meadow lies on its side when that gives bigger cells. */
  function relayout() {
    if (!meadow) return;
    const area = $('stage').getBoundingClientRect();
    const { cols, rows, hex } = meadow;
    const [w, h] = hex ? [cols + 0.5, (rows - 1) * 0.866 + 1.155] : [cols, rows];
    const upright = Math.min(area.width / w, area.height / h);
    const lying = Math.min(area.width / h, area.height / w);
    turned = lying > upright * 1.05;
    const unit = Math.min(Math.max(upright, lying), 58);
    const tall = hex ? 1.155 : 1;
    const gap = hex ? 2 : Math.max(2, unit * 0.06);
    const board = $('board');
    board.classList.toggle('turned', turned);
    board.style.width = `${unit * (turned ? h : w)}px`;
    board.style.height = `${unit * (turned ? w : h)}px`;
    board.style.setProperty('--w', `${unit * (turned ? tall : 1) - gap}px`);
    board.style.setProperty('--h', `${unit * (turned ? 1 : tall) - gap}px`);
    cells.forEach((el, c) => {
      const [x, y] = turned ? [spots[c][1], spots[c][0]] : spots[c];
      el.style.left = `${(x - (turned ? tall : 1) / 2) * unit + gap / 2}px`;
      el.style.top = `${(y - (turned ? 1 : tall) / 2) * unit + gap / 2}px`;
    });
  }

  /* ---------- Input ---------- */

  let held = null; // { cell, x, y, timer }
  let ignoreClick = false;
  const cellOf = (e) => { const el = e.target.closest('.cell'); return el ? Number(el.dataset.cell) : -1; };
  const release = () => { if (held) clearTimeout(held.timer); held = null; };

  $('board').addEventListener('pointerdown', (e) => {
    release();
    ignoreClick = false;
    const cell = cellOf(e);
    if (cell < 0 || e.button || !e.isPrimary) return;
    held = { cell, x: e.clientX, y: e.clientY };
    held.timer = setTimeout(() => { ignoreClick = true; held = null; press(cell, true); }, LONG);
  });
  $('board').addEventListener('pointermove', (e) => { if (held && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 12) release(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) $('board').addEventListener(type, release);
  $('board').addEventListener('click', (e) => {
    const cell = cellOf(e);
    if (cell >= 0 && !ignoreClick) press(cell, false);
    ignoreClick = false;
  });
  $('board').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (e.button === 2 && e.pointerType !== 'touch' && cellOf(e) >= 0) press(cellOf(e), true);
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    const at = cells.indexOf(document.activeElement);
    if (step) {
      e.preventDefault();
      if (at < 0) { cells[meadow.start.indexOf(1)].focus({ preventScroll: true }); return; }
      const [dx, dy] = turned ? [step[1], step[0]] : step;
      const toward = (c) => ((spots[c][0] - spots[at][0]) * dx + (spots[c][1] - spots[at][1]) * dy) / distance(c, at);
      const [best] = meadow.near[at].slice().sort((a, b) => toward(b) - toward(a));
      if (toward(best) > 0.6) cells[best].focus({ preventScroll: true });
    } else if (key === 'm' && at >= 0) toggle(at);
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('mark').addEventListener('click', () => setMarking(!marking));
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.opened) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
