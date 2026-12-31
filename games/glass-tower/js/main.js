/* Game loop and input. The tower is drawn in render.js; menus, scores and saving live in shared/shell.js. */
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
    store: 'glass-tower-v1',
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
    if (going || after > 0 || view.turning()) frame = requestAnimationFrame(tick);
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
        shell.say(event.clean ? 'All clear: 500 extra!' : event.faster ? 'A little faster now' : `+${event.points}`);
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
  const move = (right, away) => act(() => L.move(state, view.quarter(), right, away), () => Sound.tick());
  const turn = (how, way = 1) => act(() => L.turn(state, view.quarter(), how, way), () => Sound.flip());
  /** Turns the tower, also during a break, so one can have a good look. */
  function spin(way) {
    view.spin(way);
    Sound.whoosh();
    if (drag) drag.spent = true;
    wake();
  }
  function drop() {
    if (!active()) return;
    const events = [];
    L.drop(state, events);
    happen(events);
  }

  /* ---------- Input ---------- */

  let drag = null; // { x, y: last place, right, away: steps not yet made, startX, startY, moved, spent, table: turns the tower }
  $('app').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    const table = e.clientY - $('stage').getBoundingClientRect().top > view.tableTop();
    if (waiting && !table) { wait(false); return; }
    drag = { x: e.clientX, y: e.clientY, right: 0, away: 0, startX: e.clientX, startY: e.clientY, moved: false, spent: false, table };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || !e.isPrimary || drag.spent) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    [drag.x, drag.y] = [e.clientX, e.clientY];
    if (drag.table) { view.hold(-dx / 95); drag.moved = true; wake(); return; }
    if (view.turning()) return;
    // How many steps to the right and away give this way on the screen.
    const [a, b] = view.steps();
    const det = a[0] * b[1] - a[1] * b[0] || 1;
    drag.right += (dx * b[1] - dy * b[0]) / det;
    drag.away += (dy * a[0] - dx * a[1]) / det;
    const far = 0.72;
    for (const [key, side] of [['right', 0], ['away', 1]]) while (Math.abs(drag[key]) >= far) { const way = Math.sign(drag[key]); drag[key] -= way * far; drag.moved = true; move(side ? 0 : way, side ? way : 0); }
  });
  const letGo = () => { if (drag && drag.table) { view.letGo(); wake(); } };
  window.addEventListener('pointerup', (e) => {
    if (!drag || !e.isPrimary) return;
    letGo();
    const was = drag;
    drag = null;
    if (!was.table && !was.spent && !was.moved && Math.hypot(e.clientX - was.startX, e.clientY - was.startY) < 14) turn('round');
  });
  window.addEventListener('pointercancel', () => { letGo(); drag = null; });

  // Arrows move, A turns, S tips to the side, D tips away, with shift the other way round; Q and E turn the tower, space drops.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    const way = e.shiftKey ? -1 : 1;
    if (key === 'q' || key === 'e') { spin(key === 'q' ? -1 : 1); return; }
    const work = {
      arrowleft: () => move(-1, 0), arrowright: () => move(1, 0), arrowup: () => move(0, 1), arrowdown: () => move(0, -1),
      a: () => turn('round', way), s: () => turn('side', way), d: () => turn('away', way), ' ': drop, p: () => wait(true),
    }[key];
    if (!work) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    if (e.repeat && !key.startsWith('arrow')) return;
    work();
  });

  $('turn-side').addEventListener('click', () => turn('side'));
  $('turn-away').addEventListener('click', () => turn('away'));
  $('spin-left').addEventListener('click', () => spin(-1));
  $('spin-right').addEventListener('click', () => spin(1));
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
