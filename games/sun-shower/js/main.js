/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const WIDTH = 20; // search effort for the "can be done in" number
  const STEEPEST = Math.PI / 2 - L.FLATTEST;

  let level = null; // what createLevel() returned
  let game = { level: 1, state: null, history: [], moves: 0 };
  let won = false;
  let best = []; // the computer's shortest way from the start
  let route = []; // known way from here, used for hints
  let search = null;
  let job = 0; // number of the running hint search; a newer one replaces it
  let hinted = null; // the shot a hint is pointing at
  let angle = 0; // keyboard aim

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'sun-shower-v1',
    unit: ['shot', 'shots'],
    done: 'Sky cleared in',
    onLevel: (number) => startLevel(number),
    onSettings: (settings) => view.setSymbols(settings.symbols),
  });
  const nameOf = (color) => view.PALETTE[color].name;

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, history: [], moves: 0 }, saved);
    won = false;
    best = level.route;
    shell.enter(number);
    findBest();
    show();
  }

  /** Looks for something shorter than the built-in solution, in slices so play stays smooth. */
  function findBest() {
    const mine = L.findRoute(level.start, WIDTH);
    search = mine;
    const slice = () => { if (search === mine && !useBest(mine.run(6))) setTimeout(slice, 30); };
    setTimeout(slice, 700);
  }

  function useBest(done) {
    if (done && search.route && search.route.length < best.length) {
      best = search.route;
      if (!game.moves && !hinted) route = best.slice();
    }
    return done;
  }

  function show() {
    stopHint();
    route = game.moves ? [] : best.slice();
    view.setSky(game.state, L.count(level.start.board));
    relayout();
    shell.say(game.level === 1 && !game.moves ? 'Drag to aim, let go to shoot' : '');
    refresh();
  }

  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (L.isTooLow(game.state.board)) shell.say('The cloud is too low. Undo or restart.');
    shell.save({ ...game });
  }

  const relayout = () => view.layout($('stage').getBoundingClientRect());
  const canPlay = () => !won && !view.isFlying() && !L.isTooLow(game.state.board);

  /* ---------- Playing ---------- */

  function shoot(at) {
    if (!canPlay()) return;
    const color = game.state.now;
    const shot = L.shoot(game.state, at);
    if (!shot) return;
    // Keep the known route while the player follows it. Only the landing place matters.
    const plan = route[0];
    if (plan && !plan.swap && L.trace(game.state.board, plan.angle).cell === shot.cell) route.shift();
    else route = [];
    stopHint();
    game.history.push(game.state);
    game.state = shot.state;
    game.moves++;
    won = !L.count(shot.state.board);
    Sound.pick();
    shell.say('');
    view.fly(shot.path, color, () => {
      view.land(shot, color);
      view.setHand(shot.state, true);
      if (shot.popped.length) { Sound.pop(shot.popped.length + shot.fallen.length); shell.buzz(shot.fallen.length ? [15, 30, 15] : 12); }
      else Sound.drop();
      const hits = shot.popped.length + shot.fallen.length;
      shell.announce(`${hits ? `${hits} bubbles gone` : 'Nothing popped'}. ${L.count(shot.state.board)} left. Now ${nameOf(shot.state.now)}, next ${nameOf(shot.state.next)}.`);
      if (won) win(); else if (game.level === 1 && game.moves < 4) shell.say(game.moves === 1 ? 'Three or more of a colour pop' : 'Tap your bubble to swap it with the next');
    });
    if (won) { shell.setMoves(game.moves); shell.save({ level: game.level + 1 }); } else refresh();
  }

  function win() {
    const mine = level;
    view.celebrate();
    Sound.win();
    shell.buzz([20, 40, 60]);
    // Give the sun a moment before the result covers part of it.
    setTimeout(() => {
      if (level !== mine || !won) return;
      useBest(search.run());
      shell.finish(best.length);
    }, 1300);
  }

  function swap() {
    if (!canPlay()) return;
    if (route[0]) route[0] = { ...route[0], swap: !route[0].swap };
    stopHint();
    game.state = L.swap(game.state);
    view.setHand(game.state, true);
    Sound.drop();
    shell.announce(`Now ${nameOf(game.state.now)}, next ${nameOf(game.state.next)}.`);
    shell.save({ ...game });
  }

  function undo() {
    if (won || view.isFlying() || !game.history.length) return;
    const last = game.history.pop();
    if (last.start) Object.assign(game, { state: last.state, moves: last.moves });
    else { game.state = last; game.moves--; }
    Sound.drop();
    show();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || view.isFlying() || !game.moves) return;
    game.history.push({ start: true, state: game.state, moves: game.moves });
    Object.assign(game, { state: level.start, moves: 0 });
    Sound.drop();
    show();
  }

  /* ---------- Hints ---------- */

  function stopHint() {
    job++;
    hinted = null;
    view.setAim(null);
  }

  /** The first press shows a shot, the second one fires it. */
  function hint() {
    if (!canPlay()) return;
    if (hinted) { shoot(hinted.angle); return; }
    stopHint();
    const mine = job;
    const atStart = !game.moves && !game.history.length;
    let finder = null;
    if (route.length && !(atStart && !search.done)) { showHint(); return; }
    shell.say('Looking for a way…');
    const slice = () => {
      if (mine !== job) return;
      if (atStart) {
        if (useBest(search.run(25))) { route = best.slice(); showHint(); } else setTimeout(slice, 0);
        return;
      }
      finder = finder || L.findRoute(game.state, WIDTH);
      if (!finder.run(25)) { setTimeout(slice, 0); return; }
      if (finder.route) { route = finder.route; showHint(); } else shell.say('No way found from here. Undo a few shots.');
    };
    setTimeout(slice, 0);
  }

  function showHint() {
    const plan = route[0];
    if (plan.swap) {
      game.state = L.swap(game.state);
      view.setHand(game.state, true);
      route[0] = { ...plan, swap: false };
    }
    hinted = route[0];
    angle = hinted.angle;
    view.setAim({ ...L.trace(game.state.board, hinted.angle), hint: true });
    shell.say(`${plan.swap ? 'Swapped. ' : ''}Press Hint again to shoot this`);
    shell.announce('Hint shown. Press Hint again to shoot it.');
  }

  /* ---------- Input ---------- */

  const near = (x, y, spot) => Math.hypot(x - spot.x, y - spot.y) < 0.95;
  const onHand = (x, y) => near(x, y, L.SHOOTER) || near(x, y, view.NEXT);

  /** Angle from the bubble in hand to a point in the sky, or null when it points down. */
  function angleTo(x, y) {
    const dy = L.SHOOTER.y - y;
    if (dy < 0.35) return null;
    return Math.max(-STEEPEST, Math.min(STEEPEST, Math.atan2(x - L.SHOOTER.x, dy)));
  }

  function aimAt(e) {
    const [x, y] = view.toSky(e.clientX, e.clientY);
    const at = onHand(x, y) ? null : angleTo(x, y);
    if (hinted && at === null) return null;
    hinted = null;
    view.setAim(at === null ? null : L.trace(game.state.board, at));
    return at;
  }

  let pressed = null; // 'aim' or 'hand'
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !canPlay()) return;
    const [x, y] = view.toSky(e.clientX, e.clientY);
    pressed = onHand(x, y) ? 'hand' : 'aim';
    $('board').setPointerCapture(e.pointerId);
    if (pressed === 'aim') { job++; aimAt(e); }
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !canPlay() || (e.pointerType !== 'mouse' && !pressed)) return;
    if (pressed === 'hand') { // dragging away from the bubble starts aiming, like a slingshot upwards
      const [x, y] = view.toSky(e.clientX, e.clientY);
      if (onHand(x, y)) return;
      pressed = 'aim';
    }
    if (hinted && !pressed) return; // leave a hint on screen until the player acts
    aimAt(e);
  });
  $('board').addEventListener('pointerup', (e) => {
    const was = pressed;
    pressed = null;
    if (!e.isPrimary || !was) return;
    if (was === 'hand') { swap(); return; }
    const at = aimAt(e);
    if (e.pointerType !== 'mouse') view.setAim(null);
    if (at !== null) shoot(at);
  });
  $('board').addEventListener('pointercancel', () => { pressed = null; view.setAim(null); });
  $('board').addEventListener('pointerleave', () => { if (!pressed && !hinted) view.setAim(null); });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || !canPlay()) return;
    const key = e.key.toLowerCase();
    if (key === 'arrowleft' || key === 'arrowright') {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      hinted = null;
      angle = Math.max(-STEEPEST, Math.min(STEEPEST, angle + (key === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 0.008 : 0.035)));
      view.setAim(L.trace(game.state.board, angle));
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      shoot(angle);
    } else if (key === 's') swap();
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(() => { if (level) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (level) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
