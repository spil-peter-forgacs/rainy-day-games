/* Game loop and input. The drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const NAMES = window.FLIGHT_NAMES;
  const $ = (id) => document.getElementById(id);

  let level = null;
  let state = null;
  let begun = false; // the flight starts with the first touch
  let waiting = false;
  let spare = 0;
  let after = 0; // seconds since the end
  let last = 0;
  let frame = 0;
  const held = {}; // arrow keys

  const view = window.createFlightView($('canvas'), '../../', () => wake());
  const shell = window.createShell({
    store: 'umbrella-flight-v1',
    unit: ['point', 'points'],
    done: 'Landed with',
    higher: true,
    settings: { calm: false },
    onLevel: (number) => start(number),
    onSettings: () => wake(),
  });
  const { settings } = shell.progress;

  function start(number) {
    level = L.createFlight(number);
    state = L.newGame();
    begun = false;
    waiting = false;
    spare = 0;
    after = 0;
    view.clear();
    shell.enter(number);
    shell.save({ level: number });
    refresh();
    const before = number > 1 ? L.createFlight(number - 1) : null;
    const wrong = (l) => l.drops.some((d) => d.c !== 'star' && !l.right.includes(d.c));
    shell.say(number === 1 ? 'Slide left and right, catch the drops'
      : level.clouds.length && !before.clouds.length ? 'New: stay away from the thunderclouds'
        : wrong(level) && !wrong(before) ? 'New: leave the other colours alone'
          : level.gusts.length && !before.gusts.length ? 'New: the wind pushes you aside' : 'Slide to take off');
    layout();
  }

  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !begun;
    $('pause').disabled = !begun || waiting || state.over;
  }
  function wait(on) {
    if (state.over || !begun) return;
    waiting = on;
    shell.say(on ? 'Taking a break. Touch to go on.' : '');
    refresh();
    wake();
  }

  function happen(event) {
    const { drop } = event;
    if (event.type === 'right') {
      Sound.plink([523, 587, 659, 784, 880, 1047, 1175, 1319][Math.min(7, state.streak - 1)], 0.22);
      view.pop(drop.x, 0, `+${event.points}`, drop.c);
      const left = level.wanted[event.colour] - state.got[event.colour];
      shell.announce(left > 0 ? `${NAMES[drop.c]}, ${left} to go` : `${NAMES[drop.c]} done`);
    }
    if (event.type === 'star') { Sound.merge(7); view.pop(drop.x, 0, `+${event.points}`); }
    if (event.type === 'wrong') { Sound.nope(); shell.buzz(30); view.pop(drop.x, 0, event.washed ? '−1 drop' : 'Oops', drop.c); shell.announce('Wrong colour.'); }
    if (event.type === 'hit') { Sound.whoosh(); Sound.drop(); shell.buzz([30, 30, 60]); view.pop(state.x, 0, 'Ouch!'); shell.announce(`Thundercloud! ${state.hearts} hearts left.`); }
    if (event.type === 'full') { Sound.merge(6); shell.say('All drops caught! Now land safely'); }
    if (event.type === 'over') {
      const mine = state;
      if (event.won) {
        Sound.win();
        shell.buzz([20, 40, 60]);
        setTimeout(() => { if (state === mine) shell.finish(level.best, { say: `The computer got ${level.best}.` }); }, 1100);
      } else if (!state.hearts) shell.say('Blown back to the clouds. Restart to try again');
      else { const n = L.missing(level, state); shell.say(`${n} ${n === 1 ? 'drop' : 'drops'} missing. Restart to try again`); }
    }
    refresh();
  }

  function layout() {
    if (!level) return;
    const { left, top, width, height } = $('stage').getBoundingClientRect();
    view.resize({ x: left, y: top, w: width, h: height, round: 22 });
    wake();
  }

  function wake() { if (!frame && state) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    const going = begun && !waiting && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      state.aim += ((held.ArrowRight || held.d ? 1 : 0) - (held.ArrowLeft || held.a ? 1 : 0)) * 9 * dt;
      spare += settings.calm ? dt * 0.7 : dt;
      const events = [];
      while (spare >= L.STEP) { spare -= L.STEP; L.step(level, state, events); }
      events.forEach(happen);
    }
    if (state.over) after += dt;
    view.draw(level, state, { symbols: settings.symbols, dt, hud: true, after });
    if (going || view.busy || (state.over && after < 1.5)) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  function takeOff() { begun = true; Sound.whoosh(); if (level.number > 1) shell.say(''); refresh(); wake(); }

  let finger = null;
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    finger = { id: e.pointerId, x: e.clientX };
    if (!begun) takeOff(); else if (waiting) wait(false);
  });
  window.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id || waiting || state.over) return;
    state.aim += ((e.clientX - finger.x) / view.unit) * 1.35; // a bit more than the finger, so the thumb can stay low
    finger.x = e.clientX;
    if (level.number === 1 && state.t > 3) shell.say('');
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (finger && e.pointerId === finger.id) finger = null; });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    if (e.key === 'p' && !e.repeat) { wait(!waiting); return; }
    const steer = ['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key);
    if (!steer && !(e.key === ' ' && !e.target.closest('button, a'))) return;
    e.preventDefault();
    if (steer) held[e.key] = true;
    if (!begun) takeOff(); else if (waiting) wait(false);
  });
  document.addEventListener('keyup', (e) => { held[e.key] = false; });

  $('restart').addEventListener('click', () => { Sound.drop(); start(level.number); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && begun && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });

  shell.applySettings();
  start(shell.saved ? shell.saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
