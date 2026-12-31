/*
 * The page around a board game for two: rivals, the computer beside the page, undo, hint, tapping and showing.
 * Used by Chinese Chess, Shogi and Go. Menus, scores and saving live in shell.js.
 *
 * createDuel({ store, cols, rows, sides: [first, second], piece(d) -> html, lines? svg for the board, hand? ... })
 * `Logic` brings: RIVALS, start(), moves(state), play(state, m), from(m), to(m), end(states) -> null or { winner, why },
 * danger(state) -> place of a king in check or -1, tell(state, m) -> words, think(state, options).
 * from(m) counts on after the last place for pieces that come from the hand, and is -1 where moves only have a goal.
 */
(function (root) {
  'use strict';

  root.createDuel = function (o) {
    const L = root.Logic;
    const Sound = root.Sound;
    const $ = (id) => document.getElementById(id);
    const N = o.cols * o.rows;
    const TWO = L.RIVALS.length + 1;

    let game = null; // { level, you: 1 or -1, size, moves: [], hints, before }
    let line = [];
    let legal = [];
    let end = null;
    let picked = -1;
    let hinted = -1;
    let asking = 0;
    let pieces = []; // { el, d, s }
    let cursor = Math.floor(N / 2);

    const shell = root.createShell({
      store: o.store,
      unit: ['move', 'moves'],
      names: L.RIVALS.map((r) => r.name).concat('Two players'),
      done: 'Won in',
      settings: { second: false, dots: true, ...o.settings },
      onLevel: (number) => begin(fresh(number)),
      onSettings: () => { if (!game) return; if (!game.moves.length && game.you !== side(game.level)) begin(fresh(game.level)); else { pieces.forEach((p) => p.el.remove()); pieces = []; show(); } },
    });
    const { settings } = shell.progress;

    const side = (level) => (settings.second && level !== TWO ? -1 : 1);
    const fresh = (level, before = null) => ({ level, you: side(level), moves: [], hints: 0, before });
    const now = () => line[line.length - 1];
    const two = () => game.level === TWO;
    const mine = () => !end && (two() || now().turn === game.you);
    const rival = () => L.RIVALS[game.level - 1];
    const nameOf = (who) => (two() ? o.sides[who > 0 ? 0 : 1] : who === game.you ? 'You' : rival().name);
    const flipped = () => o.turns !== false && !two() && game.you < 0;
    const spot = (s) => (flipped() ? N - 1 - s : s); // where a place is on the screen, and back

    /* ---------- The computer thinks beside the page, so nothing stalls ---------- */

    let worker = null;
    const answers = new Map();
    let questions = 0;
    try {
      const text = `const T=(${root.ThinkerText || '()=>null'})();const L=(${root.LogicText})(T);onmessage=(e)=>{const{id,state,options}=e.data;postMessage({id,result:L.think(state,options)})}`;
      worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
      worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.result); };
      worker.onerror = () => { worker = null; for (const [id, done] of answers) { answers.delete(id); done(null); } };
    } catch (e) { worker = null; }
    function ask(options, done) {
      const id = ++questions;
      asking = id;
      const state = now();
      const all = { ...options, past: line.slice(0, -1).slice(-24) };
      const answer = (result) => {
        if (asking !== id) return;
        if (!result) { setTimeout(() => { if (asking === id) { asking = 0; done(L.think(state, all)); } }, 60); return; }
        asking = 0;
        done(result);
      };
      if (worker) { answers.set(id, answer); worker.postMessage({ id, state, options: all }); } else answer(null);
    }

    /* ---------- The game ---------- */

    function begin(next) {
      game = next;
      asking = 0;
      line = [L.start()];
      for (const m of game.moves) line.push(L.play(now(), m));
      shell.enter(game.level);
      after();
    }
    function after() {
      end = L.end(line);
      legal = end ? [] : L.moves(now());
      picked = hinted = -1;
      show();
      shell.save({ ...game });
      tell();
      if (!mine() && !end) reply();
    }
    function reply() {
      const played = game;
      const from = performance.now();
      const { name, ...how } = rival();
      ask(how, (result) => {
        const id = ++questions;
        asking = id; // still busy until the move is on the board
        setTimeout(() => { if (game === played && asking === id) { asking = 0; move(result.move); } }, Math.max(0, 600 - (performance.now() - from)));
      });
    }
    function move(m) {
      const before = now();
      const text = L.tell(before, m);
      const who = nameOf(before.turn);
      game.moves.push(m);
      line.push(L.play(before, m));
      const taken = o.taken(before, now());
      if (taken) Sound.pop(2 + Math.min(8, taken)); else Sound.flip();
      shell.buzz(taken ? 18 : 8);
      after();
      shell.announce(`${who}: ${text}. ${$('status').textContent}`);
      if (end) finish(); else if (L.danger(now()) >= 0) Sound.merge(6);
    }
    function tell(text = '') {
      const more = o.say && !end ? o.say(now(), mine() && !two()) : '';
      if (text || more) { shell.say(text || more); return; }
      if (end) {
        if (!end.winner) shell.say(`A draw: ${end.why}`);
        else shell.say(`${two() ? `${nameOf(end.winner)} wins` : end.winner === game.you ? 'You win' : `The ${rival().name.toLowerCase()} wins`}${end.why ? `, ${end.why}` : ''}`);
      } else if (!mine()) shell.say(`The ${rival().name.toLowerCase()} is thinking…`);
      else if (L.danger(now()) >= 0) shell.say(two() ? `Check! ${nameOf(now().turn)} to move` : 'Check! Save your king');
      else if (two()) shell.say(`${nameOf(now().turn)} to move`);
      else shell.say(game.moves.length > 1 ? 'Your move' : o.first || 'Tap a piece, then where it goes');
    }
    function finish() {
      const played = game;
      if (!end.winner) { Sound.drop(); return; }
      if (!two() && end.winner !== game.you) { Sound.nope(); return; }
      Sound.win();
      shell.buzz([20, 40, 60]);
      if (two()) return;
      shell.setMoves(Math.ceil(game.moves.length / 2));
      const { name } = rival();
      const note = game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '';
      setTimeout(() => { if (game === played && end) shell.finish(0, { note, say: `You beat the ${name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }); }, o.wait || 1700);
    }
    function undo() {
      if (!game.moves.length) { if (game.before) { begin(game.before); Sound.drop(); } return; }
      asking = 0;
      const back = () => { game.moves.pop(); line.pop(); };
      back();
      if (!two()) while (game.moves.length && now().turn !== game.you) back();
      Sound.drop();
      after();
    }
    /** The game that was going on can be brought back with undo. */
    function restart() {
      if (!game.moves.length) return;
      Sound.drop();
      begin(fresh(game.level, { ...game, before: null }));
    }
    /** The first press shows a good move, the second one plays it. */
    function hint() {
      if (!mine() || asking) return;
      if (hinted >= 0) { game.hints++; move(hinted); return; }
      tell('Thinking…');
      ask({ ...L.RIVALS[L.RIVALS.length - 1], noise: 0, slip: 0 }, (result) => {
        hinted = result.move;
        picked = -1;
        show();
        tell(L.to(hinted) < N ? 'Press Hint again to play this' : 'Better pass now. Press Hint again to do it');
        shell.announce(`Hint: ${L.tell(now(), hinted)}. Press Hint again to play it.`);
      });
    }

    /* ---------- Showing ---------- */

    $('board').style.setProperty('--cols', o.cols);
    $('board').style.setProperty('--rows', o.rows);
    if (o.lines) $('board').insertAdjacentHTML('beforeend', o.lines);
    const grid = document.createElement('div');
    grid.id = 'places';
    const layer = document.createElement('div');
    layer.id = 'pieces';
    const places = Array.from({ length: N }, (_, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.tabIndex = -1;
      el.addEventListener('click', () => { cursor = i; tap(spot(i)); });
      grid.append(el);
      return el;
    });
    $('board').append(layer, grid);
    const placeName = (s) => `${'abcdefghijklmnopqrst'[s % o.cols]}${o.rows - Math.floor(s / o.cols)}`;

    function show() {
      const p = now();
      const last = game.moves.length ? game.moves[game.moves.length - 1] : null;
      const goals = new Set(picked < 0 ? [] : legal.filter((m) => L.from(m) === picked).map((m) => L.to(m)));
      const king = end ? -1 : L.danger(p);
      places.forEach((el, i) => {
        const s = spot(i);
        const d = p.b[s];
        el.classList.toggle('last', last !== null && (L.to(last) === s || L.from(last) === s));
        el.classList.toggle('picked', s === picked);
        el.classList.toggle('to', settings.dots && goals.has(s));
        el.classList.toggle('take', settings.dots && goals.has(s) && !!d);
        el.classList.toggle('check', s === king);
        el.classList.toggle('hint', hinted >= 0 && (L.from(hinted) === s || L.to(hinted) === s));
        el.tabIndex = i === cursor ? 0 : -1;
        el.setAttribute('aria-label', `${placeName(s)}${d ? `, ${o.sides[d > 0 ? 0 : 1]} ${L.name(d)}` : ''}${goals.has(s) ? ', possible' : ''}`);
      });
      arrange(p.b);
      $('undo').disabled = !game.moves.length && !game.before;
      $('restart').disabled = !game.moves.length;
      $('hint').disabled = !mine();
      const low = !two() && game.you < 0 ? -1 : 1;
      row($('far'), -low);
      row($('near'), low);
      shell.setMoves(Math.ceil(game.moves.length / 2));
      if (o.show) o.show(p, end);
    }
    /** Pieces that stay the same slide to where they belong. */
    function arrange(b) {
      const kept = pieces.filter((q) => b[q.s] === q.d);
      const free = pieces.filter((q) => b[q.s] !== q.d);
      const have = new Set(kept.map((q) => q.s));
      const last = game.moves.length ? game.moves[game.moves.length - 1] : null;
      b.forEach((d, s) => {
        if (!d || have.has(s)) return;
        const far = (q) => (last !== null && q.s === L.from(last) ? 0 : Math.abs((q.s % o.cols) - (s % o.cols)) + Math.abs(Math.floor(q.s / o.cols) - Math.floor(s / o.cols)));
        const twin = o.slide === false ? null : free.filter((q) => (q.d === d || (last !== null && q.s === L.from(last) && q.d * d > 0))).sort((x, y) => far(x) - far(y))[0];
        if (twin) {
          free.splice(free.indexOf(twin), 1);
          if (twin.d !== d) twin.el.innerHTML = o.piece(d, settings);
          Object.assign(twin, { s, d });
          kept.push(twin);
          layer.append(twin.el);
          twin.el.getBoundingClientRect();
          return;
        }
        const el = document.createElement('i');
        el.innerHTML = o.piece(d, settings);
        layer.append(el);
        kept.push({ el, d, s });
      });
      for (const q of free) { q.el.classList.add('gone'); setTimeout(() => q.el.remove(), 200); }
      pieces = kept;
      for (const { el, s, d } of pieces) {
        const i = spot(s);
        el.style.transform = `translate(${(i % o.cols) * 100}%, ${Math.floor(i / o.cols) * 100}%)`;
        el.classList.toggle('away', (d > 0) === flipped()); // looks towards the one below
      }
    }
    /** The line of one side: its name, and what it has in hand or has taken. */
    function row(el, who) {
      const p = now();
      el.classList.toggle('busy', end ? end.winner === who : p.turn === who);
      const name = document.createElement('b');
      name.textContent = nameOf(who);
      const list = document.createElement('span');
      for (const { d, n = 1, from = -1 } of o.beside(p, who, line)) {
        const item = document.createElement(from >= 0 ? 'button' : 'i');
        item.innerHTML = o.piece(d, settings) + (n > 1 ? `<small>${n}</small>` : '');
        if (from >= 0) {
          item.type = 'button';
          item.disabled = !mine() || p.turn !== who;
          item.classList.toggle('picked', picked === from);
          item.classList.toggle('hint', hinted >= 0 && L.from(hinted) === from && p.turn === who);
          item.setAttribute('aria-label', `${L.name(d)} in hand${n > 1 ? `, ${n}` : ''}`);
          item.addEventListener('click', () => { if (!mine() || asking) return; picked = picked === from ? -1 : from; hinted = -1; Sound.pick(); tell(picked < 0 ? '' : legal.some((m) => L.from(m) === from) ? 'Tap where to put it' : 'No place for it now'); show(); });
        }
        list.append(item);
      }
      el.replaceChildren(name, list);
      if (o.extra) { const more = document.createElement('small'); more.textContent = o.extra(p, who, end); el.append(more); }
    }

    /* ---------- Input ---------- */

    function tap(s) {
      if (!mine() || asking) return;
      if (hinted >= 0) { hinted = -1; tell(); }
      const p = now();
      if (o.slide === false) { // moves that only have a goal
        const m = legal.find((k) => L.to(k) === s);
        if (m === undefined) { Sound.nope(); tell(p.b[s] ? '' : 'Not allowed here'); show(); } else move(m);
        return;
      }
      if (picked >= 0 && picked !== s) {
        const found = legal.filter((m) => L.from(m) === picked && L.to(m) === s);
        if (found.length === 1) { move(found[0]); return; }
        if (found.length) { o.choose(p, found, move); return; }
      }
      picked = p.b[s] * p.turn > 0 && picked !== s ? s : -1;
      if (picked >= 0) {
        Sound.tick();
        if (!legal.some((m) => L.from(m) === picked)) { Sound.nope(); tell(L.danger(p) >= 0 ? 'Check! This one can’t help' : 'This one can’t move now'); picked = -1; } else tell();
      }
      show();
    }
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
      const key = e.key.toLowerCase();
      const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (way) {
        e.preventDefault();
        const [x, y] = [(cursor % o.cols) + way[0], Math.floor(cursor / o.cols) + way[1]];
        if (x < 0 || y < 0 || x >= o.cols || y >= o.rows) return;
        places[cursor].tabIndex = -1;
        cursor = y * o.cols + x;
        places[cursor].tabIndex = 0;
        places[cursor].focus({ preventScroll: true });
      } else if (key === 'u') undo();
      else if (key === 'h') hint();
      else if (key === 'escape' && picked >= 0) { picked = -1; show(); }
    });
    $('undo').addEventListener('click', undo);
    $('restart').addEventListener('click', restart);
    $('hint').addEventListener('click', hint);

    function relayout() {
      const box = $('stage').getBoundingClientRect();
      const wide = box.width > box.height * 1.2;
      $('stage').classList.toggle('wide', wide);
      const [w, h] = [box.width - (wide ? 2 * 104 : 0), box.height - (wide ? 0 : 2 * 56)];
      $('stage').style.setProperty('--cell', `${Math.floor(Math.min(w / (o.cols + (o.edge || 0)), h / (o.rows + (o.edge || 0)), 74))}px`);
    }
    const { saved } = shell;
    shell.applySettings();
    begin(saved && saved.moves ? saved : fresh(saved ? saved.level : 1));
    relayout();
    new ResizeObserver(relayout).observe($('stage'));
    root.addEventListener('resize', relayout);
    return { finished: () => !!end, play: (m) => { if (mine() && !asking) move(m); }, state: now, mine };
  };
})(window);
