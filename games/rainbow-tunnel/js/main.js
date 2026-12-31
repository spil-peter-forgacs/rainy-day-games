/* Game loop and input. The tunnel is drawn in render.js; menus and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const { PALETTE } = window.Balls;
  const view = window.createView($('canvas'), $('stage'));
  if (!view) $('stage').innerHTML = '<p id="sorry">This game needs WebGL 2, which this browser does not have. Cloudburst, the flat one, works everywhere.</p>';
  const START = 'Drag to aim, let go to shoot. Tap to start';

  const ENDLESS = 1000; // numbers of the endless modes begin after this
  let state = null;
  let waiting = false;
  let aim = null; // direction
  let [last, frame] = [0, 0];

  const shell = window.createShell({
    store: 'rainbow-tunnel-v1',
    unit: ['point', 'points'],
    extra: L.MODES.map((m) => `Endless: ${m.name}`),
    renewed: { mark: 'levels', levels: (n) => n < 4, to: (n) => ENDLESS + n },
    done: 'You scored',
    higher: true,
    onLevel: open,
    onSettings: (settings) => { if (view) { view.setSymbols(settings.symbols); wake(); } },
  });
  if (!view) return;

  function open(number) {
    begin(number > ENDLESS ? L.newGame(number - ENDLESS - 1, Date.now()) : L.newGame(0, number * 977, number), number);
    wait(true, number === 1 ? START : number < 4 ? 'Clear them all. Tap to start' : 'Tap to start');
  }
  const numberOf = () => state.level || ENDLESS + 1 + state.mode;
  function begin(next, number) {
    state = next;
    waiting = false;
    aim = null;
    view.clear();
    shell.enter(number);
    refresh();
    save();
  }
  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !state.score && !state.over;
    $('meter').hidden = !state.level;
    if (state.level) { const k = L.done(state); $('meter').firstChild.style.width = `${Math.round(k * 100)}%`; $('meter').setAttribute('aria-label', `${Math.round(k * 100)} per cent done`); }
    $('pause').disabled = waiting || state.over;
    wake();
  }
  function wait(on, text = 'Taking a break. Tap to go on') {
    if (state.over) return;
    waiting = on;
    aim = pressed = null;
    shell.say(on ? text : '');
    refresh();
  }
  const save = () => shell.save({ level: numberOf() + (state.won ? 1 : 0), state: state.over ? null : { ...state, ball: null } });

  /* ---------- Playing ---------- */

  const going = () => state && !waiting && !state.over && !document.hidden && !shell.dialogOpen();
  function wake() { if (!frame && state) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    if (going()) {
      const events = [];
      L.tick(state, dt, events);
      for (const event of events) happen(event);
    }
    view.draw(state, dt, aim && !state.over ? view.aimAt(state, ...aim) : null);
    if (going() || view.busy() || (state.won && $('done').hidden)) frame = requestAnimationFrame(tick);
  }
  function happen(event) {
    if (event.type === 'stick') { Sound.drop(); refresh(); }
    if (event.type === 'burst') {
      const n = event.popped.length + event.fallen.length;
      view.burst(event);
      floater(event);
      Sound.pop(Math.min(14, n + event.chain));
      if (event.suns) Sound.whoosh();
      shell.buzz(event.fallen.length > 3 ? [15, 30, 15] : 12);
      shell.announce(`${n} balls gone. ${state.score} points.`);
      refresh();
    }
    if (event.type === 'layer') save();
    if (event.type === 'over') {
      view.shake();
      Sound.nope();
      shell.buzz(60);
      const mine = state;
      refresh();
      save();
      if (state.level) shell.say('Too close. Restart to try again');
      else setTimeout(() => { if (state === mine) shell.finish(0, { say: `${state.burst} balls burst or fell.` }); }, 900);
    }
    if (event.type === 'won') {
      const mine = state;
      Sound.win();
      shell.buzz([20, 40, 60]);
      shell.say('All clear!');
      refresh();
      save();
      setTimeout(() => { if (state === mine) shell.finish(0, { say: `All ${state.burst} balls are gone.` }); }, 2300);
    }
  }
  /** The points fly up from where the balls burst. */
  function floater({ at, points, chain }) {
    const [x, y] = view.project(at);
    const el = document.createElement('b');
    el.className = 'points';
    el.textContent = `+${points}${chain > 1 ? `  ${Math.min(5, chain)}×` : ''}`;
    el.style.left = `${Math.max(60, Math.min($('stage').clientWidth - 60, x))}px`;
    el.style.top = `${y}px`;
    $('stage').append(el);
    setTimeout(() => el.remove(), 1000);
  }
  function shoot(d) {
    if (!going() || !L.shoot(state, d)) return;
    view.slide();
    Sound.pick();
    wake();
  }
  function swap() {
    if (!going() || !L.swap(state)) return;
    view.slide();
    Sound.turn();
    shell.announce(`Now ${PALETTE[state.now].name}, next ${PALETTE[state.next].name}.`);
    wake();
  }

  /* ---------- Input ---------- */

  let pressed = null; // 'aim' or 'hand'
  const spot = (e) => { const b = $('canvas').getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function onHand([x, y]) { const [a, b] = view.project(L.SHOOTER); const [c] = view.project([L.SHOOTER[0] + 1, L.SHOOTER[1], L.SHOOTER[2]]); const u = c - a; return y > b - u * 0.75 && x > a - u * 1.7 && x < a + u * 0.8; }
  $('stage').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !state || state.over) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    const p = spot(e);
    pressed = onHand(p) ? 'hand' : 'aim';
    $('stage').setPointerCapture(e.pointerId);
    if (pressed === 'aim') aim = p;
  });
  $('stage').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !going() || (e.pointerType !== 'mouse' && !pressed)) return;
    const p = spot(e);
    if (pressed === 'hand') { if (onHand(p)) return; pressed = 'aim'; }
    aim = onHand(p) ? null : p;
  });
  $('stage').addEventListener('pointerup', (e) => {
    const was = pressed;
    pressed = null;
    if (!e.isPrimary || !was) return;
    if (was === 'hand') { swap(); return; }
    const p = spot(e);
    if (e.pointerType !== 'mouse') aim = null;
    if (!onHand(p)) shoot(view.aimAt(state, ...p));
  });
  $('stage').addEventListener('pointercancel', () => { pressed = aim = null; });

  // The keyboard moves the place one aims at over the picture.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    const turn = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (!turn && ![' ', 'enter', 's', 'p'].includes(key)) return;
    if (key === 'enter' && e.target.closest('button, a')) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    const { clientWidth: w, clientHeight: h } = $('stage');
    aim = aim || [w / 2, h * 0.45];
    if (turn) aim = [Math.max(0, Math.min(w, aim[0] + turn[0] * (e.shiftKey ? 4 : 14))), Math.max(0, Math.min(h * 0.85, aim[1] + turn[1] * (e.shiftKey ? 4 : 14)))];
    else if (key === 'p') wait(true);
    else if (e.repeat) return;
    else if (key === 's') swap();
    else shoot(view.aimAt(state, ...aim));
  });

  $('restart').addEventListener('click', () => { Sound.drop(); open(numberOf()); wait(false); });
  $('pause').addEventListener('click', () => wait(true));
  $('swap').addEventListener('click', swap);
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { rest(); wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); save(); } else wake(); });
  window.addEventListener('pagehide', save);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', wake);

  shell.applySettings();
  const { saved } = shell;
  const layout = () => { view.layout(); wake(); };
  view.layout();
  view.setSymbols(shell.progress.settings.symbols);
  if (saved && saved.state && 'level' in saved.state) { begin(saved.state, saved.level); wait(true); } else open(saved ? saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('stage'));
})();
