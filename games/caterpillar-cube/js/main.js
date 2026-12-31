/* Turning the cube, the game loop and input. The drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const view = window.createView($('canvas'), $('stage'));
  if (!view) $('stage').innerHTML = '<p id="sorry">This game needs WebGL 2, which this browser does not have. Caterpillar Twist, the flat one, works everywhere.</p>';
  const QUARTER = Math.PI / 2;

  let level = null;
  let game = null; // { moves, hints, before }
  let cube = null;
  let over = false;
  let turning = null; // { axis, layer, angle, goal: the angle where it stops, done }
  let queue = []; // moves that wait
  let hinted = null; // a move
  let pull = null;
  let glide = [0, 0]; // the cube turns on a little when it is let go
  let [clock, last, frame] = [0, 0, 0];

  const shell = window.createShell({
    store: 'caterpillar-cube-v1',
    unit: ['turn', 'turns'],
    done: 'Whole again after',
    onLevel: (number) => start(number),
  });
  if (!view) return;

  function start(number, saved) {
    level = L.createLevel(number);
    game = { moves: (saved && saved.moves) || [], hints: (saved && saved.hints) || 0, before: null };
    turning = pull = hinted = null;
    queue = [];
    glide = [0, 0];
    cube = game.moves.reduce(L.turn, level.cube);
    over = false;
    view.setCube(cube, true);
    shell.enter(number);
    shell.say(game.moves.length ? '' : number === 1 ? 'Slide on the cube to turn a layer' : number === 2 ? 'Slide beside the cube to look at its other sides' : number === 7 ? 'Now the big one' : `${level.target} turns make it whole`);
    refresh();
  }
  const count = () => L.shorten(game.moves).length;
  function refresh() {
    shell.setMoves(count());
    $('undo').disabled = (!game.moves.length && !game.before) || over;
    $('restart').disabled = !game.moves.length || over;
    $('hint').disabled = over;
    if (!over) shell.save({ level: level.number, moves: game.moves, hints: game.hints });
    wake();
  }

  /** Lets a layer go on to where it belongs; `move` counts when it gets there, or null when it falls back. */
  function settle(move, from, quarters) {
    turning = { axis: move[0], layer: move[1], angle: from, goal: quarters * QUARTER, done() {
      turning = null;
      if (!quarters) { wake(); return; }
      for (let i = 0; i < Math.abs(quarters); i++) { const m = [move[0], move[1], Math.sign(quarters)]; cube = L.turn(cube, m); if (!move.undo) game.moves.push(m); }
      view.setCube(cube);
      Sound.drop();
      shell.buzz(9);
      if (L.solved(cube)) finish(); else { refresh(); if (!queue.length) shell.announce(`${count()} ${count() === 1 ? 'turn' : 'turns'}.`); }
      next();
    } };
    wake();
  }
  function play(move, undo = false) { hinted = null; queue.push(Object.assign(move.slice(), { undo })); next(); }
  function next() { if (!turning && queue.length && !over) { const m = queue.shift(); settle(m, 0, m[2]); } }

  function finish() {
    over = true;
    queue = [];
    refresh();
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (!reduced.matches) view.party();
    shell.save({ level: level.number + 1, moves: [], hints: 0 });
    const mine = game;
    setTimeout(() => { if (game === mine) shell.finish(level.target, { exact: level.target <= 4, note: game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '' }); }, reduced.matches ? 600 : 2200);
  }

  function undo() {
    if (over || turning || queue.length) return;
    hinted = null;
    if (!game.moves.length) { if (game.before) { game = game.before; cube = game.moves.reduce(L.turn, level.cube); view.setCube(cube); Sound.flip(); refresh(); } return; }
    Sound.flip();
    play(L.back(game.moves.pop()), true);
  }
  function restart() {
    if (over || !game.moves.length) return;
    const before = { ...game, before: null };
    turning = hinted = null;
    queue = [];
    game = { moves: [], hints: 0, before };
    cube = level.cube;
    view.setCube(cube);
    Sound.flip();
    refresh();
  }
  /** The first press lets a layer nod the way it should go, the second one turns it. */
  function hint() {
    if (over || turning || queue.length) return;
    if (hinted) { const m = hinted; game.hints++; play(m); return; }
    [hinted] = L.advise(cube, level.twists.concat(game.moves));
    const left = L.advise(cube, level.twists.concat(game.moves)).length;
    shell.say('Press Hint again to turn this layer');
    shell.announce(`Hint: a layer to turn is shown, ${left} to go. Press Hint again to turn it.`);
    wake();
  }

  /* ---------- Loop ---------- */

  function wake() { if (!frame && level) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    let move = turning;
    if (turning) {
      const way = turning.goal - turning.angle;
      const go = (reduced.matches ? 99 : 8.5) * dt;
      if (Math.abs(way) <= go) { turning.angle = turning.goal; turning.done(); move = turning; } else turning.angle += Math.sign(way) * go;
    } else if (pull && pull.move) move = { axis: pull.move[0], layer: pull.move[1], angle: pull.angle };
    else if (hinted) move = { axis: hinted[0], layer: hinted[1], angle: hinted[2] * (reduced.matches ? 0.35 : 0.42 * Math.max(0, Math.sin(clock * 4.2)) ** 0.7) };
    if (over && !reduced.matches) view.spin(dt * 0.9, 0);
    if (!pull && Math.hypot(...glide) > 0.02) { view.spin(glide[0] * dt, glide[1] * dt); glide = glide.map((v) => v * Math.exp(-dt * 4)); } else if (!pull) glide = [0, 0];
    view.draw({ move, clock, dt });
    if (document.hidden) return;
    if (turning || queue.length || (hinted && !reduced.matches) || view.busy || glide[0] || glide[1] || (over && !reduced.matches && !shell.dialogOpen())) frame = requestAnimationFrame(tick);
  }

  /* ---------- Input ---------- */

  const share = (e) => { const b = $('stage').getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, b]; };
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button, a')) return;
    e.preventDefault();
    glide = [0, 0];
    if (pull) { if (pull.move) settle(pull.move, pull.angle, 0); pull = { id: e.pointerId, spin: true, x: e.clientX, y: e.clientY, at: performance.now() }; return; } // two fingers turn the whole cube
    const [x, y] = share(e);
    const hit = over || turning ? null : view.pick(x, y);
    pull = { id: e.pointerId, x: e.clientX, y: e.clientY, hit, spin: !hit, angle: 0, at: performance.now() };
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
        // To move the side `axis` along t one turns round the third axis.
        const third = 3 - axis - t;
        const sign = way * ((axis + 1) % 3 === t ? 1 : -1);
        pull.move = [third, L.layerOf(cube, block, third), 1];
        pull.along = [vx, vy, sign];
      }
      hinted = null;
      Sound.tick();
    }
    const [vx, vy, sign] = pull.along;
    pull.angle = ((dx * vx + dy * vy) / (vx * vx + vy * vy)) * sign / (cube.n * 0.8);
    wake();
  });
  const release = (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const p = pull;
    pull = null;
    if (p.spin) { if (performance.now() - p.at > 60) glide = [0, 0]; wake(); return; }
    if (!p.move) return;
    let q = Math.round(p.angle / QUARTER);
    if (!q && Math.abs(p.angle) > (performance.now() - p.at < 260 ? 0.12 : 0.42)) q = Math.sign(p.angle); // a quick flick is enough
    settle(p.move, p.angle, e.type === 'pointerup' ? q : 0);
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // R, L, U, D, F and B turn a side with the clock, with shift against it; arrows turn the whole cube.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) { e.preventDefault(); view.spin(way[0] * 0.4, way[1] * 0.4); wake(); return; }
    const key = e.key.toLowerCase();
    const side = { r: [0, 1], l: [0, -1], u: [1, 1], d: [1, -1], f: [2, 1], b: [2, -1] }[key];
    if (side && !over) {
      const m = view.look;
      let best = [0, 0];
      for (let c = 0; c < 3; c++) { const v = m[c * 4 + side[0]] * side[1]; if (Math.abs(v) > Math.abs(best[1])) best = [c, v]; }
      play([best[0], best[1] > 0 ? cube.n - 1 : 0, (best[1] > 0 ? -1 : 1) * (e.shiftKey ? -1 : 1)]);
    } else if (key === 'z') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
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
