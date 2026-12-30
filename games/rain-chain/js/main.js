/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null; // what createLevel() returned
  let game = { level: 1, state: null, history: [], moves: 0 };
  let best = null; // the computer's way from the start
  let route = null; // known way from here, used for hints
  let chain = []; // being drawn now
  let hinted = null;
  let won = false;
  let busy = 0;
  let cursor = -1; // for the keyboard

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'rain-chain-v1',
    unit: ['chain', 'chains'],
    done: 'Jars full in',
    onLevel: (number) => startLevel(number),
    onSettings: (settings) => { if (level) view.setSymbols(settings.symbols); },
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, history: [], moves: 0 }, saved);
    best = null;
    won = false;
    shell.enter(number);
    show();
    if (!game.moves && !game.history.length) {
      if (number === 1) shell.say('Draw a line through drops of one colour');
      else if (number === 2) shell.say('A chain of six leaves a cloud');
      else if (number === 6) shell.say('Stones break when a drop beside them goes');
    }
  }

  function show() {
    chain = [];
    hinted = null;
    route = null;
    cursor = -1;
    busy = 0;
    view.setField(game.state, level.need);
    refresh();
  }

  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game });
  }

  const colorAt = (c) => L.colorOf(game.state.cells[c]);
  const ready = () => !won && performance.now() >= busy;

  /* ---------- Drawing a chain ---------- */

  function setChain(cells) {
    chain = cells;
    view.setChain(chain);
    if (!chain.length) { shell.say(''); return; }
    const n = chain.length;
    shell.say(n < L.SHORTEST ? '' : `${n} drops${n >= L.LONG ? ', leaves a cloud' : ''}`);
  }

  function begin(cell) {
    if (cell < 0 || colorAt(cell) < 0) return;
    hinted = null;
    setChain([cell]);
    Sound.merge(0);
    shell.buzz(8);
  }

  /** Adds a cell to the chain, or takes the last one back when the finger returns. */
  function extend(cell) {
    if (cell < 0 || !chain.length || cell === chain[chain.length - 1]) return;
    if (cell === chain[chain.length - 2]) { setChain(chain.slice(0, -1)); Sound.merge(chain.length - 1); return; }
    if (chain.includes(cell) || colorAt(cell) !== colorAt(chain[0]) || !L.NEAR[cell].includes(chain[chain.length - 1])) return;
    setChain(chain.concat(cell));
    Sound.merge(chain.length - 1);
    shell.buzz(chain.length === L.LONG ? 20 : 8);
  }

  function release() {
    const cells = chain;
    chain = [];
    view.setChain([]);
    shell.say('');
    if (L.canChain(game.state, cells)) collect(cells);
    else if (cells.length > 1) Sound.nope();
  }

  function collect(cells) {
    // Keep the known way while the player follows it.
    if (route && route[0].join() === cells.join()) route = route.slice(1); else route = null;
    const before = game.state;
    const result = L.collect(before, cells);
    game.history.push(before);
    if (game.history.length > 60) game.history.shift();
    game.state = result.state;
    game.moves++;
    hinted = null;
    chain = [];
    won = L.isDone(result.state);
    busy = performance.now() + view.rain(result) * 1000;
    const clouds = result.gone.some(({ drop }) => L.isCloud(drop));
    Sound.pop(result.gone.length);
    shell.buzz(clouds ? [15, 30, 25] : 14);
    shell.say(result.blown ? 'No chains left, so the wind mixed them up' : '');
    shell.announce(`${result.gone.length} collected. ${needs()}`);
    if (!won) { refresh(); return; }
    shell.setMoves(game.moves);
    shell.save({ level: game.level + 1 });
    const mine = level;
    setTimeout(() => { if (level === mine && won) { view.celebrate(); Sound.win(); shell.buzz([20, 40, 60]); } }, 650);
    setTimeout(() => { if (level === mine && won) shell.finish(computer().length); }, 2100);
  }

  const needs = () => {
    const left = game.state.need.map((n, c) => (n > 0 ? `${n} ${L.NAMES[c]}` : '')).filter(Boolean);
    return left.length ? `Still needed: ${left.join(', ')}.` : 'All jars are full.';
  };
  const computer = () => { best = best || L.findRoute(level.start); return best; };

  function undo() {
    if (won || !game.history.length) return;
    const last = game.history.pop();
    if (last.start) Object.assign(game, { state: last.state, moves: last.moves });
    else { game.state = last; game.moves--; }
    shell.say('');
    Sound.drop();
    show();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    game.history.push({ start: true, state: game.state, moves: game.moves });
    Object.assign(game, { state: level.start, moves: 0 });
    shell.say('');
    Sound.drop();
    show();
  }

  /** The first press draws a chain, the second one collects it. */
  function hint() {
    if (!ready()) return;
    if (hinted) { collect(hinted); return; }
    if (!route || !route.length) route = game.moves ? L.findRoute(game.state) : computer();
    [hinted] = route;
    chain = [];
    view.setChain(hinted, true);
    shell.say('Press Hint again to take this');
    shell.announce(`Hint: ${hinted.length} ${L.NAMES[colorAt(hinted[0])]} drops, starting at ${where(hinted[0])}. Press Hint again to take them.`);
  }

  /* ---------- Input ---------- */

  const where = (c) => `row ${Math.floor(c / L.COLS) + 1}, column ${(c % L.COLS) + 1}`;
  let finger = null; // where it was last

  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !ready()) return;
    finger = [e.clientX, e.clientY];
    $('board').setPointerCapture(e.pointerId);
    view.setCursor(-1);
    if (hinted) { hinted = null; setChain([]); }
    begin(view.cellAt(e.clientX, e.clientY, 0.71));
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !finger) return;
    const [x, y] = finger; // look along the way, a fast finger skips cells
    const steps = Math.max(1, Math.ceil(Math.hypot(e.clientX - x, e.clientY - y) / 8));
    for (let i = 1; i <= steps; i++) extend(view.cellAt(x + ((e.clientX - x) * i) / steps, y + ((e.clientY - y) * i) / steps));
    finger = [e.clientX, e.clientY];
  });
  $('board').addEventListener('pointerup', (e) => { if (e.isPrimary && finger) { finger = null; release(); } });
  $('board').addEventListener('pointercancel', () => { finger = null; setChain([]); });

  // Keyboard: arrows move, Enter starts a chain, arrows and Q E Z C draw it, Enter takes it.
  const KEYS = {
    arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
  };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || !ready()) return;
    const key = e.key.toLowerCase();
    if (KEYS[key]) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      const from = cursor < 0 ? L.N - L.COLS : cursor;
      const x = (from % L.COLS) + KEYS[key][0];
      const y = Math.floor(from / L.COLS) + KEYS[key][1];
      if (x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS) return;
      const to = y * L.COLS + x;
      if (chain.length) { extend(to); cursor = chain[chain.length - 1]; } else cursor = to;
      view.setCursor(cursor);
      shell.announce(`${L.NAMES[colorAt(cursor)] || 'stone'}, ${where(cursor)}${chain.length ? `, chain of ${chain.length}` : ''}`);
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      if (chain.length) release(); else if (cursor >= 0) begin(cursor);
    } else if (key === 'escape' && chain.length) setChain([]);
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  const relayout = () => view.layout($('stage').getBoundingClientRect());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  const saved = shell.saved;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  relayout();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
