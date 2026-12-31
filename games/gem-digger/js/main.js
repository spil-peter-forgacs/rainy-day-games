/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const KEYS = { arrowright: 0, arrowleft: 1, arrowdown: 2, arrowup: 3, d: 0, a: 1, s: 2, w: 3 };
  const NAMES = ['right', 'left', 'down', 'up'];

  let level = null;
  let game = null; // { level, state, history, moves }
  let best = null; // the computer's way from the start
  let route = null; // known way from here, used for hints
  let hinted = -1;
  let won = false;

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'gem-digger-v1',
    unit: ['step', 'steps'],
    done: 'All gems in',
    onLevel: (number) => startLevel(number),
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, history: [], moves: 0 }, saved);
    best = null;
    route = null;
    won = false;
    shell.enter(number);
    view.setLevel(level);
    relayout();
    show();
    if (game.moves) return;
    const news = { 1: 'Swipe to dig. Find all gems, then go home', 2: 'Stones fall when nothing is below them', 3: 'Stones can be pushed to the side', 4: 'Never dig down right below a stone' };
    if (news[number]) shell.say(news[number]);
  }

  function show() {
    hinted = -1;
    view.setState(game.state);
    refresh();
    if (game.state.squashed) shell.say('Ouch! Undo takes back the last step');
  }

  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    $('hint').disabled = game.state.squashed;
    if (!won) shell.save({ ...game, history: game.history.slice(-40) });
  }

  /* ---------- Playing ---------- */

  function move(way) {
    if (won || game.state.squashed) return false;
    const result = L.step(level, game.state, way);
    if (!result) { view.nudge(way); Sound.nope(); return false; }
    route = route && route[0] === way ? route.slice(1) : null;
    game.history.push([game.state, game.moves]);
    if (game.history.length > 300) game.history.shift();
    const wait = view.busy() * 1000;
    game.state = result.state;
    game.moves++;
    hinted = -1;
    view.go(result, way);
    shell.say('');
    if (result.gem) Sound.merge(3 + (game.moves % 5)); else if (result.push) Sound.turn(); else Sound.tick();
    shell.buzz(result.gem ? 16 : 6);
    if (result.falls.length) setTimeout(() => Sound.drop(), wait + 260);
    won = L.isDone(game.state);
    refresh();
    const mine = game.state;
    if (game.state.squashed) {
      setTimeout(() => { if (game.state === mine) { Sound.nope(); shell.buzz(60); shell.say('Ouch! Undo takes back the last step'); } }, wait + 330);
      shell.announce('A stone fell on you. Undo takes back the last step.');
      return false;
    }
    if (won) { win(wait); return false; }
    const { left } = game.state;
    if (result.gem || result.falls.some((f) => f.hit)) {
      if (!left) shell.say('All gems! Now go home');
      shell.announce(left ? `A gem. ${left} left.` : 'All gems found. Go to the burrow.');
    }
    return true;
  }

  function win(wait) {
    shell.save({ level: game.level + 1 });
    shell.announce('Home with all gems.');
    const mine = level;
    setTimeout(() => { if (level === mine && won) { view.celebrate(); Sound.win(); shell.buzz([20, 40, 60]); } }, wait + 250);
    setTimeout(() => { if (level === mine && won) shell.finish(Math.min(level.target, computer().length)); }, wait + 1900);
  }
  const computer = () => {
    best = best || L.findRoute(level, level.start);
    // A small ground is worth a closer look when there is a shorter way.
    if (best.length > level.target && level.w * level.h < 81) best = L.look(level, level.start, 20, 8, 2000) || best;
    return best;
  };

  function back(state, moves) {
    Object.assign(game, { state, moves });
    route = null;
    shell.say('');
    Sound.drop();
    show();
  }
  function undo() { if (!won && game.history.length) back(...game.history.pop()); }
  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    game.history.push([game.state, game.moves]);
    back(level.start, 0);
  }

  /** The first press shows a step, the second one makes it. */
  function hint() {
    if (won || game.state.squashed) return;
    if (hinted >= 0) { move(hinted); return; }
    if (!route || !route.length) route = game.moves ? L.findRoute(level, game.state) : computer().slice();
    if (!route) { shell.say('I see no way from here. Undo some steps'); return; }
    [hinted] = route;
    view.setArrow(hinted);
    shell.say('Press Hint again to go there');
    shell.announce(`Hint: go ${NAMES[hinted]}. Press Hint again to do so.`);
  }

  /** Ways through tunnels to a cell that was tapped, or to it when it lies next to a tunnel. */
  function wayTo(cell) {
    const seen = new Set([game.state.mole]);
    const queue = [{ state: game.state, ways: [] }];
    for (const { state, ways } of queue) {
      for (let way = 0; way < 4; way++) {
        const result = L.step(level, state, way);
        if (!result || result.state.squashed || result.push) continue;
        const to = result.state.mole;
        if (seen.has(to)) continue;
        if (to === cell) return ways.concat(way);
        if (result.dug || result.gem || result.falls.length || result.state.home) continue;
        seen.add(to);
        queue.push({ state: result.state, ways: ways.concat(way) });
      }
    }
    return null;
  }

  function tap(cell) {
    if (cell < 0 || won || game.state.squashed) return;
    const { mole } = game.state;
    if (hinted >= 0) { hinted = -1; view.setArrow(null); shell.say(''); }
    const beside = L.WAYS.findIndex(([u, v]) => mole % level.w + u === cell % level.w && Math.floor(mole / level.w) + v === Math.floor(cell / level.w));
    if (beside >= 0) { move(beside); return; }
    const ways = wayTo(cell);
    if (ways) for (const way of ways) if (!move(way)) break;
  }

  /* ---------- Input ---------- */

  let from = null; // where the finger went down, or where it last made a step
  let swiped = false;
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || won) return;
    from = [e.clientX, e.clientY];
    swiped = false;
    $('board').setPointerCapture(e.pointerId);
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !from || won) return;
    const [dx, dy] = [e.clientX - from[0], e.clientY - from[1]];
    // The first step comes early, the next ones after a whole cell, so one swipe is one step.
    const far = swiped ? view.cellSize() * 0.95 : 24;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < far) return;
    from = [e.clientX, e.clientY];
    swiped = true;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 1) : dy > 0 ? 2 : 3);
  });
  $('board').addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !from) return;
    from = null;
    if (!swiped) tap(view.cellAt(e.clientX, e.clientY));
  });
  $('board').addEventListener('pointercancel', () => { from = null; });

  const THINGS = ['tunnel', 'earth', 'rock', 'stone', 'gem', 'burrow'];
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    if (KEYS[key] !== undefined) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      if (move(KEYS[key]) && !$('status').classList.contains('strong')) {
        const { mole, cells } = game.state;
        const around = L.WAYS.map(([u, v], way) => { const [x, y] = [mole % level.w + u, Math.floor(mole / level.w) + v]; return x < 0 || y < 0 || x >= level.w || y >= level.h ? '' : `${NAMES[way]} ${THINGS[cells[y * level.w + x]]}`; });
        shell.announce(around.filter(Boolean).join(', '));
      }
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  const relayout = () => { if (level) view.layout($('stage').getBoundingClientRect()); };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  const { saved } = shell;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
