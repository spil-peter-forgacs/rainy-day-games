/* Game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const KEEP = 25; // shots that can be taken back after closing the game

  let level = null; // what createLevel() returned
  let state = null; // changes many times a second
  let history = []; // the garden just before every shot
  let waiting = false; // standing still until the player touches the garden
  let hinted = null;
  let wanted = false; // a hint was asked for while things were still moving
  let angle = 0;
  let spare = 0; // time not yet played
  let ended = false;

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'cabbage-patrol-v1',
    unit: ['berry', 'berries'],
    done: 'Cabbage saved with',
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
    if (!saved && number === 1) shell.say('Drag to aim, let go to shoot');
    if (!saved && number === 4) shell.say('Pop a berry with a sign on it for a surprise');
  }

  function show(next) {
    state = next;
    ended = state.won;
    hinted = null;
    wanted = false;
    spare = 0;
    view.setState(state);
    refresh();
  }

  function refresh() {
    shell.setMoves(state.shots);
    $('undo').disabled = !history.length;
    $('restart').disabled = !state.shots;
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
    if (event.type === 'land') { Sound.drop(); shell.announce(`Now ${nameOf(state.now)}, next ${nameOf(state.next)}.`); }
    if (event.type === 'click') Sound.turn();
    if (event.type === 'pop') {
      view.pop(event);
      Sound.pop(event.balls.length + event.chain);
      if (event.chain > 1) Sound.merge(event.chain * 2 + 3);
      shell.buzz(event.chain > 1 ? [15, 30, 20] : 12);
      if (level.number === 1 && state.shots < 4) shell.say('Tap the mole to swap its two berries');
      shell.announce(`${event.balls.length} popped${event.chain > 1 ? `, ${event.chain} in a row` : ''}. ${state.b.length - 1} left.`);
    }
    if (event.type === 'won') win(); // the pop above has just drawn the last stripes
    if (event.type === 'lost') {
      Sound.nope();
      shell.buzz(60);
      shell.say('Munch. Undo or restart to save it.');
      shell.announce('The caterpillar reached the cabbage. Undo or restart.');
      save();
    }
  }

  function win() {
    ended = true;
    shell.save({ level: level.number + 1 });
    refresh();
    view.setAim(null);
    const [a, b] = [...new Set(level.start.b.slice(1).map((ball) => ball.c))];
    view.hatch([a, b]);
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    // Let the butterfly spread its wings before the result covers part of the garden.
    setTimeout(() => {
      if (level === mine && ended) shell.finish(level.target, { note: calm() ? 'all the time in the world' : '' });
    }, 2300);
  }

  function shoot(at) {
    if (ended || state.lost || state.fly || state.coming) return;
    const before = L.copy(state);
    if (!L.shoot(level, state, at)) return;
    angle = at;
    history.push(before);
    wanted = false;
    if (history.length > 200) history.shift();
    hinted = null;
    wait(false);
    view.look(at);
    view.refill();
    Sound.pick();
    shell.say('');
    refresh();
    save();
  }

  function swap() {
    if (ended || state.lost) return;
    hinted = null;
    wait(false);
    L.swap(state);
    view.refill();
    Sound.drop();
    shell.announce(`Now ${nameOf(state.now)}, next ${nameOf(state.next)}.`);
  }

  /** Back to just before the last shot. The garden waits, so there is time to think. */
  function undo() {
    if (ended || !history.length) return;
    show(history.pop());
    Sound.drop();
    wait(true);
    shell.say('Back before that shot. Go on when ready.');
    save();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (ended || !state.shots) return;
    history.push(L.copy(state));
    show(L.copy(level.start));
    Sound.drop();
    wait(false);
    save();
  }

  /** The first press stops time and shows a shot, the second one shoots it. */
  function hint() {
    if (ended || state.lost) return;
    if (hinted) { shoot(hinted.angle); return; }
    wait(false);
    if (L.settled(state)) showHint(); else wanted = true;
  }

  function showHint() {
    wanted = false;
    if (ended || state.lost) return;
    const shot = L.bestShot(level, state);
    if (!shot) return;
    if (shot.swap) { L.swap(state); view.refill(); }
    hinted = shot;
    angle = shot.angle;
    view.setAim({ angle, hint: true });
    shell.say(`${shot.swap ? 'Swapped. ' : ''}Press Hint again to shoot this`);
    shell.announce('Hint shown, time stands still. Press Hint again to shoot it.');
  }

  /* ---------- Input ---------- */

  const mole = () => level.path.mole;
  const onMole = (x, y) => Math.hypot(x - mole().x, y - mole().y) < 1.15;

  function aimAt(e) {
    const [x, y] = view.toGarden(e.clientX, e.clientY);
    if (onMole(x, y)) { view.setAim(null); return null; }
    if (hinted) { hinted = null; shell.say(''); }
    angle = Math.atan2(x - mole().x, mole().y - y);
    view.setAim({ angle });
    return angle;
  }

  let pressed = null; // 'aim', 'mole' or 'wake'
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || ended || state.lost) return;
    const [x, y] = view.toGarden(e.clientX, e.clientY);
    pressed = waiting ? 'wake' : onMole(x, y) ? 'mole' : 'aim';
    $('board').setPointerCapture(e.pointerId);
    if (pressed === 'aim') aimAt(e);
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || ended || state.lost || (e.pointerType !== 'mouse' && !pressed)) return;
    if (pressed === 'mole' || pressed === 'wake') { // dragging away starts aiming
      const [x, y] = view.toGarden(e.clientX, e.clientY);
      if (onMole(x, y) || (pressed === 'wake' && Math.hypot(e.movementX, e.movementY) < 3)) return;
      pressed = 'aim';
      wait(false);
    }
    if (hinted && !pressed) return; // leave a hint on screen until the player acts
    aimAt(e);
  });
  $('board').addEventListener('pointerup', (e) => {
    const was = pressed;
    pressed = null;
    if (!e.isPrimary || !was) return;
    if (was === 'wake') { wait(false); view.wake(); return; }
    if (was === 'mole') { swap(); return; }
    const at = aimAt(e);
    if (e.pointerType !== 'mouse') view.setAim(null);
    if (at !== null) shoot(at);
  });
  $('board').addEventListener('pointercancel', () => { pressed = null; view.setAim(null); });
  $('board').addEventListener('pointerleave', () => { if (!pressed && !hinted) view.setAim(null); });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || ended) return;
    const key = e.key.toLowerCase();
    if (key === 'arrowleft' || key === 'arrowright') {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      hinted = null;
      wait(false);
      angle += (key === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 0.015 : 0.07);
      view.setAim({ angle });
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      shoot(angle);
    } else if (key === 's') swap();
    else if (key === 'u') undo();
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
