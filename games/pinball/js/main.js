/* Game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const FULL = 0.9; // seconds to pull the plunger all the way

  let table = null;
  let state = null; // changes many times a second
  let waiting = false; // standing still until the player taps
  let pulled = -1; // seconds the plunger has been pulled, -1 when it is not
  let spare = 0;
  let lastWall = 0;
  const fingers = new Map(); // pointer -> flipper it holds up

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'pinball-v1',
    unit: ['point', 'points'],
    names: L.TABLES.map((t) => t.name),
    done: 'You scored',
    higher: true,
    settings: { slow: false },
    onLevel: (number) => startTable(number),
  });

  function startTable(number, saved) {
    table = L.makeTable(number - 1);
    shell.enter(number);
    begin(saved || L.newGame(table));
    relayout();
    if (saved) wait(true);
  }

  function begin(next) {
    state = next;
    waiting = false;
    pulled = -1;
    spare = 0;
    fingers.clear();
    view.setTable(table, state);
    shell.setMoves(state.score);
    refresh();
    invite();
    save();
  }

  function refresh() {
    $('restart').disabled = !state.score && state.ball === 1;
    $('pause').disabled = waiting || state.over;
    $('nudge').disabled = state.over;
  }

  const invite = () => shell.say(L.isWaiting(state) && !state.over ? 'Hold anywhere, let go to launch' : '');

  function wait(on) {
    if (state.over) return;
    waiting = on;
    release();
    shell.say(on ? 'Taking a break. Tap to go on.' : '');
    if (!on) invite();
    refresh();
    view.wake();
  }

  const save = () => shell.save({ level: table.index + 1, state: state.over ? null : state });
  const relayout = () => view.layout($('stage').getBoundingClientRect());

  /* ---------- Playing ---------- */

  /** Called before every picture. Returns whether something is moving. */
  function frame(dt) {
    if (!state || waiting || state.over || document.hidden || shell.dialogOpen()) return false;
    if (pulled >= 0) { pulled = Math.min(FULL, pulled + dt); view.setPull(pulled / FULL); }
    spare += shell.progress.settings.slow ? dt * 0.72 : dt;
    const events = [];
    const score = state.score;
    while (spare >= L.STEP) {
      spare -= L.STEP;
      L.step(table, state, events);
    }
    for (const event of events) happen(event);
    if (state.score !== score) shell.setMoves(state.score);
    return !state.over;
  }

  function happen(event) {
    view.show(event);
    switch (event.type) {
      case 'bumper': Sound.pop(2); shell.buzz(8); break;
      case 'sling': Sound.drop(); shell.buzz(6); break;
      case 'target': Sound.turn(); break;
      case 'flower': Sound.merge(6); shell.buzz(12); break;
      case 'lane': Sound.merge(3); break;
      case 'times': Sound.merge(9); break;
      case 'hole': Sound.pour(0.7, 0.9, 0.2); shell.buzz(20); break;
      case 'out': Sound.cork(); break;
      case 'watered': case 'extra': case 'multi': Sound.win(); shell.buzz([15, 30, 15]); break;
      case 'wall': if (performance.now() - lastWall > 90) Sound.tick(); lastWall = performance.now(); break;
      case 'saved': Sound.pick(); invite(); break;
      case 'lost': Sound.nope(); shell.buzz(50); break;
      case 'over': finish(); break;
      default:
    }
    if (event.type === 'extra') shell.announce('Extra ball');
    if (event.type === 'multi') shell.announce('Multiball');
    if (event.type === 'lost' && !state.over) { invite(); shell.announce(`Ball ${state.ball}. ${state.score} points.`); refresh(); save(); }
  }

  function finish() {
    release();
    refresh();
    save();
    const mine = state;
    setTimeout(() => { if (state === mine) shell.finish(0, { say: state.rounds ? `All flowers were watered ${times(state.rounds)}.` : 'Hit all three targets to water the flowers.' }); }, 900);
  }
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

  /* ---------- Input ---------- */

  function lift(k, on) {
    if (on && !state.flips[k].on) { Sound.flip(); shell.buzz(5); }
    L.setFlip(state, k, on);
    view.wake();
  }

  function release() {
    fingers.clear();
    pulled = -1;
    view.setPull(0);
    if (state) for (const k of [0, 1]) L.setFlip(state, k, false);
  }

  function letGo() {
    if (pulled < 0) return;
    const power = Math.max(0.12, pulled / FULL);
    pulled = -1;
    view.setPull(0);
    if (!L.isWaiting(state)) return;
    L.launch(state, power);
    Sound.whoosh();
    shell.buzz(15);
    shell.say('');
    refresh();
  }

  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    if (L.isWaiting(state) && state.balls.length === 1) { pulled = 0; fingers.set(e.pointerId, -1); view.wake(); return; }
    const k = e.clientX < view.middle() ? 0 : 1;
    fingers.set(e.pointerId, k);
    lift(k, true);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
      const k = fingers.get(e.pointerId);
      if (k === undefined) return;
      fingers.delete(e.pointerId);
      if (k < 0) letGo(); else if (![...fingers.values()].includes(k)) lift(k, false);
    });
  }

  const KEYS = { arrowleft: 0, z: 0, arrowright: 1, m: 1 };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    const plunger = key === 'arrowdown' || (key === ' ' && !e.target.closest('button, a'));
    if (key in KEYS || plunger || key === 'arrowup') e.preventDefault();
    if (e.repeat) return;
    if (waiting && (key in KEYS || plunger)) { wait(false); return; }
    if (key in KEYS) lift(KEYS[key], true);
    else if (plunger && L.isWaiting(state)) { pulled = 0; view.wake(); }
    else if (key === 'arrowup') nudge();
    else if (key === 'p') wait(!waiting);
  });
  document.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (key in KEYS) lift(KEYS[key], false);
    else if (key === 'arrowdown' || key === ' ') letGo();
  });

  function nudge() {
    if (waiting || state.over) return;
    L.nudge(state, Math.random() < 0.5 ? -1 : 1);
    view.shake();
    Sound.turn();
    shell.buzz(25);
  }

  $('restart').addEventListener('click', () => { Sound.drop(); begin(L.newGame(table)); });
  $('nudge').addEventListener('click', nudge);
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); save(); } });
  window.addEventListener('pagehide', save);
  new ResizeObserver(() => { if (table) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (table) relayout(); });

  shell.applySettings();
  const { saved } = shell;
  startTable(saved ? saved.level : 1, saved && saved.state);
})();
