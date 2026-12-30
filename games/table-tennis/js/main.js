/* Game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let state = null;
  let waiting = false; // standing still until the player taps
  let batX = 0;
  let lift = 0; // how fast the bat moves up
  let spare = 0;
  const keys = new Set();

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'table-tennis-v1',
    unit: ['point', 'points'],
    names: L.RIVALS.map((r) => r.name),
    done: 'Won by',
    higher: true,
    onLevel: (number) => begin(L.newMatch(number - 1)),
  });

  function begin(next, resumed) {
    state = next;
    batX = state.bats[0];
    spare = 0;
    waiting = false;
    shell.enter(state.rival + 1);
    view.setMatch(state);
    relayout();
    refresh();
    save();
    if (resumed) wait(true); else invite();
  }

  function refresh() {
    shell.setMoves(Math.max(0, state.points[0] - state.points[1]));
    tell();
    $('restart').disabled = !state.points.some(Boolean);
    $('pause').disabled = waiting || state.over;
  }

  /** The line above the table: always the score, sometimes a message. */
  function tell(text = '') {
    shell.say(`${state.points[0]}–${state.points[1]}${text ? `  ${text}` : ''}`);
  }
  const mine = () => state.server === 0 && !state.ball && state.pause === 0 && !state.over;
  const invite = () => { if (mine()) tell('You serve. Slide, then let go'); };

  function wait(on) {
    if (state.over) return;
    waiting = on;
    refresh();
    if (on) tell('Taking a break. Tap to go on.'); else invite();
    view.wake();
  }

  /** Only complete rallies are kept, so nobody returns to a ball in the air. */
  const save = () => shell.save({ level: state.rival + 1, state: state.over ? null : { ...state, ball: null, pause: state.server ? -1.2 : 0, bats: [0, 0], swing: [0, 0], goal: 0 } });
  const relayout = () => view.layout($('stage').getBoundingClientRect());

  /* ---------- Playing ---------- */

  /** Called before every picture. Returns whether something is moving. */
  function frame(dt) {
    if (!state || waiting || state.over || document.hidden || shell.dialogOpen()) return false;
    if (keys.has('arrowleft')) batX -= dt * 7;
    if (keys.has('arrowright')) batX += dt * 7;
    batX = Math.max(-L.HALF - 0.6, Math.min(L.HALF + 0.6, batX));
    if (keys.has('arrowup')) lift = 14;
    spare += dt;
    const events = [];
    const steps = Math.floor(spare / L.STEP);
    const from = state.bats[0];
    for (let i = 1; i <= steps; i++) L.step(state, from + ((batX - from) * i) / steps, lift, events); // glides to the finger
    spare -= steps * L.STEP;
    lift *= Math.max(0, 1 - dt * 9);
    for (const event of events) happen(event);
    return !state.over;
  }

  function happen(event) {
    view.show(event);
    if (event.type === 'hit') { Sound.flip(); if (event.smash) Sound.whoosh(); if (!event.side) shell.buzz(event.smash ? 25 : 10); }
    if (event.type === 'bounce') Sound.tick();
    if (event.type === 'yours') invite();
    if (event.type === 'point') {
      if (event.side) Sound.drop(); else Sound.merge(7);
      refresh();
      save();
      shell.announce(`${state.points[0]} to ${state.points[1]}. ${state.server ? L.RIVALS[state.rival].name : 'You'} to serve.`);
    }
    if (event.type === 'over') over();
  }

  function over() {
    const { name } = L.RIVALS[state.rival];
    refresh();
    save();
    const played = state;
    if (state.winner) {
      Sound.nope();
      tell(`The ${name.toLowerCase()} wins. Restart to try again`);
      return;
    }
    Sound.win();
    shell.buzz([20, 40, 60]);
    setTimeout(() => {
      if (state === played) shell.finish(0, { say: `${state.points[0]}–${state.points[1]} against the ${name.toLowerCase()}. The longest rally had ${state.longest} strokes.` });
    }, 1200);
  }

  function serve() {
    if (!mine() || waiting) return;
    L.serve(state, lift > 5 ? 1.25 : 1);
    happen({ type: 'hit', side: 0 });
    tell();
    $('pause').disabled = false;
    view.wake();
  }

  /* ---------- Input ---------- */

  let finger = null; // { id, x, bat, y, at }
  const hover = { y: 0, at: 0 }; // the mouse, when no button is down
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over || e.target.closest('button, a') || finger) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    // A finger pushes the bat along from where it is; a mouse simply points.
    finger = { id: e.pointerId, x: e.clientX, bat: batX, y: e.clientY, at: performance.now() };
    if (e.pointerType === 'mouse') batX = view.toTable(e.clientX);
    view.wake();
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { if (!e.target.closest || !e.target.closest('button, a')) batX = view.toTable(e.clientX); }
    else if (finger && finger.id === e.pointerId) batX = finger.bat + ((e.clientX - finger.x) / view.unit()) * 1.25;
    else return;
    const now = performance.now();
    const last = finger || hover;
    const dt = Math.max(4, now - last.at) / 1000;
    const up = (last.y - e.clientY) / view.unit() / dt;
    if (up > lift) lift = Math.min(22, lift * 0.4 + up * 0.6);
    last.y = e.clientY;
    last.at = now;
    view.wake();
  });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
      if (!finger || finger.id !== e.pointerId) return;
      finger = null;
      if (type === 'pointerup') serve();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) {
      e.preventDefault();
      if (waiting) { wait(false); return; }
      if (key === ' ') serve(); else keys.add(key);
      view.wake();
    } else if (key === 'p') wait(!waiting);
  });
  document.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  $('restart').addEventListener('click', () => { Sound.drop(); begin(L.newMatch(state.rival)); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
  new ResizeObserver(() => { if (state) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (state) relayout(); });

  shell.applySettings();
  const { saved } = shell;
  if (saved && saved.state && saved.state.points.some(Boolean)) begin(saved.state, true);
  else begin(L.newMatch(saved ? saved.level - 1 : 0));
})();
