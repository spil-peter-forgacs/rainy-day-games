/* Tilting by finger, by phone or by keys. Drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let maze = null;
  let state = null;
  let waiting = true;
  let paused = false;
  let hand = [0, 0];
  let finger = null; // { id, x, y }
  let phone = null; // { zero: [beta, gamma], now }
  let demo = null;
  let helped = 0;
  let asked = false;
  const keys = new Set();
  let [frame, last, rest, clock] = [0, 0, 0, 0];

  const view = window.createView($('canvas'));
  const shell = window.createShell({
    store: 'marble-maze-v1',
    unit: ['second', 'seconds'],
    done: 'Rolled home in',
    timed: true,
    onLevel: (number) => start(number),
  });
  $('flat').hidden = !!view;

  function start(number) {
    maze = L.createLevel(number);
    state = L.newGame(maze);
    waiting = true;
    paused = false;
    demo = null;
    asked = false;
    helped = 0;
    hand = [0, 0];
    rest = 0;
    if (view) view.setMaze(maze);
    shell.enter(number);
    shell.stopClock(); // the marble has a clock of its own
    shell.save({ level: number });
    shell.setMoves(0);
    resize();
    refresh();
    shell.say(number === 1 ? 'Drag anywhere to tilt the board' : maze.holes.length && number < 4 ? 'Mind the holes' : 'Drag to tilt the board');
    wake();
  }
  function refresh() {
    shell.setMoves(Math.floor(state.clock));
    $('restart').disabled = waiting;
    $('pause').disabled = waiting || state.over;
    $('pause').setAttribute('aria-pressed', String(paused));
    $('tilt').setAttribute('aria-pressed', String(!!phone));
  }
  function begin() { if (state.over || !waiting) return; waiting = false; shell.say(''); refresh(); wake(); }

  /* ---------- Time ---------- */

  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
  function wished() {
    if (demo) return demo(state);
    if (finger) return hand;
    const k = [(keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0), (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0)];
    if (k[0] || k[1]) return [k[0] * 0.6, k[1] * 0.6];
    if (phone && phone.now) return phone.now;
    return [0, 0];
  }
  function tick(now) {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    clock += dt;
    const going = !waiting && !paused && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      rest += dt;
      const events = [];
      while (rest >= L.STEP && !state.over) { rest -= L.STEP; L.step(maze, state, wished(), events); }
      for (const e of events) happen(e);
      if (Math.floor(state.clock) !== tick.shown) { tick.shown = Math.floor(state.clock); refresh(); }
    } else if (waiting || state.over) { state.lx *= 0.9; state.ly *= 0.9; }
    if (view) view.show(state, clock);
    if (!document.hidden) frame = requestAnimationFrame(tick);
  }
  let knocked = 0;
  function happen(e) {
    if (e.type === 'knock' && clock - knocked > 0.07) { knocked = clock; Sound.plink(210 + e.hard * 40, 0.05); if (e.hard > 1.6) shell.buzz(6); }
    if (e.type === 'fall') { Sound.drop(); shell.buzz(40); shell.say('Down the hole!'); }
    if (e.type === 'back') { Sound.pick(); shell.say(state.ring >= 0 ? 'Back to the last ring' : 'Back to the start'); setTimeout(() => { if (!state.over && !waiting) shell.say(''); }, 1400); }
    if (e.type === 'ring') { Sound.merge(6); shell.buzz(10); }
    if (e.type === 'won') {
      const mine = state;
      if (view) view.party(clock);
      Sound.win();
      shell.buzz([20, 40, 60]);
      if (demo) { setTimeout(() => { if (state === mine) start(maze.level); }, 1500); return; }
      shell.save({ level: maze.level + 1 });
      const n = state.falls;
      setTimeout(() => { if (state === mine) { shell.setMoves(Math.max(1, Math.floor(state.clock))); shell.finish(0, { say: n ? `${n} ${n === 1 ? 'fall' : 'falls'} on the way.` : 'And never down a hole!' }); } }, 1200);
    }
  }

  /* ---------- Input ---------- */

  $('stage').addEventListener('pointerdown', (e) => {
    if (e.button || finger || demo || state.over) return;
    e.preventDefault();
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    hand = [0, 0];
    try { $('stage').setPointerCapture(e.pointerId); } catch (err) { /* gone already */ }
    knob(e.clientX, e.clientY);
    begin();
  });
  $('stage').addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const far = 74;
    let [dx, dy] = [e.clientX - finger.x, e.clientY - finger.y];
    const d = Math.hypot(dx, dy);
    if (d > far) { finger.x += dx * (1 - far / d); finger.y += dy * (1 - far / d); dx *= far / d; dy *= far / d; } // the middle follows
    hand = [dx / far, dy / far];
    knob(e.clientX, e.clientY);
  });
  const up = (e) => { if (finger && e.pointerId === finger.id) { finger = null; hand = [0, 0]; $('knob').hidden = true; } };
  $('stage').addEventListener('pointerup', up);
  $('stage').addEventListener('pointercancel', up);
  function knob(x, y) {
    const box = $('stage').getBoundingClientRect();
    $('knob').hidden = false;
    $('knob').style.transform = `translate(${finger.x - box.left - 52}px, ${finger.y - box.top - 52}px)`;
    $('knob').firstElementChild.style.transform = `translate(${x - finger.x}px, ${y - finger.y}px)`;
  }

  /** Tilting the phone itself: how it is held at first counts as level. */
  function turned(e) {
    if (!phone || e.beta === null) return;
    const lying = (window.screen.orientation && window.screen.orientation.angle) || 0;
    let [x, y] = [e.gamma, e.beta];
    if (lying === 90) [x, y] = [e.beta, -e.gamma]; else if (lying === 270) [x, y] = [-e.beta, e.gamma];
    if (!phone.zero) phone.zero = [x, y];
    const f = (v) => Math.max(-1, Math.min(1, v / 17));
    phone.now = [f(x - phone.zero[0]), f(y - phone.zero[1])];
    if (waiting && Math.hypot(...phone.now) > 0.35) begin();
  }
  async function tilt() {
    Sound.tick();
    if (phone) { phone = null; window.removeEventListener('deviceorientation', turned); shell.say('Drag to tilt the board'); refresh(); return; }
    const D = window.DeviceOrientationEvent;
    if (!D) { shell.say('This device can’t feel how it is held'); return; }
    if (D.requestPermission) { const ok = await D.requestPermission().catch(() => 'denied'); if (ok !== 'granted') { shell.say('Tilting was not allowed'); return; } }
    phone = { zero: null, now: null };
    window.addEventListener('deviceorientation', turned);
    shell.say('Hold it as you like, then tilt');
    const mine = phone;
    setTimeout(() => { if (phone === mine && !phone.now) { phone = null; shell.say('This device can’t feel how it is held'); refresh(); } }, 900);
    refresh();
  }
  function hint() {
    if (demo) { start(maze.level); return; }
    if (!asked) { asked = true; shell.say('Press Hint again to watch the robot'); return; }
    start(maze.level);
    demo = L.hands(maze);
    begin();
    shell.say('These hands are very calm');
  }
  $('restart').addEventListener('click', () => { Sound.drop(); start(maze.level); });
  $('pause').addEventListener('click', () => { paused = !paused; Sound.tick(); shell.say(paused ? 'Paused' : ''); if (phone) phone.zero = null; refresh(); });
  $('tilt').addEventListener('click', tilt);
  $('hint').addEventListener('click', hint);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key.startsWith('arrow') || 'wasd'.includes(key)) { e.preventDefault(); if (!demo) { keys.add(key); begin(); } } else if (key === 'p') $('pause').click(); else if (key === 'h') hint();
  });
  document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', wake);

  function resize() { const box = $('stage').getBoundingClientRect(); if (view) view.resize(box.width, box.height); }
  new ResizeObserver(resize).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1);
  window.Game = { play(n, seconds) { start(n); const h = L.hands(maze); waiting = false; for (let i = 0; i < seconds / L.STEP; i++) L.step(maze, state, h(state)); paused = true; shell.say(''); refresh(); }, state: () => state };
})();
