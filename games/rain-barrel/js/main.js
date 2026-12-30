/* Game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let state = null;
  let waiting = false; // standing still until the player taps

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'rain-barrel-v1',
    unit: ['point', 'points'],
    names: L.MODES,
    done: 'You scored',
    higher: true,
    settings: { ghost: true },
    onLevel: (number) => { begin(L.newGame(number - 1, Date.now()), number); wait(true, 'Drag to move, tap to turn. Tap to start.'); },
    onSettings: (settings) => view.setGhost(settings.ghost),
  });

  function begin(next, number) {
    state = next;
    waiting = false;
    shell.enter(number);
    view.setState(state);
    refresh();
    relayout();
    save();
  }

  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !state.score && !state.cells.some(Boolean);
    $('pause').disabled = waiting || state.over;
    $('rain').disabled = waiting || !L.canRain(state);
    $('rain').classList.toggle('ready', !$('rain').disabled);
  }

  function wait(on, text = 'Taking a break. Tap to go on.') {
    if (state.over) return;
    waiting = on;
    drag = null;
    shell.say(on ? text : '');
    refresh();
    view.wake();
  }

  const save = () => shell.save({ level: state.mode + 1, state: state.over ? null : state });
  const relayout = () => view.layout($('stage').getBoundingClientRect());

  /* ---------- Playing ---------- */

  /** Called before every picture. Returns whether something is moving. */
  function frame(dt) {
    if (!state || waiting || state.over || document.hidden || shell.dialogOpen()) return false;
    const events = [];
    L.tick(state, dt, events);
    happen(events);
    return !state.over;
  }

  function happen(events) {
    if (!events.length) return;
    for (const event of events) {
      view.show(event);
      if (event.type === 'settle') { Sound.drop(); shell.buzz(event.hard ? 14 : 6); if (drag) drag.spent = true; }
      if (event.type === 'rows') {
        Sound.pour(0.35, 0.4, 0.9);
        Sound.merge(3 + event.gone.length * 2 + Math.min(6, event.streak));
        shell.buzz(event.gone.length > 1 ? [15, 25, 25] : 18);
        shell.announce(`${event.gone.length} ${event.gone.length === 1 ? 'row' : 'rows'}. ${state.score} points.`);
        shell.say(event.faster ? 'A little faster now' : '');
      }
      if (event.type === 'over') over();
    }
    refresh();
    save();
  }

  function over() {
    Sound.nope();
    shell.buzz(60);
    const mine = state;
    setTimeout(() => {
      if (state === mine) shell.finish(0, { say: `${state.rows} ${state.rows === 1 ? 'row' : 'rows'}, up to speed ${L.speedOf(state)}.` });
    }, 700);
  }

  function rain() {
    if (waiting) return;
    const events = [];
    if (!L.rain(state, events)) return;
    Sound.pour(0.8, 0.2, 1);
    shell.buzz([10, 20, 10, 20, 30]);
    happen(events);
  }

  const active = () => state && !waiting && !state.over && state.piece && !shell.dialogOpen();
  function act(work, sound) {
    if (!active()) return false;
    const done = work();
    if (done && sound) sound();
    view.wake();
    return done;
  }
  const move = (dx) => act(() => L.move(state, dx), () => Sound.tick());
  const turn = (way) => act(() => L.turn(state, way), () => Sound.flip());
  const down = () => act(() => { const moved = L.down(state); if (moved) state.score++; return moved; });
  function drop() {
    if (!active()) return;
    const events = [];
    L.drop(state, events);
    happen(events);
  }

  /* ---------- Input ---------- */

  let drag = null; // { x, y: last step, startX, startY, at, moved, spent, trail }
  $('app').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    drag = { x: e.clientX, y: e.clientY, startY: e.clientY, at: performance.now(), moved: false, spent: false, trail: [[performance.now(), e.clientY]] };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    drag.trail = drag.trail.concat([[performance.now(), e.clientY]]).slice(-6);
    if (drag.spent) return; // the piece has landed; a new one needs a new touch
    const across = Math.max(18, view.unit() * 0.8);
    const along = Math.max(20, view.unit() * 0.9);
    while (Math.abs(e.clientX - drag.x) >= across) {
      const way = Math.sign(e.clientX - drag.x);
      drag.x += way * across;
      drag.y = e.clientY; // sideways movement starts the way down again
      drag.moved = true;
      move(way);
    }
    // A quick stroke down is a drop, which is decided when the finger lifts.
    if (performance.now() - drag.at < 170) return;
    while (e.clientY - drag.y >= along) { drag.y += along; drag.moved = true; if (speed() < 1.1) down(); }
  });
  /** How fast the finger went down just now, in pixels per millisecond. */
  function speed() {
    const [a, b] = [drag.trail[0], drag.trail[drag.trail.length - 1]];
    return b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  }
  window.addEventListener('pointerup', (e) => {
    if (!drag || !e.isPrimary) return;
    const was = drag;
    const quick = speed() > 0.55 && e.clientY - was.startY > 36;
    drag = null;
    if (was.spent) return;
    if (quick) drop();
    else if (!was.moved && Math.abs(e.clientY - was.startY) < 14 && Math.abs(e.clientX - was.x) < 14) turn(1);
  });
  window.addEventListener('pointercancel', () => { drag = null; });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    const work = {
      arrowleft: () => move(-1), arrowright: () => move(1), arrowdown: down, arrowup: () => turn(1), x: () => turn(1), z: () => turn(-1), ' ': drop, r: rain, p: () => wait(true),
    }[key];
    if (!work) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    if (e.repeat && ['arrowup', ' ', 'x', 'z', 'r', 'p'].includes(key)) return;
    work();
  });

  $('restart').addEventListener('click', () => { Sound.drop(); begin(L.newGame(state.mode, Date.now()), state.mode + 1); });
  $('rain').addEventListener('click', rain);
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); save(); } });
  window.addEventListener('pagehide', save);
  new ResizeObserver(() => { if (state) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (state) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  shell.applySettings();
  const { saved } = shell;
  if (saved && saved.state) { begin(saved.state, saved.level); wait(true); } else {
    begin(L.newGame(saved ? saved.level - 1 : 0, Date.now()), saved ? saved.level : 1);
    wait(true, 'Drag to move, tap to turn. Tap to start.');
  }
})();
