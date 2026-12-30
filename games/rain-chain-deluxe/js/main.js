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
  let hinted = null; // a chain or { helper }
  let won = false;
  let busy = 0;
  let cursor = -1; // for the keyboard

  // What the helpers do, in the order of their colours.
  const TRICKS = ['shoots eight spines', 'turns three drops into presents', 'jumps in with a big splash', 'paints the drops around it aqua', 'digs away the two lowest rows'];
  const GIFTS = ['', 'a rocket', 'a rocket', 'a bomb', 'a sun'];
  const NEWS = {
    1: 'Draw a line through drops of one colour', 2: 'Six drops leave a rocket, eight a bomb, ten a sun', 3: 'Boxes break when you chain beside them',
    4: 'Aqua drops wake the frog. Then tap it!', 6: 'Frozen drops thaw when you chain beside them', 7: 'Red drops wake the hedgehog', 9: 'Bring the nuts down to the bottom',
    11: 'Blue drops wake the duck', 13: 'Boxes with iron bands need two hits', 16: 'Yellow drops wake the butterfly', 19: 'Purple drops wake the mole',
    21: 'Moss grows when you leave it alone', 27: 'Thick ice needs two hits', 36: 'Metal boxes need three hits',
  };

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'rain-chain-deluxe-v1',
    unit: ['chain', 'chains'],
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
    chain = [];
    hinted = null;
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

  const colorAt = (c) => L.loose(game.state.cells[c]);
  const ready = () => !won && performance.now() >= busy;

  /* ---------- Drawing a chain ---------- */

  function setChain(cells) {
    chain = cells;
    view.setChain(chain);
    if (!chain.length) { shell.say(''); return; }
    const n = chain.length;
    const gift = L.giftOf(chain);
    shell.say(n < L.SHORTEST ? '' : `${n} drops${gift ? `, leaves ${GIFTS[gift]}` : ''}`);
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
    shell.buzz(L.GIFTS.some(([n]) => n === chain.length) ? 20 : 8);
  }

  function release() {
    const cells = chain;
    chain = [];
    view.setChain([]);
    shell.say('');
    if (L.canChain(game.state, cells)) collect(cells);
    else if (cells.length > 1) Sound.nope();
  }

  /** Remembers how things are, for undo. */
  function remember() {
    game.history.push({ state: game.state, moves: game.moves });
    if (game.history.length > 40) game.history.shift();
  }

  function collect(cells) {
    follow(cells);
    remember();
    const result = L.collect(game.state, cells);
    game.moves++;
    Sound.pop(cells.length);
    after(result, view.play(result));
  }

  /** Lets a helper do its trick, which costs no move. */
  function help(i) {
    const helper = game.state.help[i];
    const name = L.HELPERS[helper.kind];
    if (!L.isReady(helper)) {
      Sound.nope();
      shell.say(`${L.FULL - helper.n} more ${L.NAMES[helper.kind]} to wake the ${name}. It ${TRICKS[helper.kind]}.`);
      return;
    }
    follow({ helper: i });
    remember();
    const result = L.help(game.state, i);
    Sound.whoosh();
    Sound.merge(6);
    after(result, view.play(result, i), `The ${name} ${TRICKS[helper.kind]}`);
  }

  /** Keeps the known way while the player follows it. */
  function follow(move) {
    route = route && JSON.stringify(route[0]) === JSON.stringify(move) ? route.slice(1) : null;
  }

  function after(result, seconds, text = '') {
    const woken = result.state.help.find((h, i) => L.isReady(h) && !L.isReady(game.state.help[i]));
    game.state = result.state;
    hinted = null;
    chain = [];
    won = L.isDone(result.state);
    busy = performance.now() + seconds * 1000;
    const fires = result.steps.flatMap((s) => s.fires);
    const breaks = result.steps.flatMap((s) => s.hits.concat(s.gone)).some(({ drop }) => !L.isDrop(drop) || L.iceOf(drop));
    const mine = level;
    fires.slice(0, 5).forEach(({ at, power }) => setTimeout(() => { if (level === mine) { if (power > 2) Sound.pop(9); else Sound.whoosh(); } }, at * 1000));
    if (breaks) setTimeout(() => { if (level === mine) Sound.drop(); }, 130);
    shell.buzz(fires.length ? [15, 30, 25] : 14);
    shell.say(result.blown ? 'No chains left, so the wind mixed them up' : text || (woken ? `The ${L.HELPERS[woken.kind]} is awake. Tap it!` : ''));
    shell.announce(`${text}${text ? '. ' : ''}${result.steps.reduce((n, s) => n + s.gone.length, 0)} gone. ${woken ? `The ${L.HELPERS[woken.kind]} is ready. ` : ''}${needs()}`);
    if (!won) { refresh(); return; }
    shell.setMoves(game.moves);
    shell.save({ level: game.level + 1 });
    const wait = seconds * 1000 + 250;
    setTimeout(() => { if (level === mine && won) { view.celebrate(); Sound.win(); shell.buzz([20, 40, 60]); } }, wait);
    setTimeout(() => { if (level === mine && won) shell.finish(L.lengthOf(computer())); }, wait + 1500);
  }

  const needs = () => {
    const { colors, box, ice, nut, moss } = L.goals(game.state);
    const left = colors.map((n, c) => (n > 0 ? `${n} ${L.NAMES[c]}` : '')).concat(box ? `${box} boxes` : '', ice ? `${ice} frozen` : '', nut ? `${nut} nuts` : '', moss ? `${moss} moss` : '').filter(Boolean);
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

  /** The first press draws a chain, the second one collects it. */
  function hint() {
    if (!ready()) return;
    if (hinted) { if (hinted.helper >= 0) help(hinted.helper); else collect(hinted); return; }
    if (!route || !route.length) route = !game.moves ? computer().slice() : L.findRoute(game.state);
    if (!route) { shell.say('No idea this time'); return; }
    [hinted] = route;
    chain = [];
    if (hinted.helper >= 0) {
      const name = L.HELPERS[game.state.help[hinted.helper].kind];
      view.setPicked(hinted.helper);
      shell.say(`Let the ${name} help`);
      shell.announce(`Hint: use the ${name}. Press Hint again to do so.`);
      return;
    }
    view.setChain(hinted, true);
    shell.say('Press Hint again to take this');
    shell.announce(`Hint: ${hinted.length} ${L.NAMES[colorAt(hinted[0])]} drops, starting at ${where(hinted[0])}. Press Hint again to take them.`);
  }

  function forget() {
    if (!hinted) return;
    hinted = null;
    view.setPicked(-1);
    setChain([]);
  }

  /* ---------- Input ---------- */

  function nameOf(d) {
    if (d === L.NONE) return 'nothing';
    if (L.boxOf(d)) return `box, ${L.boxOf(d)} ${L.boxOf(d) > 1 ? 'hits' : 'hit'}`;
    if (d === L.NUT) return 'nut';
    if (d === L.MOSS) return 'moss';
    return `${L.iceOf(d) ? 'frozen ' : ''}${L.NAMES[L.colorOf(d)]}${L.powerOf(d) ? ` with ${GIFTS[L.powerOf(d)]}` : ''}`;
  }
  const where = (c) => `row ${Math.floor(c / L.COLS) + 1}, column ${(c % L.COLS) + 1}`;
  let finger = null; // where it was last

  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !ready()) return;
    finger = [e.clientX, e.clientY];
    $('board').setPointerCapture(e.pointerId);
    view.setCursor(-1);
    forget();
    const i = view.helperAt(e.clientX, e.clientY);
    if (i >= 0) { finger = null; help(i); return; }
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
  // 1 to 3 call the helpers.
  const KEYS = {
    arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
  };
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
      const to = y * L.COLS + x;
      if (chain.length) { extend(to); cursor = chain[chain.length - 1]; } else cursor = to;
      view.setCursor(cursor);
      shell.announce(`${nameOf(game.state.cells[cursor])}, ${where(cursor)}${chain.length ? `, chain of ${chain.length}` : ''}`);
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      if (chain.length) release(); else if (cursor >= 0) begin(cursor);
    } else if (key >= '1' && key <= '3' && game.state.help[key - 1]) { forget(); help(key - 1); }
    else if (key === 'escape' && chain.length) setChain([]);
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
  // Levels and their moves are the same every time, so a saved field can simply go on.
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  relayout();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
