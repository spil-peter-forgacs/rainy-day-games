/* Game state, garden and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['red', 'yellow', 'blue', 'green', 'purple', 'white'];
  const SYMBOLS = ['drop', 'leaf', 'sun', 'moon', 'cloud', 'heart'];
  const WIDTHS = [6, 16, 28]; // the computer tries a few times and keeps its best garden

  let level = null; // what createLevel() returned
  let game = { level: 1, history: [] }; // history: the cells where stones were laid, in order;
  // before: the history that a restart threw away
  let cells = [];
  let moss = []; // cell -> neighbours at the moment a stone was laid there
  let points = 0;
  let won = false;
  let best = null; // { points, route }: the computer's garden
  let route = []; // known way to finish from here, used for hints
  let trials = []; // searches for a better garden, still running
  let job = 0;
  let buttons = [];

  const shell = window.createShell({
    store: 'mossy-stones-v1',
    unit: ['point', 'points'],
    done: 'Garden finished with',
    higher: true,
    settings: { guides: true },
    onLevel: (number) => startLevel(number),
    onSettings: () => { if (level) paint(); },
  });
  const nameOf = (stone) => `${COLORS[L.colorOf(stone)]} ${SYMBOLS[L.symbolOf(stone)]}`;
  const inHand = () => level.order[game.history.length];

  function startLevel(number, history = []) {
    level = L.createLevel(number);
    game = { level: number, history };
    won = false;
    best = { points: level.points, route: level.route };
    shell.enter(number);
    findBest();
    build();
    replay();
    show();
  }

  /** Works out the garden from the order in which stones were laid. */
  function replay() {
    const around = L.neighboursOf(level.cols, level.rows);
    cells = level.start.slice();
    moss = cells.map(() => 0);
    points = 0;
    game.history.forEach((at, i) => {
      moss[at] = L.matches(cells, around, at, level.order[i]);
      points += L.POINTS[moss[at]];
      cells[at] = level.order[i];
    });
  }

  /** Lets the computer play the level too, in slices so the game stays smooth. */
  function findBest() {
    const mine = WIDTHS.map((width) => L.findRoute(level, level.start, 0, width));
    trials = mine;
    const slice = () => { if (trials === mine && !tryMore(8)) setTimeout(slice, 30); };
    setTimeout(slice, 900);
  }

  function tryMore(ms) {
    const end = Date.now() + ms;
    while (trials.length && Date.now() < end) {
      if (!trials[0].run(Math.max(1, end - Date.now()))) break;
      const { route: found, points: got } = trials.shift();
      if (found && got > best.points) best = { points: got, route: found };
    }
    return !trials.length;
  }

  function show() {
    stopHint();
    route = [];
    shell.say(game.level === 1 && !game.history.length ? 'Match the colour or the symbol' : '');
    paint();
    refresh();
  }

  function refresh() {
    shell.setMoves(points);
    $('undo').disabled = !game.history.length && !game.before;
    $('restart').disabled = !game.history.length;
    shell.save({ ...game });
    if (inHand() !== undefined && !L.places(level, cells, inHand()).length) {
      shell.say('This stone fits nowhere. Undo a few.');
      shell.buzz(25);
    }
  }

  /* ---------- Playing ---------- */

  function lay(at) {
    if (won) return;
    const stone = inHand();
    const count = L.matches(cells, L.neighboursOf(level.cols, level.rows), at, stone);
    if (!count) {
      if (cells[at] === L.NONE) { Sound.nope(); shell.buzz(20); }
      return;
    }
    if (route[0] === at) route.shift(); else route = [];
    stopHint();
    game.history.push(at);
    game.before = null;
    cells = L.lay(cells, at, stone);
    moss[at] = count;
    const gained = L.POINTS[count];
    points += gained;
    shell.say(game.level === 1 && game.history.length < 5 ? 'More neighbours, more points and more moss' : '');
    paint(at, gained);
    if (count === 4) { Sound.cork(); Sound.pop(6); shell.buzz([15, 30, 15]); } else { Sound.merge(count * 3); shell.buzz(8); }
    if (game.history.length === level.order.length) { win(); return; }
    shell.announce(`${gained} ${gained === 1 ? 'point' : 'points'}. Next stone: ${nameOf(inHand())}.`);
    refresh();
  }

  function win() {
    won = true;
    const mine = level;
    shell.setMoves(points);
    shell.save({ level: game.level + 1 });
    setTimeout(() => {
      if (level !== mine || !won) return;
      tryMore(Infinity);
      Sound.win();
      shell.buzz([20, 40, 60]);
      shell.finish(best.points);
    }, 700);
  }

  function undo() {
    if (won) return;
    if (game.history.length) game.history.pop();
    else if (game.before) { game.history = game.before; game.before = null; } else return;
    Sound.drop();
    replay();
    show();
  }

  /** Restarting can be undone until the next stone is laid. */
  function restart() {
    if (won || !game.history.length) return;
    game.before = game.history;
    game.history = [];
    Sound.drop();
    replay();
    show();
  }

  /* ---------- Hints ---------- */

  function stopHint() {
    job++;
    for (const el of document.querySelectorAll('.hinted')) el.classList.remove('hinted');
  }

  function hint() {
    if (won || !L.places(level, cells, inHand()).length) return;
    stopHint();
    if (route.length) { showHint(); return; }
    const mine = job;
    const placed = game.history.length;
    const finders = (placed ? WIDTHS : []).map((width) => L.findRoute(level, cells, placed, width));
    shell.say('Looking for a way…');
    let found = null;
    const slice = () => {
      if (mine !== job) return;
      if (!placed) { // the same garden that sets the computer's score
        if (!tryMore(25)) { setTimeout(slice, 0); return; }
        found = best;
      } else if (finders.length) {
        if (finders[0].run(25)) {
          const done = finders.shift();
          if (done.route && (!found || done.points > found.points)) found = done;
        }
        setTimeout(slice, 0);
        return;
      }
      if (!found) { shell.say('No way found from here. Undo a few stones.'); return; }
      route = found.route.slice();
      shell.say('');
      showHint();
    };
    setTimeout(slice, 0);
  }

  function showHint() {
    const at = route[0];
    buttons[at].classList.add('hinted');
    shell.announce(`Hint: row ${Math.floor(at / level.cols) + 1}, column ${(at % level.cols) + 1}.`);
  }

  /* ---------- Garden ---------- */

  function stoneEl(stone, className = '') {
    const el = document.createElement('span');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#sign-${L.symbolOf(stone)}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    el.className = `stone c${L.colorOf(stone)} ${className}`;
    el.append(svg);
    return el;
  }

  function build() {
    buttons = level.start.map((_, at) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'cell';
      el.addEventListener('click', () => lay(at));
      return el;
    });
    $('board').replaceChildren(...buttons);
    relayout();
  }

  /** Draws the garden. `fresh` is the cell where a stone was just laid. */
  function paint(fresh = -1, gained = 0) {
    const stone = inHand();
    const open = new Map(stone === undefined ? [] : L.places(level, cells, stone));
    buttons.forEach((el, at) => {
      const x = at % level.cols;
      const where = `row ${Math.floor(at / level.cols) + 1}, column ${x + 1}`;
      const shown = cells[at];
      const fits = open.has(at);
      const guide = fits && shell.progress.settings.guides;
      el.classList.toggle('fits', guide);
      if (guide) el.dataset.count = open.get(at); else delete el.dataset.count;
      el.dataset.moss = moss[at];
      el.setAttribute('aria-label', `${where}: ${shown === L.NONE ? `empty${guide ? `, fits, ${L.POINTS[open.get(at)]} points` : ''}` : nameOf(shown)}`);
      if (shown === L.NONE) { el.replaceChildren(...(guide ? [stoneEl(stone, 'ghost')] : [])); el.shown = undefined; return; }
      if (el.shown === shown && at !== fresh) return;
      el.shown = shown;
      const parts = [stoneEl(shown, at === fresh ? 'new' : '')];
      if (moss[at] === 4) {
        const bloom = document.createElement('span');
        bloom.className = 'bloom';
        bloom.append(...[1, 2, 3, 4].map(() => document.createElement('i')));
        parts.push(bloom);
      }
      if (at === fresh) {
        const gain = document.createElement('span');
        gain.className = 'gain';
        gain.textContent = `+${gained}`;
        gain.addEventListener('animationend', () => gain.remove());
        parts.push(gain);
      }
      el.replaceChildren(...parts);
    });
    const left = level.order.length - game.history.length;
    $('hand').replaceChildren(...level.order.slice(game.history.length, game.history.length + 4).map((s) => stoneEl(s)));
    $('hand').setAttribute('aria-label', stone === undefined ? 'Pouch empty' : `In hand: ${nameOf(stone)}`);
    $('left').textContent = `${left} left`;
  }

  function relayout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const fit = (width, height) => Math.min((width - (level.cols - 1) * 3) / level.cols, (height - (level.rows - 1) * 3) / level.rows, 68);
    const tall = fit(area.width - 4, area.height - 78);
    const wide = fit(area.width - 110, area.height - 8);
    $('stage').classList.toggle('wide', wide > tall);
    $('board').style.setProperty('--cols', level.cols);
    $('stage').style.setProperty('--s', `${Math.floor(Math.max(wide, tall))}px`);
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -level.cols, ArrowDown: level.cols }[e.key];
    if (step) {
      e.preventDefault();
      const from = buttons.indexOf(document.activeElement);
      const to = from < 0 ? 0 : from + step;
      const sameRow = Math.abs(step) > 1 || Math.floor(to / level.cols) === Math.floor(from / level.cols);
      if (buttons[to] && (sameRow || from < 0)) buttons[to].focus();
    } else if (e.key.toLowerCase() === 'u') undo();
    else if (e.key.toLowerCase() === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));

  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.history) startLevel(saved.level, saved.history);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
