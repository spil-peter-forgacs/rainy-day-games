/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const WIDTH = 40; // search effort for the "can be done in" number

  const game = { level: 1, board: [], start: [], history: [], moves: 0, won: false };
  let shape = L.shapeOf(1);
  let route = []; // known way to clear the board from here, used for hints
  let best = []; // the computer's shortest way from the start
  let search = null;
  let hintJob = 0;
  let cursor = null; // keyboard position

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'puddle-blocks-v1',
    unit: ['tap', 'taps'],
    done: 'Cleared in',
    onLevel: (level) => startLevel(level),
    onSettings: (settings) => view.setSymbols(settings.symbols),
  });

  function startLevel(level, saved) {
    const made = L.createLevel(level);
    Object.assign(game, { level, start: made.board, board: made.board, history: [], moves: 0, won: false }, saved);
    shape = L.shapeOf(level);
    best = made.route;
    shell.enter(level);
    findBest();
    show(true);
  }

  /** Looks for something shorter than the built-in solution, in slices so play stays smooth. */
  function findBest() {
    const mine = L.findRoute(game.start, WIDTH);
    search = mine;
    const slice = () => { if (search === mine && !useBest(mine.run(6))) setTimeout(slice, 30); };
    setTimeout(slice, 900);
  }

  function useBest(done) {
    if (done && search.route && search.route.length < best.length) {
      best = search.route;
      if (!game.moves) route = best.slice();
    }
    return done;
  }

  /** Shows the current board after anything but an ordinary tap. */
  function show(intro) {
    stopHint();
    cursor = null;
    route = game.moves ? [] : best.slice();
    shell.say('');
    shell.setMoves(game.moves);
    view.setBoard(game.board, intro);
    relayout();
    afterMove();
  }

  function relayout() {
    const box = view.layout($('stage').getBoundingClientRect(), shape.cols, shape.rows);
    for (const side of ['left', 'top', 'width', 'height']) $('board').style[side] = `${box[side]}px`;
  }

  /* ---------- Playing ---------- */

  function play(x, y) {
    if (game.won) return;
    const cells = L.groupAt(game.board, x, y);
    if (!cells.length) return;
    if (cells.length < 2) {
      Sound.nope();
      shell.buzz(25);
      shell.say('Single blocks can’t be removed');
      return;
    }
    const color = view.PALETTE[game.board[x][y]].name;
    // Keep the known route while the player follows it.
    if (route.length && cells.some(([a, b]) => a === route[0][0] && b === route[0][1])) route.shift();
    else route = [];
    stopHint();
    game.history.push({ board: game.board, moves: game.moves });
    game.board = L.remove(game.board, cells);
    game.moves++;
    view.remove(cells);
    Sound.pop(cells.length);
    shell.buzz(10);
    shell.say('');
    shell.setMoves(game.moves);
    shell.announce(`Removed ${cells.length} ${color}. ${L.countBlocks(game.board)} left.`);
    if (cursor) moveCursor(0, 0);
    afterMove();
  }

  function afterMove() {
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    const left = L.countBlocks(game.board);
    if (!left) return win();
    if (!L.hasMoves(game.board)) shell.say(`Stuck with ${left} left. Undo or restart.`);
    else if (game.level === 1 && game.moves < 3) {
      shell.say(game.moves ? 'Clear the whole board to win' : 'Tap a group of the same colour');
    }
    shell.save({ level: game.level, board: game.board, history: game.history, moves: game.moves });
  }

  function win() {
    game.won = true;
    useBest(search.run());
    view.celebrate();
    Sound.win();
    shell.buzz([20, 40, 60]);
    shell.save({ level: game.level + 1 });
    shell.finish(best.length);
  }

  function undo() {
    if (game.won || !game.history.length) return;
    Object.assign(game, game.history.pop());
    Sound.drop();
    show(false);
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (game.won || !game.moves) return;
    game.history.push({ board: game.board, moves: game.moves });
    Object.assign(game, { board: game.start, moves: 0 });
    Sound.drop();
    show(false);
  }

  /* ---------- Hints ---------- */

  function stopHint() {
    hintJob++;
    view.hint([]);
    view.mark([]);
  }

  function hint() {
    if (game.won || !L.hasMoves(game.board)) return;
    if (route.length && (game.moves || search.done)) return showHint();
    stopHint();
    const job = hintJob;
    // From the start, wait for the same solution that sets the "can be done in" number.
    const atStart = !game.moves;
    const efforts = L.isHopeless(game.board) ? [] : [WIDTH, 120];
    let finder = null;
    shell.say('Looking for a way…');
    const slice = () => {
      if (job !== hintJob) return;
      if (atStart) {
        if (useBest(search.run(25))) { shell.say(''); showHint(); } else setTimeout(slice, 0);
        return;
      }
      if (!finder && !efforts.length) { shell.say('No way found from here. Undo a few taps.'); return; }
      finder = finder || L.findRoute(game.board, efforts.shift());
      if (finder.run(25)) {
        if (finder.route) { route = finder.route; shell.say(''); showHint(); return; }
        finder = null;
      }
      setTimeout(slice, 0);
    };
    setTimeout(slice, 0);
  }

  function showHint() {
    const [x, y] = route[0];
    const cells = L.groupAt(game.board, x, y);
    view.hint(cells);
    shell.announce(`Hint: ${cells.length} ${view.PALETTE[game.board[x][y]].name}, column ${x + 1}, row ${y + 1}.`);
  }

  /* ---------- Input ---------- */

  $('board').addEventListener('click', (e) => {
    if (e.detail === 0) return; // from the keyboard, handled below
    cursor = null;
    const cell = view.blockAt(e.clientX, e.clientY);
    if (cell) play(...cell);
  });
  $('board').addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const cell = view.blockAt(e.clientX, e.clientY);
    const cells = cell ? L.groupAt(game.board, ...cell) : [];
    view.mark(cells.length > 1 ? cells : []);
    $('board').style.cursor = cells.length > 1 ? 'pointer' : 'default';
  });
  $('board').addEventListener('pointerleave', () => view.mark([]));

  function moveCursor(dx, dy) {
    if (!game.board.length) return;
    const from = cursor || [0, 0];
    const x = Math.max(0, Math.min(game.board.length - 1, from[0] + (cursor ? dx : 0)));
    const y = Math.max(0, Math.min(game.board[x].length - 1, from[1] + (cursor ? dy : 0)));
    cursor = [x, y];
    const cells = L.groupAt(game.board, x, y);
    view.mark(cells);
    if (dx || dy) {
      shell.announce(`${view.PALETTE[game.board[x][y]].name}, group of ${cells.length}, column ${x + 1}, row ${y + 1}`);
    }
  }

  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || game.won) return;
    if (ARROWS[e.key]) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      moveCursor(...ARROWS[e.key]);
    } else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      if (cursor) play(...cursor); else moveCursor(0, 0);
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
  if (saved && saved.board && saved.board.length) {
    startLevel(saved.level, { board: saved.board, history: saved.history, moves: saved.moves });
  } else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
