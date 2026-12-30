/* Game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null; // what createLevel() returned
  let state = null; // changes many times a second
  let waiting = true; // standing still until the player taps
  let hinted = -1;
  let hints = 0;
  let slowed = false; // whether slow trains were used in this try
  let spare = 0;
  let cursor = -1;

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'night-train-v1',
    unit: ['train', 'trains'],
    done: 'Brought home',
    higher: true,
    settings: { slow: false },
    onLevel: (number) => startLevel(number),
    onSettings: (settings) => view.setSymbols(settings.symbols),
  });
  const slow = () => shell.progress.settings.slow;
  const nameOf = (color) => view.PALETTE[color].name;

  function startLevel(number) {
    level = L.createLevel(number);
    shell.enter(number);
    shell.save({ level: number });
    fresh();
    relayout();
  }

  function fresh() {
    state = L.copy(level.fresh);
    hinted = -1;
    hints = 0;
    slowed = false;
    spare = 0;
    cursor = -1;
    view.setLevel(level, state);
    shell.setMoves(0);
    $('restart').disabled = true;
    wait(true, level.number === 1 ? 'Tap the round points to turn them. Tap to start.' : `${level.order.length} trains tonight. Tap to start.`);
  }

  function wait(on, text = 'Taking a break. Tap to go on.') {
    waiting = on;
    $('pause').disabled = on || state.over;
    shell.say(on ? text : '');
    view.wake();
  }

  const relayout = () => view.layout($('stage').getBoundingClientRect());

  /* ---------- Playing ---------- */

  /** Called before every picture. Returns whether trains are moving. */
  function frame(dt) {
    if (!state || waiting || hinted >= 0 || state.over || document.hidden || shell.dialogOpen()) return false;
    if (slow()) slowed = true;
    spare += slow() ? dt / 2 : dt;
    const events = [];
    while (spare >= L.STEP) {
      spare -= L.STEP;
      L.step(level, state, events);
    }
    for (const event of events) happen(event);
    return !state.over;
  }

  function happen({ type, cell, c }) {
    if (type === 'leave') {
      const color = level.order[state.sent - 1];
      Sound.toot();
      $('restart').disabled = false;
      shell.announce(`A ${nameOf(color)} train leaves.`);
    } else if (type === 'home') {
      view.arrive(cell, c, true);
      Sound.merge(2 + (state.home % 12));
      shell.buzz(14);
      shell.setMoves(state.home);
      shell.say('');
    } else if (type === 'wrong') {
      view.arrive(cell, c, false);
      Sound.nope();
      shell.buzz(60);
      const left = L.LIVES - state.wrong;
      shell.say(left ? `The ${nameOf(c)} train is lost. ${left === 1 ? 'One more and the line closes' : 'Two more and the line closes'}` : '');
    } else if (type === 'closed') {
      $('pause').disabled = true;
      shell.say('Three lost trains, the line is closed. Try again?');
      shell.announce('Three lost trains, the line is closed. Restart to try again.');
    } else if (type === 'all') finish();
  }

  function finish() {
    $('pause').disabled = true;
    shell.save({ level: level.number + 1 });
    const total = level.order.length;
    const lost = total - state.home;
    if (!lost) view.celebrate();
    Sound.whistle();
    shell.buzz([20, 40, 60]);
    const notes = [hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '', slowed ? 'slow trains' : ''].filter(Boolean).join(' and ');
    const mine = state;
    setTimeout(() => {
      if (state !== mine) return;
      shell.finish(total, { note: notes, say: lost ? `${lost === 1 ? 'One train' : 'Two trains'} of ${total} got lost.` : 'Not a single one got lost!' });
    }, 1300);
  }

  function flip(cell) {
    if (state.over) return;
    if (hinted >= 0) stopHint();
    if (!L.flip(state, cell)) { Sound.nope(); shell.say('A train is on these points'); return; }
    view.turn(cell);
    Sound.turn();
    shell.buzz(8);
    shell.say('');
    view.wake();
  }

  function stopHint() {
    hinted = -1;
    view.setMarked(-1);
    shell.say('');
  }

  /** The first press stops time and shows the points to turn, the second one turns them. */
  function hint() {
    if (state.over) return;
    if (hinted >= 0) { const cell = hinted; stopHint(); flip(cell); return; }
    if (waiting) wait(false);
    const next = L.wrongPoints(level, state).find(({ cell }) => !L.isBusy(state, cell));
    if (!next) { shell.say('All points are fine for now'); return; }
    hints++;
    hinted = next.cell;
    view.setMarked(hinted);
    shell.say('Press Hint again to turn these points');
  }

  /* ---------- Input ---------- */

  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || state.over) return;
    const [x, y] = view.toLand(e.clientX, e.clientY);
    let best = -1;
    let near = 0.85;
    for (const cell of level.splits) {
      const d = Math.hypot(x - (cell % L.COLS) - 0.5, y - Math.floor(cell / L.COLS) - 0.5);
      if (d < near) { near = d; best = cell; }
    }
    view.setCursor(-1);
    if (waiting) wait(false); // the same tap may already turn points
    if (best >= 0) flip(best); else if (hinted >= 0) stopHint();
    view.wake();
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    const step = { arrowleft: -1, arrowup: -1, arrowright: 1, arrowdown: 1 }[key];
    if (step) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      const at = level.splits.indexOf(cursor);
      cursor = level.splits[(at + step + level.splits.length + (at < 0 && step < 0 ? 1 : 0)) % level.splits.length];
      view.setCursor(cursor);
      shell.announce(`Points at row ${Math.floor(cursor / L.COLS) + 1}, column ${(cursor % L.COLS) + 1}`);
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      if (waiting) wait(false); else if (cursor >= 0) flip(cursor);
    } else if (key === 'p') wait(!waiting);
    else if (key === 'h') hint();
  });

  $('restart').addEventListener('click', () => { Sound.drop(); fresh(); });
  $('pause').addEventListener('click', () => { if (hinted >= 0) stopHint(); wait(true); });
  $('hint').addEventListener('click', hint);
  const rest = () => { if (state && !state.over && !waiting && hinted < 0) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
  new ResizeObserver(() => { if (level) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (level) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  const { saved } = shell;
  startLevel(saved ? saved.level : shell.progress.unlocked);
  view.readTheme();
  shell.applySettings();
})();
