/* The table, dragging and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const NAMES = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
  const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
  const PATHS = [
    'M12 2C9.500 6.500 3 9.500 3 14.500A4.600 4.600 0 0 0 11 17.300L9 22h6l-2-4.700A4.600 4.600 0 0 0 21 14.500C21 9.500 14.500 6.500 12 2z',
    'M12 21.500C5 16 2.500 12.500 2.500 8.500A5 5 0 0 1 12 6.300 5 5 0 0 1 21.500 8.500C21.500 12.500 19 16 12 21.500z',
    'M12 2a4.700 4.700 0 0 0-4 7.200 4.700 4.700 0 1 0 3 7.300L9 22h6l-2-5.500a4.700 4.700 0 1 0 3-7.300A4.700 4.700 0 0 0 12 2z',
    'M12 1.500L20.500 12 12 22.500 3.500 12z',
  ];
  // Court cards are animals of the garden.
  const COURT = { 10: 'frog', 11: 'cat', 12: 'owl' };

  let level = null;
  let game = null; // { level, state, history, moves }
  let hinted = null;
  let route = null; // the way the hints follow, as long as the player does too
  let won = false;
  let running = 0; // timer of the easy end
  let size = { w: 50, h: 70, gap: 4 };
  let cards = [];
  let drag = null;

  const shell = window.createShell({
    store: 'solitaire-v1',
    unit: ['move', 'moves'],
    done: 'All home in',
    settings: { three: false },
    onLevel: (number) => startLevel(number),
  });
  const { settings } = shell.progress;
  const nameOf = (card) => `${NAMES[L.rankOf(card)]} of ${SUITS[L.suitOf(card)]}`;

  function startLevel(number, saved) {
    clearTimeout(running);
    running = 0;
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, history: [], moves: 0 }, saved);
    won = false;
    hinted = null;
    route = null;
    shell.enter(number);
    show();
    if (!game.history.length) shell.say(number === 1 ? 'Tap a card and it goes where it fits' : '');
    easy();
  }

  /* ---------- Cards ---------- */

  const suit = (s) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[s]}"/></svg>`;
  function build() {
    cards = Array.from({ length: 52 }, (_, card) => {
      const el = document.createElement('button');
      const [r, s] = [L.rankOf(card), L.suitOf(card)];
      el.type = 'button';
      el.className = `card ${L.isRed(card) ? 'red' : 'black'}`;
      const middle = COURT[r] ? `<svg viewBox="-68 -112 136 118" class="court" aria-hidden="true">${window.Scenery.thing(COURT[r])}</svg>` : suit(s);
      el.innerHTML = `<span class="face"><b>${RANKS[r]}</b><i>${suit(s)}</i><em class="${COURT[r] ? 'animal' : ''}">${middle}</em></span><span class="back"></span>`;
      el.addEventListener('click', (e) => { if (e.detail === 0) tap(card); });
      el.dataset.card = card;
      return el;
    });
    const spots = [];
    for (let i = 0; i < 4; i++) spots.push(`<div class="spot" data-home="${i}">${suit(i)}</div>`);
    for (let i = 0; i < 7; i++) spots.push(`<div class="spot" data-pile="${i}"></div>`);
    $('table').innerHTML = `<button type="button" class="spot" id="stock" aria-label="Stock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5v5h-5M18.6 10A7.500 7.500 0 1 0 19.500 13"/></svg></button><div class="spot" id="waste"></div>${spots.join('')}`;
    $('table').append(...cards);
    $('stock').addEventListener('click', () => draw());
  }

  /** Where everything lies, in pixels. */
  function plan() {
    const box = $('stage').getBoundingClientRect();
    const wide = box.width > box.height * 1.1;
    const gap = Math.max(3, Math.min(12, box.width * 0.011));
    const columns = wide ? 9 : 7; // on wide screens stock and homes stand beside the piles
    let w = Math.min((box.width - gap * (columns - 1)) / columns, 104);
    if (wide) w = Math.min(w, (box.height - gap * 3) / 4 / 1.42, box.height / 1.42 / 2.7);
    const h = w * 1.42;
    size = { w, h, gap, wide, height: box.height, width: columns * w + (columns - 1) * gap };
    const x = (i) => i * (w + gap);
    const pileX = (i) => x(wide ? i + 1 : i);
    const top = wide ? 0 : h + gap * 2.2;
    return {
      stock: [x(0), 0], waste: wide ? [x(0), h + gap] : [x(1), 0],
      home: (i) => (wide ? [x(8), i * (h + gap)] : [x(3 + i), 0]),
      pile: (i) => [pileX(i), top], room: box.height - top,
    };
  }

  function put(card, [x, y], z, open, active = true) {
    const el = cards[card];
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.zIndex = z;
    el.classList.toggle('open', open);
    el.classList.remove('hint', 'held');
    el.tabIndex = open && active ? 0 : -1;
    el.setAttribute('aria-hidden', String(!open));
    el.setAttribute('aria-label', nameOf(card));
  }

  function show() {
    const { state } = game;
    document.querySelectorAll('.spot.hint').forEach((el) => el.classList.remove('hint'));
    const at = plan();
    const table = $('table');
    table.style.setProperty('--w', `${size.w}px`);
    table.style.setProperty('--h', `${size.h}px`);
    table.style.width = `${size.width}px`;
    const move = (el, [x, y]) => { el.style.transform = `translate(${x}px, ${y}px)`; };
    move($('stock'), at.stock);
    move($('waste'), at.waste);
    document.querySelectorAll('[data-home]').forEach((el) => move(el, at.home(Number(el.dataset.home))));
    document.querySelectorAll('[data-pile]').forEach((el) => move(el, at.pile(Number(el.dataset.pile))));
    state.stock.forEach((card, i) => put(card, [at.stock[0], at.stock[1]], i, false));
    // The last three of the waste can be seen.
    const seen = Math.min(3, state.waste.length);
    state.waste.forEach((card, i) => {
      const k = Math.max(0, i - (state.waste.length - seen));
      const step = size.w * (size.wide ? 0 : 0.3);
      const down = size.wide ? size.h * 0.24 : 0;
      put(card, [at.waste[0] + k * step, at.waste[1] + k * down], 60 + i, true, i === state.waste.length - 1);
    });
    state.home.forEach((n, s) => { for (let r = 0; r < n; r++) put(s * 13 + r, at.home(s), r, true, r === n - 1); });
    state.piles.forEach((p, i) => {
      const [x, y] = at.pile(i);
      let [back, front] = [size.h * 0.15, size.h * 0.33];
      const need = p.down.length * back + Math.max(0, p.up.length - 1) * front + size.h;
      if (need > at.room) { const k = (at.room - size.h) / (need - size.h); back *= k; front *= k; }
      p.down.forEach((card, k) => put(card, [x, y + k * back], 100 + k, false));
      p.up.forEach((card, k) => put(card, [x, y + p.down.length * back + k * front], 130 + k, true));
    });
    $('stock').classList.toggle('empty', !state.stock.length);
    $('stock').disabled = !state.stock.length && !state.waste.length;
    $('stock').setAttribute('aria-label', state.stock.length ? `Stock, ${state.stock.length} cards` : 'Turn the stock over');
    if (hinted) mark();
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.history.length;
    if (!won) shell.save({ ...game, history: game.history.slice(-60) });
  }

  /* ---------- Playing ---------- */

  function change(move) {
    const next = L.play(game.state, move, settings.three ? 3 : 1);
    if (!next) return false;
    if (route && route.length) { // dealing never leads astray
      const planned = L.realMove(game.state, route[0]);
      if (JSON.stringify(planned) === JSON.stringify(move)) { if (move !== 'draw') route.shift(); } else if (move !== 'draw') route = null;
    }
    game.history.push([game.state, game.moves]);
    if (game.history.length > 400) game.history.shift();
    const turned = next.turned;
    delete next.turned;
    game.state = next;
    if (move !== 'draw') game.moves++; // dealing is free
    hinted = null;
    won = L.isDone(next);
    show();
    if (typeof move.to === 'string') Sound.merge(2 + Math.min(9, next.home.reduce((a, b) => a + b, 0) / 5)); else Sound.flip();
    shell.buzz(7);
    if (!running) shell.say('');
    if (turned !== undefined) shell.announce(`${nameOf(next.piles[turned].up[0])} turned over.`);
    else if (move === 'draw') shell.announce(next.waste.length ? nameOf(next.waste[next.waste.length - 1]) : 'Stock turned over.');
    if (won) win(); else easy();
    return true;
  }

  function draw() { if (!won && !running) change('draw'); }

  /** Once everything lies open the cards go home by themselves. */
  function easy() {
    if (running || won) return;
    if (!L.easyMove(game.state)) return;
    shell.say('The rest goes by itself');
    const mine = level;
    const next = () => {
      running = 0;
      if (level !== mine || won) return;
      const move = L.easyMove(game.state);
      if (!move) return;
      running = 1; // still busy, so that change() does not start a second one
      change(move);
      running = won ? 0 : setTimeout(next, 85);
    };
    running = setTimeout(next, 450);
  }

  function win() {
    shell.save({ level: game.level + 1 });
    shell.say('');
    const mine = level;
    setTimeout(() => {
      if (level !== mine || !won) return;
      Sound.win();
      shell.buzz([20, 40, 60]);
      cards.forEach((el, card) => { el.style.setProperty('--k', L.rankOf(card) + L.suitOf(card) * 3); el.classList.add('hop'); });
      setTimeout(() => cards.forEach((el) => el.classList.remove('hop')), 2200);
    }, 300);
    setTimeout(() => { if (level === mine && won) shell.finish(level.target, { note: settings.three ? 'three cards' : '' , say: settings.three ? 'Won the hard way!' : '' }); }, 2000);
  }

  function whereIs(card) {
    const { state } = game;
    if (state.waste[state.waste.length - 1] === card) return { from: 'w', n: 1 };
    for (let i = 0; i < 7; i++) { const k = state.piles[i].up.indexOf(card); if (k >= 0) return { from: i, n: state.piles[i].up.length - k }; }
    const s = L.suitOf(card);
    return state.home[s] === L.rankOf(card) + 1 ? { from: `h${s}`, n: 1 } : null;
  }

  function tap(card) {
    if (won || running) return;
    if (game.state.stock.includes(card)) { draw(); return; }
    const place = whereIs(card);
    const move = place && L.autoMove(game.state, place.from, place.n);
    if (move) { change(move); return; }
    if (place) { Sound.nope(); cards[card].classList.add('no'); setTimeout(() => cards[card].classList.remove('no'), 300); }
  }

  function back([state, moves]) {
    clearTimeout(running);
    running = 0;
    Object.assign(game, { state, moves });
    hinted = null;
    route = null;
    shell.say('');
    Sound.drop();
    show();
  }
  function undo() { if (!won && game.history.length) back(game.history.pop()); }
  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.history.length) return;
    game.history.push([game.state, game.moves]);
    back([level.start, 0]);
  }

  function mark() {
    if (hinted === 'draw') { const { stock } = game.state; if (stock.length) cards[stock[stock.length - 1]].classList.add('hint'); else $('stock').classList.add('hint'); return; }
    const { from, to, n } = hinted;
    const { state } = game;
    const moving = from === 'w' ? state.waste.slice(-1) : state.piles[from].up.slice(-n);
    moving.forEach((card) => cards[card].classList.add('hint'));
    const goal = typeof to === 'string' ? (state.home[to[1]] ? Number(to[1]) * 13 + state.home[to[1]] - 1 : -1) : state.piles[to].up[state.piles[to].up.length - 1] ?? -1;
    if (goal >= 0) cards[goal].classList.add('hint');
    else document.querySelector(typeof to === 'string' ? `[data-home="${to[1]}"]` : `[data-pile="${to}"]`).classList.add('hint');
  }

  /** The first press shows a move, the second one makes it. */
  function hint() {
    if (won || running) return;
    if (hinted) { change(hinted); return; }
    if (!route || !route.length) route = L.search(game.state, 9000);
    if (!route || !route.length) {
      const move = L.homeMove(game.state);
      if (!move) { shell.say('I see no way to win from here. Try Undo'); return; }
      hinted = move;
    } else hinted = L.realMove(game.state, route[0]);
    mark();
    shell.say('Press Hint again to do this');
    shell.announce(hinted === 'draw' ? 'Hint: deal from the stock. Press Hint again.' : `Hint: move the ${nameOf(hinted.from === 'w' ? game.state.waste.at(-1) : game.state.piles[hinted.from].up.at(-hinted.n))}${typeof hinted.to === 'string' ? ' home' : ` to pile ${hinted.to + 1}`}. Press Hint again.`);
  }

  function forget() {
    if (!hinted) return;
    hinted = null;
    document.querySelectorAll('.hint').forEach((el) => el.classList.remove('hint'));
    shell.say('');
  }

  /* ---------- Dragging ---------- */

  $('table').addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.card');
    if (!el || !e.isPrimary || e.button || won || running) return;
    const card = Number(el.dataset.card);
    const place = whereIs(card);
    drag = { card, place, x: e.clientX, y: e.clientY, on: false, moving: [] };
    if (place) {
      const { piles } = game.state;
      drag.moving = (typeof place.from === 'number' ? piles[place.from].up.slice(-place.n) : [card]).map((c) => ({ el: cards[c], base: cards[c].style.transform, z: cards[c].style.zIndex }));
    }
    el.setPointerCapture(e.pointerId);
  });
  $('table').addEventListener('pointermove', (e) => {
    if (!drag || !drag.place || !e.isPrimary) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (!drag.on) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.on = true;
      forget();
      Sound.pick();
      drag.moving.forEach((m, k) => { m.el.classList.add('held'); m.el.style.zIndex = 500 + k; });
    }
    for (const m of drag.moving) m.el.style.transform = `translate(${dx}px, ${dy}px) ${m.base}`;
  });
  function drop(e) {
    if (!drag || !e.isPrimary) return;
    const { card, place, on } = drag;
    drag = null;
    if (!on) { if (e.type === 'pointerup') { forget(); tap(card); } return; }
    if (e.type === 'pointerup') {
      // The place that the card covers most.
      const box = cards[card].getBoundingClientRect();
      const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2];
      const goals = [];
      document.querySelectorAll('[data-home]').forEach((el) => goals.push([el, `h${el.dataset.home}`]));
      document.querySelectorAll('[data-pile]').forEach((el) => {
        const i = Number(el.dataset.pile);
        const { up } = game.state.piles[i];
        goals.push([up.length && i !== place.from ? cards[up[up.length - 1]] : el, i]);
      });
      const near = goals.map(([el, to]) => { const b = el.getBoundingClientRect(); return { to, d: Math.hypot((cx - b.left - b.width / 2) * 1.3, (cy - b.top - b.height / 2) * 0.7) }; })
        .filter(({ to, d }) => d < size.h * 1.1 && L.taken(game.state, { ...place, to })).sort((a, b) => a.d - b.d);
      if (near.length && change({ ...place, to: near[0].to })) return;
    }
    Sound.drop();
    show();
  }
  $('table').addEventListener('pointerup', drop);
  $('table').addEventListener('pointercancel', drop);

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key === 'u') undo(); else if (key === 'h') hint(); else if (key === 'd') draw();
  });
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  build();
  shell.applySettings();
  const { saved } = shell;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  const relayout = () => { if (game && !drag) show(); };
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
