/* The picture, its tiles and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TILE = 120; // size of a tile in the picture

  let level = null;
  let game = null; // { level, state, history, moves }
  let picked = -1;
  let hinted = null;
  let won = false;
  let tiles = []; // by tile number: { el, place, turns }
  let cursor = 0;

  const shell = window.createShell({
    store: 'picture-swap-v1',
    unit: ['move', 'moves'],
    done: 'Picture ready in',
    onLevel: (number) => startLevel(number),
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, history: [], moves: 0 }, saved);
    won = false;
    cursor = 0;
    shell.enter(number);
    build();
    relayout();
    show();
    if (game.moves) return;
    if (number === 1) shell.say('Tap two tiles to swap them');
    else if (number === 8) shell.say('Some are turned. Tap a tile twice to turn it');
  }

  /* ---------- Showing ---------- */

  function build() {
    const { w, h } = level;
    const picture = window.Scenery.url(window.Scenery.landscape({ seed: level.number + 100, width: w * TILE, height: h * TILE }));
    $('board').style.setProperty('--w', w);
    $('board').style.setProperty('--h', h);
    $('board').classList.remove('ready');
    // One place in the page holds the picture, all tiles look at it.
    $('picture').textContent = `#board i,#board::before{background-image:url("${picture}")}`;
    tiles = Array.from({ length: w * h }, (_, t) => {
      const el = document.createElement('button');
      el.type = 'button';
      const inner = document.createElement('i');
      inner.style.backgroundPosition = `${w > 1 ? ((t % w) / (w - 1)) * 100 : 0}% ${h > 1 ? (Math.floor(t / w) / (h - 1)) * 100 : 0}%`;
      el.append(inner);
      el.addEventListener('click', () => { cursor = tiles[t].place; tap(tiles[t].place); });
      return { el, inner, place: t, turns: 0 };
    });
    $('board').replaceChildren(...tiles.map((tile) => tile.el));
  }

  function show() {
    const { state } = game;
    const { w, h } = level;
    state.at.forEach((t, place) => {
      const tile = tiles[t];
      const quarter = (state.turn[place] - (tile.turns % 4) + 4) % 4;
      tile.turns += quarter === 3 ? -1 : quarter; // the short way round
      if (tile.turns < 0) tile.turns += 4;
      if (tile.place !== place) { tile.el.classList.add('moving'); setTimeout(() => tile.el.classList.remove('moving'), 260); }
      tile.place = place;
      const [x, y] = [place % w, Math.floor(place / w)];
      tile.el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
      // The gap closes between tiles that belong together.
      const join = [
        y > 0 && L.fits(state, w, place - w, place), x < w - 1 && L.fits(state, w, place, place + 1),
        y < h - 1 && L.fits(state, w, place, place + w), x > 0 && L.fits(state, w, place - 1, place),
      ];
      tile.inner.style.clipPath = `inset(${join.map((j) => (j ? '-.5px' : '1.5px')).join(' ')} round ${join.some(Boolean) ? 0 : 6}px)`;
      tile.inner.style.transform = `rotate(${tile.turns * 90}deg)`;
      tile.el.classList.toggle('picked', place === picked);
      tile.el.classList.toggle('hint', !!hinted && (hinted.a === place || hinted.b === place));
      tile.el.tabIndex = place === cursor ? 0 : -1;
      const right = L.isRight(state, place);
      tile.el.setAttribute('aria-label', `Row ${y + 1}, column ${x + 1}: piece from row ${Math.floor(t / w) + 1}, column ${(t % w) + 1}${state.turn[place] ? `, turned ${state.turn[place] * 90} degrees` : ''}${right ? ', right' : ''}`);
    });
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game, history: game.history.slice(-60) });
  }

  function relayout() {
    const box = $('stage').getBoundingClientRect();
    const size = Math.floor(Math.min(box.width / level.w, box.height / level.h, 110));
    $('board').style.setProperty('--size', `${size}px`);
  }

  /* ---------- Playing ---------- */

  function change(next) {
    const before = game.state;
    game.history.push({ state: before, moves: game.moves });
    if (game.history.length > 200) game.history.shift();
    const count = (state) => state.at.filter((t, i) => L.isRight(state, i)).length;
    const better = count(next) > count(before);
    game.state = next;
    game.moves++;
    picked = -1;
    hinted = null;
    shell.say('');
    won = L.isDone(next);
    show();
    if (better) Sound.drop(); else Sound.flip();
    shell.buzz(better ? 14 : 7);
    const left = next.at.length - count(next);
    shell.announce(won ? 'The picture is ready.' : `${left} pieces still to go.`);
    if (!won) return;
    shell.save({ level: game.level + 1 });
    const mine = level;
    $('board').classList.add('ready');
    Sound.win();
    shell.buzz([20, 40, 60]);
    setTimeout(() => { if (level === mine && won) shell.finish(level.target, { exact: true }); }, 2300); // time to look at it
  }

  function tap(place) {
    if (won) return;
    if (hinted) { hinted = null; shell.say(''); }
    if (picked === place) {
      if (level.turned) change(L.rotate(game.state, place)); else { picked = -1; show(); }
      return;
    }
    if (picked >= 0) { change(L.swap(game.state, picked, place)); return; }
    picked = place;
    Sound.tick();
    show();
  }

  function undo() {
    if (won || !game.history.length) return;
    Object.assign(game, game.history.pop());
    picked = -1;
    hinted = null;
    shell.say('');
    Sound.drop();
    show();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    game.history.push({ state: game.state, moves: game.moves });
    Object.assign(game, { state: level.start, moves: 0 });
    picked = -1;
    hinted = null;
    shell.say('');
    Sound.drop();
    show();
  }

  /** The first press shows what to do, the second one does it. */
  function hint() {
    if (won) return;
    if (hinted) { const { a, b } = hinted; change(b === undefined ? L.rotate(game.state, a) : L.swap(game.state, a, b)); return; }
    picked = -1;
    hinted = L.best(game.state);
    show();
    shell.say(hinted.b === undefined ? 'Press Hint again to turn it' : 'Press Hint again to swap these');
    shell.announce(`Hint: ${hinted.b === undefined ? 'turn' : 'swap'} ${where(hinted.a)}${hinted.b === undefined ? '' : ` and ${where(hinted.b)}`}. Press Hint again.`);
  }
  const where = (place) => `row ${Math.floor(place / level.w) + 1}, column ${(place % level.w) + 1}`;

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      const [x, y] = [(cursor % level.w) + way[0], Math.floor(cursor / level.w) + way[1]];
      if (x < 0 || y < 0 || x >= level.w || y >= level.h) return;
      cursor = y * level.w + x;
      show();
      tiles[game.state.at[cursor]].el.focus({ preventScroll: true });
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
    else if (key === 'escape' && picked >= 0) { picked = -1; show(); }
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  const { saved } = shell;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
