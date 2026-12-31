/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const KEYS = { arrowright: 0, arrowleft: 1, arrowdown: 2, arrowup: 3, d: 0, a: 1, s: 2, w: 3 };
  const NAMES = ['right', 'left', 'down', 'up'];

  let level = null; // what createLevel() returned
  let game = null; // { level, state, history, moves }
  let solver = null; // made when the first hint is asked for
  let hinted = null; // { pot, way, to, steps } or { back: number of undos }
  let picked = -1;
  let reach = null; // where the picked pot can go
  let won = false;

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'sunny-spots-v1',
    unit: ['push', 'pushes'],
    done: 'In full bloom with',
    onLevel: (number) => startLevel(number),
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, history: [], moves: 0 }, saved);
    solver = null;
    won = false;
    shell.enter(number);
    view.setLevel(level);
    relayout();
    show();
    if (game.moves) return;
    if (number === 1) shell.say('Swipe to walk. Push the pot into the sun');
    else if (number === 2) shell.say('Or tap a pot, then tap where it should go');
    else if (number === 4) shell.say('The mole can only push, never pull');
  }

  function show() {
    drop();
    view.setState(game.state);
    refresh();
  }

  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game, history: game.history.slice(-80) });
  }

  /** Forgets a picked pot and a hint. */
  function drop() {
    hinted = null;
    picked = -1;
    reach = null;
    view.setPicked(-1);
    view.setArrow(null);
  }

  /* ---------- Playing ---------- */

  /** Walks and pushes along these ways. All of it is one step for undo. */
  function follow(ways) {
    const before = { state: game.state, moves: game.moves };
    let pushes = 0;
    let sunny = 0;
    for (const way of ways) {
      const next = L.step(level, game.state, way);
      if (!next) { view.face(way); Sound.nope(); break; }
      view.go(game.state, next, way);
      game.state = { mole: next.mole, pots: next.pots };
      if (next.pushed < 0) continue;
      pushes++;
      if (level.sunny[next.pots[next.pushed]]) sunny++;
      game.moves++;
    }
    drop();
    if (!pushes) { refresh(); return; }
    game.history.push(before);
    if (game.history.length > 300) game.history.shift();
    const wait = Math.max(0, view.busy() * 1000 - 120);
    const mine = level;
    if (sunny) setTimeout(() => { if (level === mine) Sound.plink(740, 0.25); }, wait); else Sound.drop();
    shell.buzz(sunny ? [10, 25, 15] : 10);
    shell.say('');
    won = L.isDone(level, game.state);
    const left = game.state.pots.filter((p) => !level.sunny[p]).length;
    shell.announce(won ? 'All pots stand in the sun.' : `Pushed. ${left} ${left === 1 ? 'pot' : 'pots'} still in the shade.`);
    if (!won) { refresh(); return; }
    shell.setMoves(game.moves);
    shell.save({ level: game.level + 1 });
    setTimeout(() => { if (level === mine && won) { view.celebrate(); Sound.win(); shell.buzz([20, 40, 60]); } }, wait + 350);
    setTimeout(() => { if (level === mine && won) shell.finish(level.target); }, wait + 2100);
  }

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
    game.history.push({ state: game.state, moves: game.moves });
    Object.assign(game, { state: level.start, moves: 0 });
    shell.say('');
    Sound.drop();
    show();
  }

  /** The first press shows the next push, the second one makes it. */
  function hint() {
    if (won) return;
    if (hinted) {
      const { back, steps, way } = hinted;
      if (!back) { follow(steps.concat(way)); return; }
      for (let i = 1; i < back; i++) game.history.pop();
      undo();
      return;
    }
    drop();
    solver = solver || L.createSolver(level);
    if (solver.left(game.state) < 0) { // stuck: look for the last moment when all was well
      const { history } = game;
      let back = 1;
      while (back <= history.length && solver.left(history[history.length - back].state) < 0) back++;
      hinted = { back: Math.min(back, history.length) };
      shell.say('Stuck, a pot can’t get out. Hint takes you back');
      shell.announce(`A pot is stuck. Press Hint again to go back ${back} ${back === 1 ? 'step' : 'steps'}.`);
      return;
    }
    hinted = solver.best(game.state);
    if (!hinted) return;
    view.setArrow({ cell: game.state.pots[hinted.pot], way: hinted.way });
    shell.say('Press Hint again to push this one');
    shell.announce(`Hint: push the pot in ${where(game.state.pots[hinted.pot])} ${NAMES[hinted.way]}. Press Hint again to do it.`);
  }

  /* ---------- Input ---------- */

  const where = (c) => `row ${level.spots[c][1] + 1}, column ${level.spots[c][0] + 1}`;

  function tap(cell) {
    if (cell < 0 || cell === game.state.mole) { drop(); shell.say(''); return; }
    const pot = game.state.pots.indexOf(cell);
    if (picked >= 0 && reach.has(cell)) { follow(reach.get(cell)); return; }
    if (pot >= 0) {
      const again = pot === picked;
      drop();
      if (again) return;
      reach = L.reach(level, game.state, pot);
      if (!reach.size) { Sound.nope(); shell.say('This one can’t move now'); return; }
      picked = pot;
      view.setPicked(pot, [...reach.keys()]);
      Sound.pick();
      shell.say('');
      return;
    }
    const ways = L.walk(level, game.state.pots, game.state.mole, cell);
    if (ways) { follow(ways); Sound.tick(); } else { drop(); Sound.nope(); }
  }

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
    follow([Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 1) : dy > 0 ? 2 : 3]);
  });
  $('board').addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !from) return;
    from = null;
    if (!swiped && !won) tap(view.cellAt(e.clientX, e.clientY));
  });
  $('board').addEventListener('pointercancel', () => { from = null; });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    if (KEYS[key] !== undefined) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      follow([KEYS[key]]);
      if (!won) shell.announce(`Mole in ${where(game.state.mole)}`);
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
    else if (key === 'escape') drop();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  const relayout = () => { if (level) view.layout($('stage').getBoundingClientRect()); };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  const saved = shell.saved;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
