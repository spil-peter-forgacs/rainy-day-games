/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const SHAPES = ['', 'end with a flower', 'pipe', 'junction'];

  let level = null; // what createLevel() returned
  let game = { level: 1, pipes: [], history: [], moves: 0 }; // history: cells turned, or a whole garden
  let won = false;
  let cursor = -1; // keyboard position

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'rain-pipes-v1',
    unit: ['tap', 'taps'],
    done: 'All watered in',
    renewed: { mark: 'easy start', levels: (n) => n < 10 },
    onLevel: (number) => startLevel(number),
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, pipes: level.pipes, history: [], moves: 0 }, saved);
    won = false;
    cursor = -1;
    view.setCursor(-1);
    shell.enter(number);
    show();
  }

  const TIPS = ['', 'Tap a pipe to turn it', 'Bring water to every flower', 'Every pipe has a place'];

  function show() {
    view.setGarden(level, game.pipes);
    relayout();
    shell.say(!game.moves && TIPS[game.level] ? TIPS[game.level] : '');
    if (game.level < 3 && !game.moves) hint(); // shows where to begin
    refresh();
  }

  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    shell.save({ ...game });
  }

  function relayout() {
    if (!level) return;
    const box = view.layout($('stage').getBoundingClientRect());
    for (const side of ['left', 'top', 'width', 'height']) $('board').style[side] = `${box[side]}px`;
  }

  const wateredFlowers = () => {
    const water = L.flow(level, game.pipes);
    const flowers = game.pipes.map((pipe, i) => (L.openings(pipe) === 1 ? i : -1)).filter((i) => i >= 0);
    return `${flowers.filter((i) => water[i]).length} of ${flowers.length} flowers have water`;
  };

  /* ---------- Playing ---------- */

  function play(at) {
    if (won || at < 0) return;
    game.pipes = game.pipes.map((pipe, i) => (i === at ? L.turn(pipe) : pipe));
    game.history.push(at);
    game.moves++;
    view.setHint(null);
    view.turn(at);
    Sound.turn();
    shell.buzz(8);
    shell.say(game.level === 1 ? 'Bring water to every flower' : '');
    if (game.level === 1 && !L.isSolved(level, game.pipes)) hint();
    shell.announce(`Turned. ${wateredFlowers()}.`);
    refresh();
    if (L.isSolved(level, game.pipes)) win();
  }

  function win() {
    won = true;
    shell.save({ level: game.level + 1 });
    // Let the water arrive and the last flowers open before the result covers them.
    const mine = level;
    setTimeout(() => {
      if (level !== mine || !won) return;
      view.celebrate();
      Sound.win();
      shell.buzz([20, 40, 60]);
      shell.finish(level.fewest, { exact: true });
    }, 750);
  }

  function undo() {
    if (won || !game.history.length) return;
    const last = game.history.pop();
    if (typeof last === 'number') {
      game.pipes = game.pipes.map((pipe, i) => (i === last ? L.turn(pipe, 3) : pipe));
      game.moves--;
    } else Object.assign(game, last);
    Sound.drop();
    show();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    game.history.push({ pipes: game.pipes, moves: game.moves });
    Object.assign(game, { pipes: level.pipes, moves: 0 });
    Sound.drop();
    show();
  }

  /** Points at the wrong pipe that is closest to the source once everything is right. */
  function hint() {
    if (won) return;
    const order = L.flow(level, level.solution);
    let at = -1;
    game.pipes.forEach((pipe, i) => {
      if (pipe !== level.solution[i] && (at < 0 || order[i].distance < order[at].distance)) at = i;
    });
    if (at < 0) return;
    const taps = L.tapsNeeded(game.pipes[at], level.solution[at]);
    view.setHint({ at, taps });
    shell.announce(`Hint: turn the pipe in column ${(at % level.cols) + 1}, row ${Math.floor(at / level.cols) + 1}, ${taps} times.`);
  }

  /* ---------- Input ---------- */

  $('board').addEventListener('click', (e) => {
    if (e.detail === 0) return; // from the keyboard, handled below
    cursor = -1;
    view.setCursor(-1);
    play(view.cellAt(e.clientX, e.clientY));
  });

  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    if (ARROWS[e.key]) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      cursor = cursor < 0 ? level.source : view.step(cursor, ...ARROWS[e.key]);
      view.setCursor(cursor);
      const water = L.flow(level, game.pipes)[cursor];
      shell.announce(`${cursor === level.source ? 'Water source' : SHAPES[L.openings(game.pipes[cursor])]}, ${water ? 'with water' : 'dry'}`);
    } else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      play(cursor);
    } else if (e.key.toLowerCase() === 'u') undo();
    else if (e.key.toLowerCase() === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.pipes) startLevel(saved.level, { pipes: saved.pipes, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
