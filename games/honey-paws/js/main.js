/* Game loop and input. Drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let garden = null;
  let state = null;
  let waiting = true; // everybody stands still until the first step
  let steer = -1; // the direction held by a finger or key
  let route = []; // directions of a way one tapped
  let shown = -1;

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'honey-paws-v1',
    unit: ['second', 'seconds'],
    done: 'Home in',
    timed: true,
    onLevel: (number) => start(number),
  });

  function start(number) {
    garden = L.createLevel(number);
    state = L.newGame(garden);
    waiting = true;
    steer = -1;
    route = [];
    shown = -1;
    view.setGarden(garden, state);
    shell.enter(number);
    layout();
    shell.save({ level: number });
    shell.say({ 1: 'Drag to walk, or tap where to go', 2: 'Watch the bee, then go', 3: 'Honey takes 2 seconds, in bits if you like', 4: 'Wasps see what is in their light', 5: 'High grass hides you' }[number] || '');
    refresh();
  }
  function refresh() {
    shell.setMoves(Math.floor(state.clock));
    const all = garden.things.length;
    $('bag').textContent = `${state.got}/${all}`;
    $('hearts').textContent = '♥'.repeat(state.lives) + '♡'.repeat(L.LIVES - state.lives);
    $('hearts').setAttribute('aria-label', `${state.lives} of ${L.LIVES} hearts`);
    $('restart').disabled = waiting;
    $('pause').disabled = waiting || state.over;
  }

  /* ---------- Playing ---------- */

  const still = () => waiting || state.over || document.hidden || shell.dialogOpen();
  function frame(dt) {
    if (!state) return false;
    if (still()) return false;
    const events = [];
    const at = state.to;
    L.step(garden, state, steer >= 0 || !route.length ? steer : route[0], dt, events);
    if (steer < 0 && state.to !== at) route.shift();
    if (steer < 0 && !route.length) view.setWay(null);
    for (const event of events) happen(event);
    if (events.length || Math.floor(state.clock) !== shown) { shown = Math.floor(state.clock); refresh(); }
    return !state.over;
  }
  function happen(event) {
    if (event.type === 'lick') Sound.tick();
    if (event.type === 'take') {
      view.take(event.i);
      const honey = garden.things[event.i].kind === 'honey';
      if (honey) Sound.merge(7); else Sound.plink([523, 587, 659, 784, 880, 988, 1047, 1175][state.got % 8], 0.25);
      shell.buzz(12);
      shell.say(event.all ? 'That’s all. Now run home!' : '');
      shell.announce(event.all ? 'That is all. Go home.' : `${state.got} of ${garden.things.length}.`);
    }
    if (event.type === 'seen') { Sound.toot(); shell.buzz([20, 20, 20]); shell.say('It saw you! Hide or run'); setTimeout(() => { if (!state.over && !waiting) shell.say(''); }, 1500); }
    if (event.type === 'sting') {
      const g = state.guards[event.i];
      view.sting(g.x, g.y);
      Sound.nope();
      shell.buzz(70);
      route = [];
      steer = -1;
      swipe = null;
      shell.say(state.lives ? 'Ouch! You keep what you have' : '');
      shell.announce(`Stung. ${state.lives} hearts left.`);
    }
    if (event.type === 'lost') shell.say('Too many stings. Restart to try again.');
    if (event.type === 'won') {
      const mine = state;
      view.celebrate();
      Sound.win();
      shell.buzz([20, 40, 60]);
      shell.save({ level: garden.level + 1 });
      const hurt = L.LIVES - state.lives;
      const text = `${hurt} ${hurt === 1 ? 'sting' : 'stings'}`;
      setTimeout(() => { if (state === mine) shell.finish(0, { say: hurt ? `With ${text}.` : state.seen ? 'Not one sting!' : 'Nobody ever saw you!', note: hurt ? text : '' }); }, 1500);
    }
  }
  function begin() {
    if (state.over) return false;
    if (waiting) { waiting = false; shell.say(''); refresh(); }
    view.wake();
    return true;
  }
  function walkTo(cell) {
    const from = state.to;
    const way = L.wayTo(garden, from, cell);
    if (!way || !way.length) { if (!way) Sound.nope(); return; }
    route = way;
    let c = from;
    view.setWay(way.map((d) => (c = L.beside(c, d))));
  }

  /* ---------- Input ---------- */

  // Drag: the cub walks that way as long as the finger stays there. Tap: it finds the way by itself.
  let swipe = null;
  $('stage').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !state || !begin()) return;
    e.preventDefault();
    swipe = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
    $('stage').setPointerCapture(e.pointerId);
  });
  $('stage').addEventListener('pointermove', (e) => {
    if (!swipe || !e.isPrimary) return;
    const [dx, dy] = [e.clientX - swipe.x, e.clientY - swipe.y];
    const far = Math.hypot(dx, dy);
    if (far < 14) return;
    swipe.moved = true;
    route = [];
    view.setWay(null);
    const turn = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    steer = view.turned(turn);
    // The middle follows the finger, so a small turn back is enough to change direction.
    if (far > 34) { swipe.x = e.clientX - (dx / far) * 34; swipe.y = e.clientY - (dy / far) * 34; }
  });
  $('stage').addEventListener('pointerup', (e) => {
    if (!swipe || !e.isPrimary) return;
    const { moved } = swipe;
    swipe = null;
    steer = -1;
    if (moved || state.over) return;
    const b = $('canvas').getBoundingClientRect();
    const [x, y] = view.toGarden(e.clientX - b.left, e.clientY - b.top).map(Math.floor);
    if (x >= 0 && y >= 0 && x < L.COLS && y < L.ROWS) walkTo(y * L.COLS + x);
  });
  $('stage').addEventListener('pointercancel', () => { swipe = null; steer = -1; });

  const KEYS = { arrowup: 0, arrowright: 1, arrowdown: 2, arrowleft: 3, w: 0, d: 1, s: 2, a: 3 };
  const held = [];
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key === 'p') { pause(); return; }
    if (!(key in KEYS)) return;
    e.preventDefault();
    if (e.repeat || !begin()) return;
    route = [];
    view.setWay(null);
    held.unshift(key);
    steer = view.turned(KEYS[key]);
  });
  document.addEventListener('keyup', (e) => {
    const i = held.indexOf(e.key.toLowerCase());
    if (i < 0) return;
    held.splice(i, 1);
    steer = held.length ? view.turned(KEYS[held[0]]) : -1;
  });

  function pause() {
    if (waiting || state.over) return;
    waiting = true;
    steer = -1;
    held.length = 0;
    route = [];
    view.setWay(null);
    shell.say('Taking a break. Drag or tap to go on');
    $('pause').disabled = true;
  }
  $('restart').addEventListener('click', () => { Sound.drop(); start(garden.level); });
  $('pause').addEventListener('click', pause);
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { pause(); view.wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else view.wake(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.wake);

  const layout = () => { if (garden) view.layout($('canvas').getBoundingClientRect()); };
  shell.applySettings();
  start(shell.saved ? shell.saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('canvas'));
})();
