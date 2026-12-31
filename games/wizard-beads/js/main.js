/* Game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const KEEP = 25; // swaps that can be taken back after closing the game

  let level = null; // what createLevel() returned
  let state = null; // changes many times a second
  let history = []; // the garden just before every swap
  let waiting = false; // standing still until the player touches the garden
  let hinted = null;
  let wanted = false; // a hint was asked for while things were still moving
  let spare = 0; // time not yet played
  let ended = false;

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'wizard-beads-v1',
    unit: ['swap', 'swaps'],
    done: 'Dragon set free with',
    settings: { calm: false },
    onLevel: (number) => startLevel(number),
    onSettings: (settings) => { view.setSymbols(settings.symbols); },
  });
  const calm = () => shell.progress.settings.calm;
  const nameOf = (color) => view.PALETTE[color].name;

  function startLevel(number, saved) {
    level = L.createLevel(number);
    history = saved ? saved.history : [];
    shell.enter(number);
    view.setLevel(level);
    relayout();
    show(saved ? saved.state : L.copy(level.start));
    wait(!!saved);
    if (!saved && number === 1) shell.say('Tap a bead to swap it with yours');
    if (!saved && number === 4) shell.say('Pop a bead with a sign on it for a surprise');
  }

  function show(next) {
    view.stopCast();
    state = next;
    ended = state.won;
    hinted = null;
    wanted = false;
    spare = 0;
    view.setState(state);
    refresh();
  }

  function refresh() {
    shell.setMoves(state.swaps);
    $('undo').disabled = !history.length;
    $('restart').disabled = !state.swaps;
  }

  /** Lets the garden stand still until the player is ready. */
  function wait(on) {
    if (waiting === on) return;
    waiting = on;
    view.setSleeping(on);
    shell.say(on && !state.lost ? 'Taking a break. Tap to go on.' : '');
  }

  function save() {
    if (!state || ended) return;
    shell.save({ level: level.number, state, history: history.slice(-KEEP) });
  }

  const relayout = () => view.layout($('stage').getBoundingClientRect());

  /* ---------- Playing ---------- */

  /** Called before every picture. Returns whether something is still going on. */
  function frame(dt) {
    if (view && view.casting) return true; // time stands still while the beads fly
    if (!state || waiting || hinted || ended || state.lost || document.hidden || shell.dialogOpen()) return false;
    spare += dt;
    const events = [];
    while (spare >= L.STEP) {
      spare -= L.STEP;
      L.step(level, state, events, calm());
    }
    for (const event of events) happen(event);
    if (wanted && L.settled(state)) showHint();
    return !state.lost;
  }

  function happen(event) {
    if (event.type === 'painted') { view.glitter(event.places); shell.announce(`Leftover beads changed colour. You hold ${nameOf(state.hold)}.`); }
    if (event.type === 'click') Sound.turn();
    if (event.type === 'pop') {
      view.pop(event);
      Sound.pop(event.balls.length + event.chain);
      if (event.chain > 1) Sound.merge(event.chain * 2 + 3);
      shell.buzz(event.chain > 1 ? [15, 30, 20] : 12);
      if (level.number === 1 && state.swaps < 4) shell.say('Three alike pop. Set the dragon free!');
      shell.announce(`${event.balls.length} popped${event.chain > 1 ? `, ${event.chain} in a row` : ''}. ${state.b.length - 1} left.`);
    }
    if (event.type === 'won') win(); // the pop above has just drawn the last beads
    if (event.type === 'lost') {
      Sound.nope();
      shell.buzz(60);
      shell.say('Crash! Undo or restart to save it.');
      shell.announce('The dragon reached the tower. Undo or restart.');
      save();
    }
  }

  function win() {
    ended = true;
    shell.save({ level: level.number + 1 });
    refresh();
    view.setAim(null);
    const [a, b] = [...new Set(level.start.b.slice(1).map((ball) => ball.c))];
    view.release([a, b ?? a]);
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    // Let the dragon spread its wings before the result covers part of the garden.
    setTimeout(() => {
      if (level === mine && ended) shell.finish(level.target, { note: calm() ? 'all the time in the world' : '' });
    }, 2300);
  }

  function swap(i) {
    if (ended || state.lost || state.coming || i < 1 || view.casting) return;
    const bead = state.b[i];
    if (bead.c === state.hold) { Sound.nope(); shell.say(`You already hold ${nameOf(state.hold)}`); return; }
    if (bead.s < 0.4) return;
    hinted = null;
    wanted = false;
    wait(false);
    view.setAim(null);
    Sound.whoosh();
    shell.say('');
    const mine = state;
    view.cast(bead, () => { if (state === mine) land(state.b.indexOf(bead)); });
  }
  /** The beads have changed places. */
  function land(i) {
    const bead = state.b[i];
    const before = L.copy(state);
    const events = [];
    const [x, y] = L.at(level.path, bead.s);
    if (!L.swap(level, state, i, events)) return;
    history.push(before);
    if (history.length > 200) history.shift();
    view.strike(x, y);
    Sound.drop();
    shell.announce(`You hold ${nameOf(state.hold)}.`);
    for (const event of events) happen(event);
    refresh();
    save();
  }

  /** Back to just before the last swap. The garden waits, so there is time to think. */
  function undo() {
    if (ended || !history.length) return;
    show(history.pop());
    Sound.drop();
    wait(true);
    shell.say('Back before that swap. Go on when ready.');
    save();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (ended || !state.swaps) return;
    history.push(L.copy(state));
    show(L.copy(level.start));
    Sound.drop();
    wait(false);
    save();
  }

  /** The first press stops time and shows a bead, the second one swaps it. */
  function hint() {
    if (ended || state.lost) return;
    if (hinted) { swap(state.b.indexOf(hinted)); return; }
    wait(false);
    if (L.settled(state)) showHint(); else wanted = true;
  }

  function showHint() {
    wanted = false;
    if (ended || state.lost) return;
    const i = L.bestSwap(level, state);
    if (i < 1) return;
    hinted = state.b[i];
    view.setAim({ bead: hinted, hint: true });
    shell.say('Press Hint again to swap this one');
    shell.announce(`Hint: the ${nameOf(hinted.c)} bead, number ${i} from the head. Time stands still. Press Hint again to swap it.`);
  }

  /* ---------- Input ---------- */

  let chosen = null; // the bead under the finger or picked with the arrows

  function choose(bead) {
    if (hinted) { hinted = null; shell.say(''); }
    chosen = bead;
    view.setAim(bead ? { bead } : null);
  }

  function chooseAt(e) {
    const [x, y] = view.toGarden(e.clientX, e.clientY);
    const i = L.beadAt(level, state, x, y, e.pointerType === 'mouse' ? 0.8 : 1.1);
    choose(i > 0 ? state.b[i] : null);
  }

  let pressed = null; // 'bead' or 'wake'
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || ended || state.lost) return;
    pressed = waiting ? 'wake' : 'bead';
    $('board').setPointerCapture(e.pointerId);
    if (pressed === 'bead') chooseAt(e);
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || ended || state.lost || (e.pointerType !== 'mouse' && !pressed) || pressed === 'wake') return;
    if (hinted && !pressed) return; // leave a hint on screen until the player acts
    chooseAt(e);
  });
  $('board').addEventListener('pointerup', (e) => {
    const was = pressed;
    pressed = null;
    if (!e.isPrimary || !was) return;
    if (was === 'wake') { wait(false); view.wake(); return; }
    const i = state.b.indexOf(chosen);
    choose(null);
    if (i > 0) swap(i);
  });
  $('board').addEventListener('pointercancel', () => { pressed = null; choose(null); });
  $('board').addEventListener('pointerleave', () => { if (!pressed && !hinted) choose(null); });

  /** Moves the choice along the dragon: right is towards its head. */
  function walk(step) {
    const last = state.b.findLastIndex((bead) => bead.c !== L.HEAD && bead.s >= 0.4);
    if (last < 1) return;
    const now = state.b.indexOf(chosen);
    const i = now < 1 ? 1 : Math.max(1, Math.min(last, now + step));
    choose(state.b[i]);
    shell.announce(`${nameOf(chosen.c)}, ${i} from the head`);
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || ended) return;
    const key = e.key.toLowerCase();
    if (key === 'arrowleft' || key === 'arrowright') {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      wait(false);
      walk(key === 'arrowleft' ? 1 : -1);
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      const i = state.b.indexOf(hinted || chosen);
      swap(i);
      chosen = state.b[i + 1] || null; // the arrows go on from here
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { if (state && !ended && !waiting && !state.lost) wait(true); });
  new ResizeObserver(() => { if (level) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (level) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || ended) return;
    save();
    if (!state.lost && !hinted) wait(true);
  });
  window.addEventListener('pagehide', save);

  view.readTheme();
  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.state) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
