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
  let hinted = -1; // the cell a hint points at
  let won = false;
  let busy = 0;
  let cursor = -1; // for the keyboard

  const NEWS = {
    1: 'Tap touching blocks of one colour', 2: 'Five blocks leave a rocket, seven a bomb', 3: 'Boxes break when you pop beside them',
    4: 'Presents that touch go off together', 6: 'Pop blocks in a puddle to dry it', 9: 'Bring the ducks down to the bottom',
    13: 'Pop beside a bubble to free the block', 17: 'Boxes with iron bands need two hits', 22: 'Deep puddles dry in two steps', 28: 'Metal boxes need three hits',
  };

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'puddle-blocks-deluxe-v1',
    unit: ['tap', 'taps'],
    done: 'All done in',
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
    if (!game.moves && !game.history.length && NEWS[number]) shell.say(NEWS[number]);
  }

  function show() {
    hinted = -1;
    route = null;
    cursor = -1;
    busy = 0;
    view.setField(game.state, level.start);
    refresh();
  }

  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game });
  }

  const ready = () => !won && performance.now() >= busy;

  /* ---------- Playing ---------- */

  /** Remembers how things are, for undo. */
  function remember() {
    game.history.push({ state: game.state, moves: game.moves });
    if (game.history.length > 40) game.history.shift();
  }

  function tap(cell) {
    forget();
    const { state } = game;
    const result = L.tap(state, cell);
    if (!result) { if (L.loose(state.cells[cell]) >= 0) Sound.nope(); return; }
    follow(cell);
    remember();
    game.moves++;
    const size = L.groupAt(state, cell).length;
    if (L.isGift(state.cells[cell])) { Sound.whoosh(); if (size > 1) Sound.merge(7); } else Sound.pop(size);
    after(result, view.play(result));
  }

  /** Keeps the known way while the player follows it. */
  function follow(move) {
    route = route && route[0] === move ? route.slice(1) : null;
  }

  function after(result, seconds) {
    game.state = result.state;
    won = L.isDone(result.state);
    busy = performance.now() + seconds * 1000;
    const fires = result.steps.flatMap((s) => s.fires);
    const breaks = result.steps.flatMap((s) => s.hits.concat(s.gone)).some(({ drop }) => L.boxOf(drop) || L.bubbleOf(drop) || drop === L.DUCK);
    const mine = level;
    fires.slice(0, 5).forEach(({ at, power }) => setTimeout(() => { if (level === mine) { if (power >= L.BOMB) Sound.pop(9); else Sound.whoosh(); } }, at * 1000));
    if (breaks) setTimeout(() => { if (level === mine) Sound.drop(); }, 130);
    shell.buzz(fires.length ? [15, 30, 25] : 14);
    shell.say(result.blown ? 'No groups left, so the wind mixed them up' : '');
    shell.announce(`${result.steps.reduce((n, s) => n + s.gone.length, 0)} gone. ${needs()}`);
    if (!won) { refresh(); return; }
    shell.setMoves(game.moves);
    shell.save({ level: game.level + 1 });
    const wait = seconds * 1000 + 250;
    setTimeout(() => { if (level === mine && won) { view.celebrate(); Sound.win(); shell.buzz([20, 40, 60]); } }, wait);
    setTimeout(() => { if (level === mine && won) shell.finish(computer().length); }, wait + 1500);
  }

  const needs = () => {
    const { colors, box, bubble, duck, puddle } = L.goals(game.state);
    const left = colors.map((n, c) => (n > 0 ? `${n} ${L.NAMES[c]}` : '')).concat(box ? `${box} boxes` : '', bubble ? `${bubble} bubbles` : '', duck ? `${duck} ducks` : '', puddle ? `${puddle} puddles` : '').filter(Boolean);
    return left.length ? `Still to do: ${left.join(', ')}.` : 'All done.';
  };
  const computer = () => { best = best || L.findRoute(level.start); return best; };

  function undo() {
    if (won || !game.history.length) return;
    Object.assign(game, game.history.pop());
    shell.say('');
    Sound.drop();
    show();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    remember();
    Object.assign(game, { state: level.start, moves: 0 });
    shell.say('');
    Sound.drop();
    show();
  }

  /** The first press marks a group, the second one taps it. */
  function hint() {
    if (!ready()) return;
    if (hinted >= 0) { tap(hinted); return; }
    if (!route || !route.length) route = !game.moves ? computer().slice() : L.findRoute(game.state);
    if (!route) { shell.say('No idea this time'); return; }
    [hinted] = route;
    const group = L.groupAt(game.state, hinted);
    view.setMarked(group, true);
    shell.say('Press Hint again to tap this');
    shell.announce(`Hint: ${nameOf(hinted)}, ${where(hinted)}. Press Hint again to tap it.`);
  }

  function forget() {
    if (hinted < 0) return;
    hinted = -1;
    view.setMarked([]);
    shell.say('');
  }

  /* ---------- Input ---------- */

  const GIFTS = { [L.ROW]: 'rocket, flies left and right', [L.COLUMN]: 'rocket, flies up and down', [L.BOMB]: 'bomb' };
  function nameOf(cell) {
    const d = game.state.cells[cell];
    const wet = game.state.floor[cell] ? ', in a puddle' : '';
    if (d === L.NONE) return 'nothing';
    if (L.boxOf(d)) return `box, ${L.boxOf(d)} ${L.boxOf(d) > 1 ? 'hits' : 'hit'}${wet}`;
    if (d === L.DUCK) return `duck${wet}`;
    if (d >= L.SUN) return `${L.NAMES[L.colorOf(d)]} sun${wet}`;
    if (L.isGift(d)) return GIFTS[d] + wet;
    if (L.bubbleOf(d)) return `${L.NAMES[L.colorOf(d)]} in a bubble${wet}`;
    const { length } = L.groupAt(game.state, cell);
    return `${L.NAMES[d]}${length > 1 ? `, group of ${length}` : ''}${wet}`;
  }
  const where = (c) => `row ${Math.floor(c / L.COLS) + 1}, column ${(c % L.COLS) + 1}`;
  let pressed = -1;

  const mark = (cell) => view.setMarked(cell >= 0 && L.canTap(game.state, cell) ? L.groupAt(game.state, cell) : []);

  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !ready()) return;
    forget();
    view.setCursor(-1);
    pressed = view.cellAt(e.clientX, e.clientY);
    $('board').setPointerCapture(e.pointerId);
    mark(pressed);
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || hinted >= 0 || !ready()) return;
    const cell = view.cellAt(e.clientX, e.clientY);
    if (pressed >= 0) { if (cell !== pressed) { pressed = -1; mark(-1); } } else if (e.pointerType === 'mouse' && !e.buttons) mark(cell);
  });
  $('board').addEventListener('pointerup', (e) => {
    const cell = pressed;
    pressed = -1;
    if (!e.isPrimary || cell < 0) return;
    view.setMarked([]);
    if (ready()) tap(cell);
  });
  $('board').addEventListener('pointercancel', () => { pressed = -1; mark(-1); });
  $('board').addEventListener('pointerleave', () => { if (hinted < 0) mark(-1); });

  // Keyboard: arrows move, Enter taps.
  const KEYS = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || !ready()) return;
    const key = e.key.toLowerCase();
    if (KEYS[key]) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      forget();
      const from = cursor < 0 ? L.N - L.COLS : cursor;
      const x = (from % L.COLS) + KEYS[key][0];
      const y = Math.floor(from / L.COLS) + KEYS[key][1];
      if (x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS) return;
      cursor = y * L.COLS + x;
      view.setCursor(cursor);
      mark(cursor);
      shell.announce(`${nameOf(cursor)}, ${where(cursor)}`);
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      if (cursor >= 0) tap(cursor);
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  const relayout = () => view.layout($('stage').getBoundingClientRect());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  const saved = shell.saved;
  // Levels and their moves are the same every time, so a saved field can simply go on.
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  relayout();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
