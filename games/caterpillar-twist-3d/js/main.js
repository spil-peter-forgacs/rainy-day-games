/* Sliding the belts, the game loop and input. The drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const view = window.createView($('canvas'), $('stage'));
  if (!view) $('stage').innerHTML = '<p id="sorry">This game needs WebGL 2, which this browser does not have. Caterpillar Twist, the flat one, works everywhere.</p>';

  let level = null;
  let game = null; // { moves, hints, before }
  let tiles = null; // how they lie now
  let over = false;
  let sliding = null; // { axis, layer, slip, goal: where it stops, done }, in tiles
  let queue = []; // moves that wait
  let hinted = null; // a move
  let pull = null;
  let peek = false; // the finished box is shown
  let shownPeek = false;
  let glide = [0, 0]; // the box turns on a little when it is let go
  let [clock, last, frame] = [0, 0, 0];

  const shell = window.createShell({
    store: 'caterpillar-twist-3d-v1',
    unit: ['slide', 'slides'],
    done: 'Whole again after',
    onLevel: (number) => start(number),
  });
  if (!view) return;

  const replay = () => game.moves.reduce((s, m) => L.slide(level.dims, s, m), level.state);
  function start(number, saved) {
    level = L.createLevel(number);
    game = { moves: (saved && saved.moves) || [], hints: (saved && saved.hints) || 0, before: null };
    sliding = pull = hinted = null;
    peek = shownPeek = false;
    queue = [];
    glide = [0, 0];
    tiles = replay();
    over = false;
    view.set(level.dims, tiles, true, level.order);
    shell.enter(number);
    shell.say(game.moves.length ? '' : number === 1 ? 'Slide a row of tiles round the box' : number === 2 ? 'Slide beside the box to look at its other sides' : `${level.target} ${level.target === 1 ? 'slide makes' : 'slides make'} it whole`);
    refresh();
  }
  const count = () => L.shorten(level.dims, game.moves).length;
  function refresh() {
    shell.setMoves(count());
    $('undo').disabled = (!game.moves.length && !game.before) || over;
    $('restart').disabled = !game.moves.length || over;
    $('hint').disabled = $('goal').disabled = over;
    if (!over) shell.save({ level: level.number, moves: game.moves, hints: game.hints });
    wake();
  }

  /** Lets a belt go on to where it belongs, `by` tiles from where it began, 0 to fall back. */
  function settle(axis, layer, from, by, undone = false) {
    sliding = { axis, layer, slip: from, goal: by, done() {
      sliding = null;
      if (!by) { wake(); return; }
      tiles = L.slide(level.dims, tiles, [axis, layer, by]);
      if (!undone) game.moves.push([axis, layer, by]);
      view.set(level.dims, tiles);
      Sound.drop();
      shell.buzz(9);
      if (L.solved(level.dims, tiles)) finish(); else { refresh(); if (!queue.length) shell.announce(`${count()} ${count() === 1 ? 'slide' : 'slides'}. ${L.trace(level.dims, tiles).length} of ${level.long} pieces hang together.`); }
      next();
    } };
    wake();
  }
  function play(move, undone = false) { hinted = null; queue.push([...move, undone]); next(); }
  function next() { if (!sliding && queue.length && !over) { const [axis, layer, by, undone] = queue.shift(); settle(axis, layer, 0, by, undone); } }

  function finish() {
    over = true;
    queue = [];
    shell.say('');
    refresh();
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (!reduced.matches) view.party();
    shell.save({ level: level.number + 1, moves: [], hints: 0 });
    const mine = game;
    setTimeout(() => { if (game === mine) shell.finish(level.target, { exact: level.target <= 3, note: game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '' }); }, reduced.matches ? 600 : 2200);
  }

  function undo() {
    if (over || sliding || queue.length) return;
    peek = false;
    hinted = null;
    if (!game.moves.length) { if (game.before) { game = game.before; tiles = replay(); view.set(level.dims, tiles); Sound.flip(); refresh(); } return; }
    Sound.flip();
    const [axis, layer, by] = game.moves.pop();
    play([axis, layer, -by], true);
  }
  function restart() {
    if (over || !game.moves.length) return;
    peek = false;
    const before = { ...game, before: null };
    sliding = hinted = null;
    queue = [];
    game = { moves: [], hints: 0, before };
    tiles = level.state;
    view.set(level.dims, tiles);
    Sound.flip();
    refresh();
  }
  /** The first press lets a belt show how it should go, the second one slides it. */
  function hint() {
    if (over || sliding || queue.length) return;
    if (peek) { peek = false; wake(); }
    if (hinted) { const m = hinted; game.hints++; play(m); return; }
    [hinted] = L.advise(level.dims, tiles, level.mix.concat(game.moves));
    const left = L.advise(level.dims, tiles, level.mix.concat(game.moves)).length;
    shell.say('Press Hint again to slide this row');
    shell.announce(`Hint: a row to slide is shown, ${left} to go. Press Hint again to slide it.`);
    wake();
  }

  /* ---------- Loop ---------- */

  function wake() { if (!frame && level) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    let move = sliding;
    if (sliding) {
      const way = sliding.goal - sliding.slip;
      const go = (reduced.matches ? 99 : 6 + Math.abs(way) * 3) * dt;
      if (Math.abs(way) <= go) { sliding.done(); move = null; } else sliding.slip += Math.sign(way) * go;
    } else if (pull && pull.move) move = { axis: pull.move[0], layer: pull.move[1], slip: pull.slip };
    else if (hinted) move = { axis: hinted[0], layer: hinted[1], slip: hinted[2] * (reduced.matches ? 0.3 : Math.max(0, Math.sin(clock * 3)) ** 0.7) };
    if (over && !reduced.matches) view.spin(dt * 0.9, 0);
    if (!pull && Math.hypot(...glide) > 0.02) { view.spin(glide[0] * dt, glide[1] * dt); glide = glide.map((v) => v * Math.exp(-dt * 4)); } else if (!pull) glide = [0, 0];
    if (peek !== shownPeek) { shownPeek = peek; view.set(level.dims, peek ? level.goal : tiles); $('goal').setAttribute('aria-pressed', peek); }
    view.draw({ move: peek ? null : move, clock, dt, wave: over && !reduced.matches });
    if (document.hidden) return;
    if (sliding || queue.length || (hinted && !reduced.matches) || view.busy || glide[0] || glide[1] || (over && !reduced.matches && !shell.dialogOpen())) frame = requestAnimationFrame(tick);
  }

  /* ---------- Input ---------- */

  const share = (e) => { const b = $('stage').getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, b]; };
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button, a')) return;
    e.preventDefault();
    glide = [0, 0];
    if (pull) { if (pull.move) settle(...pull.move, pull.slip, 0); pull = { id: e.pointerId, spin: true, x: e.clientX, y: e.clientY, at: performance.now() }; return; } // two fingers turn the whole box
    const [x, y] = share(e);
    const hit = over || sliding || peek ? null : view.pick(x, y);
    pull = { id: e.pointerId, x: e.clientX, y: e.clientY, hit, spin: !hit, slip: 0, at: performance.now() };
  });
  window.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const [dx, dy] = [e.clientX - pull.x, e.clientY - pull.y];
    if (pull.spin) {
      const now = performance.now();
      const k = 0.0095;
      view.spin(dx * k, dy * k);
      const t = Math.max(8, now - (pull.at || now - 16)) / 1000;
      glide = [glide[0] * 0.5 + (dx * k / t) * 0.5, glide[1] * 0.5 + (dy * k / t) * 0.5].map((v) => Math.max(-7, Math.min(7, v)));
      Object.assign(pull, { x: e.clientX, y: e.clientY, at: now });
      wake();
      return;
    }
    if (!pull.move) {
      if (Math.hypot(dx, dy) < 9) return;
      const { axis, way, at, block } = pull.hit;
      let best = 0;
      const [, , b] = share(e);
      for (const t of [0, 1, 2]) {
        if (t === axis) continue;
        const along = [0, 0, 0];
        along[t] = 1;
        const [vx, vy] = view.seen(at, along).map((v, i) => v * (i ? b.height : b.width));
        const fit = (vx * dx + vy * dy) / Math.hypot(vx, vy);
        if (Math.abs(fit) <= Math.abs(best)) continue;
        best = fit;
        // To move the side `axis` along t the belt goes round the third axis.
        const third = 3 - axis - t;
        const sign = way * ((axis + 1) % 3 === t ? 1 : -1);
        pull.move = [third, block[third]];
        pull.along = [vx, vy, sign];
      }
      hinted = null;
      Sound.tick();
    }
    const [vx, vy, sign] = pull.along;
    pull.slip = ((dx * vx + dy * vy) / (vx * vx + vy * vy)) * sign / 2;
    wake();
  });
  const release = (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const p = pull;
    pull = null;
    if (p.spin) { if (performance.now() - p.at > 60) glide = [0, 0]; wake(); return; }
    if (!p.move) return;
    let q = Math.round(p.slip);
    if (!q && Math.abs(p.slip) > (performance.now() - p.at < 260 ? 0.15 : 0.35)) q = Math.sign(p.slip); // a quick flick is enough
    settle(...p.move, p.slip, e.type === 'pointerup' ? q : 0);
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // Arrows turn the whole box. 1 to 9 choose a belt, + and - slide it.
  let chosen = 0;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) { e.preventDefault(); view.spin(way[0] * 0.4, way[1] * 0.4); wake(); return; }
    const key = e.key.toLowerCase();
    const belts = level.dims.flatMap((n, axis) => Array.from({ length: n }, (_, layer) => [axis, layer]));
    if (/^[1-9]$/.test(key) && +key <= belts.length) { chosen = +key - 1; shell.say(`Row ${key} of ${belts.length}`); } else if (['+', '=', '-'].includes(key) && !over && !peek) {
      play([...belts[Math.min(chosen, belts.length - 1)], key === '-' ? -1 : 1]);
    } else if (key === 'z') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  $('goal').addEventListener('click', () => { if (over || sliding || queue.length) return; peek = !peek; hinted = null; Sound.flip(); shell.say(peek ? 'This is how it looks when it is whole' : ''); wake(); });
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', wake);

  const { saved } = shell;
  view.resize();
  start(saved ? saved.level : shell.progress.unlocked, saved);
  shell.applySettings();
  const relayout = () => { view.resize(); wake(); };
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
