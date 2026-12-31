/* Game state, drawing and input. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const testing = (() => { try { return localStorage.getItem('rainy-day-games-tester') === 'true'; } catch (e) { return false; } })();
  const STORE = `2048-v1${testing ? '-test' : ''}`; // testers have scores of their own
  const TOP = 5; // scores kept per size
  const UNDO = 40; // moves that can be taken back
  const SLIDE = 110; // ms, same as the transition in style.css
  const SIZES = {
    '4x4': [4, 4, 'Classic'],
    '4x6': [4, 6, 'More room'],
    '6x6': [6, 6, 'Relaxed'],
    '8x8': [8, 8, 'A very long game'],
  };
  // From rain to sunshine: background and text per power of two, starting at 2.
  const COLORS = [
    ['#fbfdfc', '#12323b'], ['#cfe6ea', '#12323b'], ['#9ad5e6', '#12323b'], ['#5fbdf5', '#12323b'],
    ['#2f7de0', '#fff'], ['#2b50c8', '#fff'], ['#5539c4', '#fff'], ['#8a3fd6', '#fff'],
    ['#c93a8c', '#fff'], ['#ff7d5c', '#12323b'], ['#ffc021', '#12323b'], ['#ffd95e', '#12323b'],
    ['#ffe894', '#12323b'],
  ];
  const TURN = { left: '0deg', up: '90deg', right: '180deg', down: '270deg' };

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { /* private mode */ }
  const data = {
    size: SIZES[saved.size] ? saved.size : '4x4',
    games: saved.games || {}, // one running game per size
    scores: saved.scores || {}, // size -> [{ id, score, tile, at }], best first
    settings: Object.assign({ sound: true, vibration: true }, saved.settings),
  };
  let game = null; // { cols, rows, cells, seed, score, id, passed, history }
  let tiles = []; // cell index -> element
  let settle = null; // finishes the running animation
  let timer = 0;

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { /* private mode */ }
  }
  const page = window.wirePage(data.settings, () => { Sound.setEnabled(data.settings.sound); save(); });

  const number = (n) => n.toLocaleString('en');
  const snapshot = () => ({ cells: game.cells, seed: game.seed, score: game.score, id: game.id, passed: game.passed });
  const bestScore = () => ((data.scores[data.size] || [])[0] || { score: 0 }).score;
  const highest = () => 2 ** Math.max(...game.cells);

  /* ---------- Games ---------- */

  function openSize(size) {
    stopAnimation(); // it belongs to the board that is still open
    data.size = size;
    const [cols, rows] = SIZES[size];
    game = data.games[size];
    if (!game) startGame([]);
    else Object.assign(game, { cols, rows });
    show();
  }

  function startGame(history) {
    const [cols, rows] = SIZES[data.size];
    const seed = Math.floor(Math.random() * 2 ** 32);
    game = Object.assign(L.newGame(cols, rows, seed), { id: Date.now(), passed: false, history });
    data.games[data.size] = game;
  }

  /** Starting over can be undone, so it never needs a confirmation. */
  function restart() {
    stopAnimation();
    record();
    startGame(game.score ? game.history.concat(snapshot()).slice(-UNDO) : game.history);
    Sound.drop();
    show();
  }

  function undo() {
    stopAnimation();
    if (!game.history.length) return;
    Object.assign(game, game.history.pop());
    Sound.drop();
    show();
  }

  /** Puts this game in the top scores, once per game however often it is undone. */
  function record() {
    if (!game.score) return null;
    const entry = { id: game.id, score: game.score, tile: highest(), at: Date.now() };
    const others = (data.scores[data.size] || []).filter((s) => s.id !== game.id);
    data.scores[data.size] = others.concat(entry).sort((a, b) => b.score - a.score).slice(0, TOP);
    return entry;
  }

  /* ---------- Moving ---------- */

  function go(direction) {
    if (!$('done').hidden) return;
    stopAnimation();
    const step = L.move(game, direction);
    hideHint();
    if (!step) return;
    game.history.push(snapshot());
    if (game.history.length > UNDO) game.history.shift();
    const added = L.spawn(step.cells, game.seed);
    Object.assign(game, { cells: added.cells, seed: added.seed, score: game.score + step.gained });
    animate(step, added.at);

    if (step.merged.length) {
      Sound.merge(Math.max(...step.merged.map((i) => step.cells[i])));
      page.buzz(10);
    }
    refresh();
    save();
    page.announce(`${direction}. ${step.gained ? `${number(step.gained)} points. ` : ''}${describe()}`);
    const made = step.merged.some((i) => step.cells[i] === L.GOAL);
    if (made && !game.passed) {
      game.passed = true;
      save();
      finish(true);
    } else if (!L.canMove(game)) finish(false);
  }

  function finish(won) {
    // A seed for the Little Garden.
    try { localStorage.setItem('rainy-day-games-seeds', +(localStorage.getItem('rainy-day-games-seeds') || 0) + 1); } catch (e) { /* private mode */ }
    const entry = record();
    save();
    const list = data.scores[data.size] || [];
    $('result').textContent = won ? 'You made 2048!' : 'No moves left';
    $('target').textContent = won ? `Your score is ${number(game.score)}. How far can you go?`
      : `You scored ${number(game.score)}. Your highest tile is ${number(highest())}.`;
    $('again').textContent = won ? 'New game' : 'Undo';
    $('next').textContent = won ? 'Keep going' : 'New game';
    $('again').onclick = won ? restart : undo;
    $('next').onclick = won ? show : restart;
    $('scores').replaceChildren(...list.map((s) => {
      const row = document.createElement('li');
      const now = !!entry && s.id === entry.id;
      const day = new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      row.append(...[number(s.score), `tile ${number(s.tile)}`, now ? 'now' : day].map((text) => {
        const span = document.createElement('span');
        span.textContent = text;
        return span;
      }));
      row.classList.toggle('now', now);
      return row;
    }));
    if (won) { Sound.win(); page.buzz([20, 40, 60]); } else Sound.nope();
    $('done').hidden = false;
    $('tools').style.visibility = 'hidden';
    page.announce(`${$('result').textContent}. ${$('target').textContent}`);
    $('next').focus({ preventScroll: true });
  }

  /* ---------- Hint ---------- */

  function hint() {
    stopAnimation();
    const direction = L.suggest(game);
    if (!direction) return;
    $('arrow').style.setProperty('--turn', TURN[direction]);
    $('arrow').removeAttribute('hidden');
    page.announce(`Hint: ${direction}`);
  }
  const hideHint = () => $('arrow').setAttribute('hidden', '');

  /* ---------- Drawing ---------- */

  function place(el, index) {
    el.style.setProperty('--x', index % game.cols);
    el.style.setProperty('--y', Math.floor(index / game.cols));
  }

  function paint(el, value) {
    const [back, text] = COLORS[Math.min(value, COLORS.length) - 1];
    const label = String(2 ** value);
    el.firstChild.textContent = label;
    el.firstChild.style.background = back;
    el.firstChild.style.color = text;
    el.firstChild.style.fontSize = `calc(var(--s) * ${[0.5, 0.5, 0.46, 0.38, 0.31, 0.26][label.length - 1] || 0.22})`;
  }

  function addTile(index, value, className) {
    const el = document.createElement('div');
    el.className = `tile ${className}`;
    el.append(document.createElement('span'));
    place(el, index);
    paint(el, value);
    $('tiles').append(el);
    tiles[index] = el;
  }

  function animate(step, newAt) {
    const before = tiles;
    const gone = [];
    tiles = [];
    for (const el of before) if (el) el.className = 'tile';
    for (const [from, to] of step.slides) {
      const el = before[from];
      place(el, to);
      if (tiles[to]) { gone.push(el); el.classList.add('under'); } else tiles[to] = el;
    }
    settle = () => {
      settle = null;
      clearTimeout(timer);
      for (const el of gone) el.remove();
      for (const i of step.merged) {
        paint(tiles[i], step.cells[i]);
        tiles[i].classList.add('merged');
      }
      addTile(newAt, game.cells[newAt], 'new');
    };
    timer = setTimeout(settle, SLIDE);
  }

  const stopAnimation = () => { if (settle) settle(); };

  /** Draws the current game from scratch. */
  function show() {
    stopAnimation();
    hideHint();
    $('done').hidden = true;
    $('tools').style.visibility = '';
    $('tiles').replaceChildren();
    tiles = [];
    game.cells.forEach((value, i) => { if (value) addTile(i, value, 'new'); });
    $('cells').replaceChildren(...game.cells.map((_, i) => {
      const cell = document.createElement('div');
      cell.className = 'cell';
      place(cell, i);
      return cell;
    }));
    relayout();
    refresh();
    save();
    if (!L.canMove(game)) finish(false);
  }

  function relayout() {
    const area = $('stage').getBoundingClientRect();
    const gap = 0.12; // between tiles, as part of a tile
    const fit = (space, n) => space / (n + (n - 1) * gap);
    const size = Math.floor(Math.min(fit(area.width, game.cols), fit(area.height - 24, game.rows), 104));
    const step = size + Math.round(size * gap);
    const style = $('board').style;
    style.setProperty('--s', `${size}px`);
    style.setProperty('--step', `${step}px`);
    style.width = `${step * (game.cols - 1) + size}px`;
    style.height = `${step * (game.rows - 1) + size}px`;
  }

  const describe = () => Array.from({ length: game.rows }, (_, y) =>
    game.cells.slice(y * game.cols, (y + 1) * game.cols).map((v) => (v ? 2 ** v : 'empty')).join(' ')).join(', ');

  function refresh() {
    const best = bestScore();
    $('level').textContent = data.size.replace('x', '×');
    $('status').textContent = `Score ${number(game.score)}${best > game.score ? `, ${number(best)} to beat` : best ? ', your best yet' : ''}`;
    if (!game.history.length && !game.score && !best) $('status').textContent = 'Swipe to slide, equal tiles merge';
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.score;
    $('board').setAttribute('aria-label', `Board: ${describe()}`);
  }

  function openSizes() {
    $('sizes').replaceChildren(...Object.keys(SIZES).map((size) => {
      const button = document.createElement('button');
      const top = (data.scores[size] || [])[0];
      const name = document.createElement('strong');
      const about = document.createElement('small');
      const best = document.createElement('small');
      button.type = 'button';
      name.textContent = size.replace('x', '×');
      about.textContent = SIZES[size][2];
      best.textContent = top ? `best ${number(top.score)}` : '';
      button.append(name, about, best);
      if (size === data.size) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', () => {
        $('levels').close();
        if (size !== data.size) openSize(size);
      });
      return button;
    }));
    $('levels').showModal();
  }

  /* ---------- Input ---------- */

  // A swipe counts as soon as it is long enough, without waiting for the finger to lift.
  let swipe = null;
  $('app').addEventListener('pointerdown', (e) => {
    if (e.isPrimary && !e.target.closest('button, a')) swipe = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!swipe || !e.isPrimary) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    swipe = null;
    if (Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 'left' : 'right');
    else go(dy < 0 ? 'up' : 'down');
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { swipe = null; });

  const KEYS = {
    arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', a: 'left', d: 'right', w: 'up', s: 'down',
  };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || page.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (KEYS[key]) { e.preventDefault(); go(KEYS[key]); }
    else if (key === 'u') undo();
    else if (key === 'h' && $('done').hidden) hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  $('level').addEventListener('click', openSizes);
  new ResizeObserver(relayout).observe($('stage'));

  Sound.setEnabled(data.settings.sound);
  openSize(data.size);
})();
