/*
 * The page of a patience with piles in rows: Spider and Free Cells. Cards slide, are dragged or tapped, and hints follow a
 * way the solver has found. createPatience({ store, columns, faces(level) -> face of each card, top: 'cells' | 'stock',
 * hidden, tell(level), note(level), most }) with Logic: createLevel, copy, isDone, and in the level or in Logic: taken, play,
 * autoMove, easyMove, search. A game is { piles: lists or { down, up }, cells?, home, stock? }.
 */
(function (root) {
  'use strict';

  root.createPatience = function (o) {
    const Logic = root.Logic;
    const D = root.Deck;
    const Sound = root.Sound;
    const $ = (id) => document.getElementById(id);
    const NAMES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

    let level = null;
    let L = Logic; // the rules, some of them belong to the level
    let faces = [];
    let game = null; // { level, state, history: [[state, moves]], moves, helped }
    let cards = [];
    let hinted = null;
    let route = null;
    let won = false;
    let running = 0;
    let drag = null;
    let size = {};

    const shell = root.createShell({ store: o.store, unit: ['move', 'moves'], done: 'All home in', onLevel: (n) => start(n) });
    const upOf = (p) => (Array.isArray(p) ? p : p.up);
    const downOf = (p) => (Array.isArray(p) ? [] : p.down);
    const nameOf = (c) => D.frenchName(Math.floor(faces[c] / 13), NAMES[faces[c] % 13]);

    function start(number, saved) {
      clearTimeout(running);
      running = 0;
      level = Logic.createLevel(number);
      L = { ...Logic, ...level };
      faces = level.faces || Array.from({ length: 52 }, (_, i) => i);
      game = { level: number, state: level.start, history: [], moves: 0, helped: 0, ...saved };
      won = false;
      hinted = route = null;
      shell.enter(number);
      build();
      show();
      if (!game.history.length) shell.say(o.tell(level));
      easy();
    }
    function build() {
      const spots = [];
      if (o.top === 'cells') for (let i = 0; i < 4; i++) spots.push(`<div class="spot" data-cell="${i}"></div>`);
      if (o.top === 'cells') for (let i = 0; i < 4; i++) spots.push(`<div class="spot" data-home="${i}">${D.frenchSign(i)}</div>`);
      if (o.top === 'stock') spots.push('<button type="button" class="spot" id="stock"></button>');
      for (let i = 0; i < o.columns; i++) spots.push(`<div class="spot" data-pile="${i}"></div>`);
      $('table').innerHTML = spots.join('');
      cards = faces.map((f, c) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'card';
        el.dataset.card = c;
        el.innerHTML = `${D.french(Math.floor(f / 13), NAMES[f % 13])}${D.back}`;
        el.addEventListener('click', (e) => { if (e.detail === 0) tap(c); });
        return el;
      });
      $('table').append(...cards);
      if (o.top === 'stock') $('stock').addEventListener('click', () => deal());
    }

    /* ---------- Where everything lies ---------- */

    function plan() {
      const box = $('stage').getBoundingClientRect();
      const wide = box.width > box.height * 1.15;
      const n = o.columns;
      const gap = Math.max(2, Math.min(9, box.width * 0.008));
      const side = wide ? 1.35 : 0; // lying down, what is on top stands beside
      let w = Math.min((box.width - gap * (n - 1)) / (n + side * 1.6), 100);
      if (wide) w = Math.min(w, box.height / 3.9);
      const h = w * 1.42;
      const left = wide ? w * (o.top === 'cells' ? 1.3 : 1.35) : 0;
      const right = wide && o.top === 'cells' ? w * 1.3 : 0;
      const width = left + n * w + (n - 1) * gap + right;
      const top = wide ? 0 : h + gap * 2 + 5;
      const step = (box.height - gap * 3) / 4;
      size = { w, h, gap, width, room: box.height - top, wide };
      const x = (i) => left + i * (w + gap);
      return {
        pile: (i) => [x(i), top],
        cell: (i) => (wide ? [0, i * Math.min(step, h + gap)] : [i * (w + gap) - 0, 0]),
        home: (i) => (wide ? (o.top === 'cells' ? [width - w, i * Math.min(step, h + gap)] : [0, h * 1.35 + i * h * 0.24]) : o.top === 'cells' ? [width - (4 - i) * (w + gap) + gap, 0] : [i * w * 0.42, 0]),
        stock: (i) => (wide ? [i * 3, 0] : [width - w - i * w * 0.26, 0]),
      };
    }
    function put(c, [x, y], z, open, active) {
      const el = cards[c];
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.zIndex = z;
      el.classList.toggle('back-up', !open);
      el.classList.remove('hint', 'held');
      el.tabIndex = open && active ? 0 : -1;
      el.setAttribute('aria-hidden', String(!open));
      el.setAttribute('aria-label', open ? nameOf(c) : 'Card');
    }
    function show() {
      const s = game.state;
      const at = plan();
      const t = $('table');
      t.style.setProperty('--hw', `${size.w}px`);
      t.style.width = `${size.width}px`;
      const move = (el, [x, y]) => { el.style.transform = `translate(${x}px, ${y}px)`; el.classList.remove('hint'); };
      document.querySelectorAll('[data-cell]').forEach((el, i) => move(el, at.cell(i)));
      document.querySelectorAll('[data-home]').forEach((el, i) => move(el, at.home(i)));
      document.querySelectorAll('[data-pile]').forEach((el, i) => move(el, at.pile(i)));
      if (s.cells) s.cells.forEach((c, i) => { if (c >= 0) put(c, at.cell(i), 60 + i, true, true); });
      if (o.top === 'cells') s.home.forEach((n, suit) => { for (let r = 0; r < n; r++) put(suit * 13 + r, at.home(suit), r, true, false); });
      else s.home.forEach((list, i) => list.forEach((c, k) => put(c, at.home(i), 10 + i * 13 + (12 - k), true, false)));
      if (s.stock) {
        s.stock.forEach((hand, i) => hand.forEach((c, k) => put(c, at.stock(i), 5 + i * 10 + k, false, false)));
        move($('stock'), at.stock(Math.max(0, s.stock.length - 1)));
        $('stock').style.zIndex = 90;
        $('stock').disabled = !s.stock.length;
        $('stock').setAttribute('aria-label', `Deal ten cards, ${s.stock.length} times left`);
        $('stock').classList.toggle('empty', !s.stock.length);
      }
      s.piles.forEach((p, i) => {
        const [x, y] = at.pile(i);
        const [down, up] = [downOf(p), upOf(p)];
        let [a, b] = [size.h * 0.12, size.h * 0.31];
        const need = down.length * a + Math.max(0, up.length - 1) * b + size.h;
        if (need > size.room) { const k = Math.max(0.2, (size.room - size.h) / (need - size.h)); a *= k; b *= k; }
        down.forEach((c, k) => put(c, [x, y + k * a], 100 + k, false, false));
        up.forEach((c, k) => put(c, [x, y + down.length * a + k * b], 130 + k, true, true));
      });
      if (hinted) mark();
      shell.setMoves(game.moves);
      $('undo').disabled = !game.history.length;
      $('restart').disabled = !game.history.length;
      if (!won) shell.save({ ...game, history: game.history.slice(-60) });
    }

    /* ---------- Playing ---------- */

    const cardsOf = (s) => s.home.reduce((n, h) => n + (typeof h === 'number' ? h : h.length), 0);
    function change(move, free = false) {
      const next = L.play(game.state, move);
      if (!next) return false;
      if (route && !free) { if (route.length && JSON.stringify(route[0]) === JSON.stringify(move)) route.shift(); else route = null; } else if (route && route.length && JSON.stringify(route[0]) === JSON.stringify(move)) route.shift();
      if (!free) { game.history.push([game.state, game.moves]); if (game.history.length > 400) game.history.shift(); game.moves++; }
      const more = cardsOf(next) - cardsOf(game.state);
      game.state = next;
      hinted = null;
      won = Logic.isDone(next);
      show();
      if (more) Sound.merge(2 + Math.min(9, cardsOf(next) / (o.top === 'cells' ? 5 : 12))); else Sound.flip();
      shell.buzz(more ? 14 : 7);
      if (!running) shell.say('');
      if (won) win(); else easy();
      return true;
    }
    /** Cards nobody needs any more go home by themselves. */
    function easy() {
      if (running || won || !L.easyMove(game.state)) return;
      const mine = level;
      const next = () => {
        running = 0;
        if (level !== mine || won) return;
        const move = L.easyMove(game.state);
        if (!move) return;
        running = 1;
        change(move, true);
        running = won ? 0 : setTimeout(next, 110);
      };
      running = setTimeout(next, 230);
    }
    function win() {
      const mine = level;
      shell.save({ level: game.level + 1 });
      shell.say('');
      setTimeout(() => {
        if (level !== mine || !won) return;
        Sound.win();
        shell.buzz([20, 40, 60]);
        cards.forEach((el, c) => { el.style.setProperty('--k', (faces[c] % 13) + (c % 4) * 3); el.classList.add('hop'); });
      }, 300);
      setTimeout(() => { if (level === mine && won) shell.finish(level.target, { note: [o.note(level), game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : ''].filter(Boolean).join(', '), say: game.helped ? '' : 'Every card is home.' }); }, 1800);
    }
    function whereIs(c) {
      const s = game.state;
      for (let i = 0; i < s.piles.length; i++) { const up = upOf(s.piles[i]); const k = up.indexOf(c); if (k >= 0) return { from: i, n: up.length - k }; }
      const k = s.cells ? s.cells.indexOf(c) : -1;
      return k >= 0 ? { from: `c${k}`, n: 1 } : null;
    }
    function shake(c) { Sound.nope(); cards[c].classList.remove('no'); cards[c].getBoundingClientRect(); cards[c].classList.add('no'); }
    function tap(c) {
      if (won || running) return;
      if (game.state.stock && game.state.stock.some((h) => h.includes(c))) { deal(); return; }
      const place = whereIs(c);
      if (!place) return;
      const move = L.autoMove(game.state, place.from, place.n);
      if (move) change(move); else shake(c);
    }
    function deal() {
      if (won || running || !game.state.stock.length) return;
      if (!change('deal')) { Sound.nope(); shell.say('First put a card on every empty pile'); }
    }
    function back([state, moves]) { clearTimeout(running); running = 0; Object.assign(game, { state, moves }); hinted = route = null; shell.say(''); Sound.drop(); show(); }
    function undo() { if (!won && game.history.length) back(game.history.pop()); }
    function restart() { if (won || !game.history.length) return; game.history.push([game.state, game.moves]); back([level.start, 0]); easy(); }

    function mark() {
      if (hinted === 'deal') { $('stock').classList.add('hint'); return; }
      const { from, to, n } = hinted;
      const s = game.state;
      (typeof from === 'string' ? [s.cells[+from[1]]] : upOf(s.piles[from]).slice(-n)).forEach((c) => cards[c].classList.add('hint'));
      const up = typeof to === 'number' ? upOf(s.piles[to]) : [];
      if (up.length) cards[up[up.length - 1]].classList.add('hint'); else { const el = document.querySelector(to === 'h' ? '[data-home]' : typeof to === 'string' ? `[data-cell="${to[1]}"]` : `[data-pile="${to}"]`); if (el && to !== 'h') el.classList.add('hint'); }
    }
    /** The first press shows a move, the second one makes it. */
    function hint() {
      if (won || running) return;
      if (hinted) { game.helped++; change(hinted); return; }
      if (!route || !route.length) { shell.say('Thinking…'); route = null; setTimeout(() => { route = L.search(game.state, o.most); tellHint(); }, 30); } else tellHint();
    }
    function tellHint() {
      if (!route || !route.length) { shell.say('I see no way to win from here. Try Undo'); return; }
      [hinted] = route;
      show();
      shell.say('Press Hint again to do this');
      shell.announce(hinted === 'deal' ? 'Hint: deal ten cards.' : `Hint: move the ${nameOf(typeof hinted.from === 'string' ? game.state.cells[+hinted.from[1]] : upOf(game.state.piles[hinted.from]).at(-hinted.n))}.`);
    }
    function forget() { if (!hinted) return; hinted = null; document.querySelectorAll('.hint').forEach((el) => el.classList.remove('hint')); shell.say(''); }

    /* ---------- Dragging ---------- */

    $('table').addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.card');
      if (!el || !e.isPrimary || e.button || won || running) return;
      const c = +el.dataset.card;
      const place = whereIs(c);
      drag = { c, place, x: e.clientX, y: e.clientY, on: false, moving: [] };
      if (place) drag.moving = (typeof place.from === 'number' ? upOf(game.state.piles[place.from]).slice(-place.n) : [c]).map((k) => ({ el: cards[k], base: cards[k].style.transform }));
      el.setPointerCapture(e.pointerId);
    });
    $('table').addEventListener('pointermove', (e) => {
      if (!drag || !drag.place || !e.isPrimary) return;
      const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
      if (!drag.on) {
        if (Math.hypot(dx, dy) < 8) return;
        // Cards that are not in order can't be lifted.
        const s = game.state;
        const can = s.piles.some((_, to) => L.taken(s, { ...drag.place, to })) || (typeof drag.place.from === 'string') || (Logic.row || L.row)(upOf(s.piles[drag.place.from])) >= drag.place.n;
        if (!can) { shake(drag.c); drag = null; return; }
        drag.on = true;
        forget();
        Sound.pick();
        drag.moving.forEach((m, k) => { m.el.classList.add('held'); m.el.style.zIndex = 500 + k; });
      }
      for (const m of drag.moving) m.el.style.transform = `translate(${dx}px, ${dy}px) ${m.base}`;
    });
    function drop(e) {
      if (!drag || !e.isPrimary) return;
      const { c, place, on } = drag;
      drag = null;
      if (!on) { if (e.type === 'pointerup') { forget(); tap(c); } return; }
      if (e.type === 'pointerup') {
        const b = cards[c].getBoundingClientRect();
        const [cx, cy] = [b.left + b.width / 2, b.top + b.height / 2];
        const goals = [];
        document.querySelectorAll('[data-home]').forEach((el) => goals.push([el, 'h']));
        document.querySelectorAll('[data-cell]').forEach((el) => goals.push([el, `c${el.dataset.cell}`]));
        document.querySelectorAll('[data-pile]').forEach((el, i) => { const up = upOf(game.state.piles[i]); goals.push([up.length && i !== place.from ? cards[up[up.length - 1]] : el, i]); });
        const near = goals.map(([el, to]) => { const r = el.getBoundingClientRect(); return { to, d: Math.hypot((cx - r.left - r.width / 2) * 1.3, (cy - r.top - r.height / 2) * 0.7) }; }).filter(({ to, d }) => d < size.h * 1.1 && L.taken(game.state, { ...place, to })).sort((p, q) => p.d - q.d);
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
      if (key === 'u') undo(); else if (key === 'h') hint(); else if (key === 'd' && game.state.stock) deal();
    });
    $('undo').addEventListener('click', undo);
    $('restart').addEventListener('click', restart);
    $('hint').addEventListener('click', hint);

    shell.applySettings();
    const { saved } = shell;
    start(saved ? saved.level : 1, saved && saved.state ? saved : null);
    new ResizeObserver(() => { if (game && !drag) show(); }).observe($('stage'));
    return { change, search: () => L.search(game.state, o.most), state: () => game.state, start };
  };
})(window);
