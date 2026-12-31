/* The tiles and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TILE = 120; // size of a tile in the picture

  let level = null;
  let game = null; // { level, cells, history, moves }
  let best = null; // the computer's way from the start
  let route = null; // known way from here, used for hints
  let hinted = -1;
  let won = false;
  let tiles = []; // by tile number, the last one is missing until the picture is ready
  let shownPictures = null;

  const shell = window.createShell({
    store: 'sliding-tiles-v1',
    unit: ['slide', 'slides'],
    done: 'Sorted in',
    settings: { pictures: true, numbers: true },
    onLevel: (number) => startLevel(number),
    onSettings: () => { if (level) dress(); },
  });
  const { settings } = shell.progress;

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, cells: level.start, history: [], moves: 0 }, saved);
    best = null;
    route = null;
    won = false;
    shell.enter(number);
    build();
    relayout();
    show();
    if (game.moves) return;
    if (number === 1) shell.say('Tap a tile beside the gap');
    else if (number === 2) shell.say('A whole row slides at once');
  }

  /* ---------- Showing ---------- */

  function build() {
    const { w, h } = level;
    $('board').style.setProperty('--w', w);
    $('board').style.setProperty('--h', h);
    $('board').classList.remove('ready');
    tiles = Array.from({ length: w * h }, (_, t) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.innerHTML = `<i style="background-position:${((t % w) / (w - 1)) * 100}% ${(Math.floor(t / w) / (h - 1)) * 100}%"></i><b>${t + 1}</b>`;
      el.addEventListener('click', (e) => { if (e.detail === 0) tap(game.cells.indexOf(t)); }); // from the keyboard
      return el;
    });
    tiles[tiles.length - 1].classList.add('last');
    $('board').replaceChildren(...tiles);
    shownPictures = null;
    dress();
  }

  /** Puts pictures or colours on the tiles. */
  function dress() {
    const board = $('board');
    board.classList.toggle('pictures', settings.pictures);
    board.classList.toggle('numbers', settings.numbers || !settings.pictures);
    if (shownPictures === settings.pictures) return;
    shownPictures = settings.pictures;
    const { w, h, number } = level;
    $('picture').textContent = settings.pictures ? `#board i,#board::before{background-image:url("${window.Scenery.url(window.Scenery.landscape({ seed: number + 500, width: w * TILE, height: h * TILE }))}")}` : '';
    const colors = ['#2b7fc0', '#2a9d8f', '#e07a2f', '#8a3fd6', '#d6336c', '#4f8f3a'];
    tiles.forEach((el, t) => el.style.setProperty('--color', colors[Math.floor(t / w) % 6]));
  }

  function show() {
    const { w } = level;
    const gap = game.cells.indexOf(tiles.length - 1);
    game.cells.forEach((t, place) => {
      const el = tiles[t];
      el.style.transform = `translate(${(place % w) * 100}%, ${Math.floor(place / w) * 100}%)`;
      el.classList.toggle('hint', place === hinted);
      el.disabled = place === gap;
      el.setAttribute('aria-label', place === gap ? 'gap' : `${t + 1}, row ${Math.floor(place / w) + 1}, column ${(place % w) + 1}${place === t ? ', right' : ''}`);
    });
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game, history: game.history.slice(-150) });
  }

  function relayout() {
    const box = $('stage').getBoundingClientRect();
    $('board').style.setProperty('--size', `${Math.floor(Math.min(box.width / level.w, box.height / level.h, 120))}px`);
  }

  /* ---------- Playing ---------- */

  function tap(place) {
    if (won || place < 0) return;
    const next = L.slide(level, game.cells, place);
    if (!next) { if (game.cells[place] !== tiles.length - 1) Sound.nope(); return; }
    route = route && route[0] === place ? route.slice(1) : null;
    game.history.push([game.cells, game.moves]);
    if (game.history.length > 400) game.history.shift();
    game.cells = next;
    game.moves++;
    hinted = -1;
    won = L.isDone(next);
    shell.say('');
    show();
    Sound.flip();
    shell.buzz(7);
    if (!won) return;
    shell.announce('Everything is in its place.');
    shell.save({ level: game.level + 1 });
    $('board').classList.add('ready');
    const mine = level;
    setTimeout(() => { if (level === mine && won) { Sound.win(); shell.buzz([20, 40, 60]); } }, 200);
    setTimeout(() => { if (level === mine && won) shell.finish(computer().length); }, 2300);
  }
  const computer = () => { best = best || L.solve(level, level.start); return best; };

  function back(cells, moves) {
    Object.assign(game, { cells, moves });
    route = null;
    hinted = -1;
    shell.say('');
    Sound.drop();
    show();
  }

  function undo() {
    if (won || !game.history.length) return;
    back(...game.history.pop());
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    game.history.push([game.cells, game.moves]);
    back(level.start, 0);
  }

  /** The first press shows a tile, the second one slides it. */
  function hint() {
    if (won) return;
    if (hinted >= 0) { tap(hinted); return; }
    if (!route || !route.length) route = game.moves ? L.solve(level, game.cells) : computer().slice();
    [hinted] = route;
    show();
    shell.say('Press Hint again to slide this');
    shell.announce(`Hint: ${game.cells[hinted] + 1}. Press Hint again to slide it.`);
  }

  // A tile moves as soon as the finger is down, or follows a swipe towards the gap.
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    const box = $('board').getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * level.w);
    const y = Math.floor(((e.clientY - box.top) / box.height) * level.h);
    if (x >= 0 && y >= 0 && x < level.w && y < level.h) tap(y * level.w + x);
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const { w, h } = level;
    const gap = game.cells.indexOf(tiles.length - 1);
    const [x, y] = [gap % w, Math.floor(gap / w)];
    const from = { arrowleft: x < w - 1 && gap + 1, arrowright: x > 0 && gap - 1, arrowup: y < h - 1 && gap + w, arrowdown: y > 0 && gap - w }[key];
    if (key.startsWith('arrow')) {
      e.preventDefault();
      if (from === false || from === undefined) return;
      const t = game.cells[from];
      tap(from);
      if (!won) shell.announce(`${t + 1} moved`);
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  const { saved } = shell;
  if (saved && saved.cells) startLevel(saved.level, { cells: saved.cells, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
