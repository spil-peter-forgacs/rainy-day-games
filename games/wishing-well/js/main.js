/* Game loop and input. The well is drawn in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const view = window.createView($('canvas'), $('stage'));
  if (!view) $('stage').innerHTML = '<p id="sorry">This game needs WebGL 2, which this browser does not have. Rain Barrel, the flat one, works everywhere.</p>';
  const START = 'Drag to move, tap to turn. Tap to start';

  let state = null;
  let waiting = false; // standing still until the player taps
  let [last, frame, after] = [0, 0, 0];

  const shell = window.createShell({
    store: 'wishing-well-v1',
    unit: ['point', 'points'],
    names: L.MODES.map((m) => m.name),
    done: 'You scored',
    higher: true,
    settings: { ghost: true },
    onLevel: (number) => { begin(L.newGame(number - 1, Date.now()), number); wait(true, START); },
    onSettings: (settings) => { if (view) { view.setGhost(settings.ghost); wake(); } },
  });
  if (!view) return;
  const pictures = window.Pieces.pictures();

  function begin(next, number) {
    state = next;
    waiting = false;
    $('layers').replaceChildren(...Array.from({ length: state.high }, (_, y) => { const i = document.createElement('i'); i.style.setProperty('--c', window.Pieces.LAYERS[y]); return i; }));
    shell.enter(number);
    view.setState(state);
    refresh();
    save();
  }
  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !state.score && !state.cells.some(Boolean);
    $('pause').disabled = waiting || state.over;
    for (const b of $('turns').children) b.disabled = waiting || state.over;
    $('upcoming').src = pictures[state.next] || '';
    $('speed').textContent = L.speedOf(state);
    $('gone').textContent = state.layers;
    const area = state.n * state.n;
    [...$('layers').children].forEach((i, y) => { const full = state.cells.slice(y * area, (y + 1) * area).filter(Boolean).length / area; i.style.setProperty('--f', full); });
    wake();
  }
  function wait(on, text = 'Taking a break. Tap to go on') {
    if (state.over) return;
    waiting = on;
    drag = null;
    shell.say(on ? text : '');
    refresh();
  }
  const save = () => shell.save({ level: state.mode + 1, state: state.over ? null : state });

  /* ---------- Playing ---------- */

  function wake() { if (!frame && state) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    const going = !waiting && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      const events = [];
      L.tick(state, dt, events);
      happen(events);
    }
    view.draw(dt);
    after = going ? 1 : Math.max(0, after - dt); // lets the last movements end
    if (going || after > 0) frame = requestAnimationFrame(tick);
  }

  function happen(events) {
    if (!events.length) return;
    for (const event of events) {
      view.show(event);
      if (event.type === 'settle') { Sound.drop(); shell.buzz(event.hard ? 14 : 6); if (drag) drag.spent = true; }
      if (event.type === 'layers') {
        Sound.pour(0.45, 0.3, 0.9);
        Sound.merge(3 + event.gone.length * 2);
        shell.buzz(event.gone.length > 1 ? [15, 25, 25] : 18);
        shell.announce(`${event.gone.length} ${event.gone.length === 1 ? 'layer' : 'layers'}. ${state.score} points.`);
        shell.say(event.clean ? 'The well is empty: 500 extra!' : event.faster ? 'A little faster now' : `+${event.points}`);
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
    setTimeout(() => { if (state === mine) shell.finish(0, { say: `${state.layers} ${state.layers === 1 ? 'layer' : 'layers'}, up to speed ${L.speedOf(state)}.` }); }, 800);
  }

  const active = () => state && !waiting && !state.over && state.piece && !shell.dialogOpen();
  function act(work, sound) {
    if (!active()) return false;
    const done = work();
    if (done && sound) sound();
    wake();
    return done;
  }
  const move = (dx, dz) => act(() => L.move(state, dx, dz), () => Sound.tick());
  const turn = (axis, way = -1) => act(() => L.turn(state, axis, way), () => Sound.flip());
  function drop() {
    if (!active()) return;
    const events = [];
    L.drop(state, events);
    happen(events);
  }

  /* ---------- Input ---------- */

  let drag = null; // { x, y: last step, startX, startY, moved, spent }
  $('app').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, spent: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary || drag.spent) return;
    const step = Math.max(20, view.unit() * 0.72);
    while (Math.abs(e.clientX - drag.x) >= step) { const way = Math.sign(e.clientX - drag.x); drag.x += way * step; drag.moved = true; move(way, 0); }
    while (Math.abs(e.clientY - drag.y) >= step) { const way = Math.sign(e.clientY - drag.y); drag.y += way * step; drag.moved = true; move(0, way); }
  });
  window.addEventListener('pointerup', (e) => {
    if (!drag || !e.isPrimary) return;
    const was = drag;
    drag = null;
    if (!was.spent && !was.moved && Math.hypot(e.clientX - was.startX, e.clientY - was.startY) < 14) turn(1);
  });
  window.addEventListener('pointercancel', () => { drag = null; });

  // Arrows move, A turns, S tips to the side, D tips away, with shift the other way round; space drops.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    const way = e.shiftKey ? 1 : -1;
    const work = {
      arrowleft: () => move(-1, 0), arrowright: () => move(1, 0), arrowup: () => move(0, -1), arrowdown: () => move(0, 1),
      a: () => turn(1, way), s: () => turn(2, way), d: () => turn(0, way), ' ': drop, p: () => wait(true),
    }[key];
    if (!work) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    if (e.repeat && !key.startsWith('arrow')) return;
    work();
  });

  $('turn-side').addEventListener('click', () => turn(2));
  $('turn-away').addEventListener('click', () => turn(0));
  $('drop').addEventListener('click', drop);
  $('restart').addEventListener('click', () => { Sound.drop(); begin(L.newGame(state.mode, Date.now()), state.mode + 1); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { rest(); wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); save(); } else wake(); });
  window.addEventListener('pagehide', save);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', wake);

  shell.applySettings();
  view.setGhost(shell.progress.settings.ghost);
  const { saved } = shell;
  if (saved && saved.state && saved.state.high === L.MODES[saved.state.mode].high) { begin(saved.state, saved.level); wait(true); } else {
    begin(L.newGame(saved ? saved.level - 1 : 0, Date.now()), saved ? saved.level : 1);
    wait(true, START);
  }
  const relayout = () => { view.layout(); wake(); };
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
