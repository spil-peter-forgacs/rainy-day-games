/* Aiming, game loop and input. The drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const view = window.createView($('canvas'), $('stage'));
  const PULL = 5; // so many units back is the hardest hit

  let level = null;
  let state = null;
  let aim = null; // { angle, power, path, hint, keys }
  let hints = 0;
  let map = null; // ways to the cup, for the hint
  let spare = 0;
  let [clock, last, frame] = [0, 0, 0];

  const shell = window.createShell({
    store: 'garden-golf-v1',
    unit: ['hit', 'hits'],
    done: 'In the cup with',
    onLevel: (number) => start(number),
  });

  function start(number, saved) {
    level = L.createLevel(number);
    state = Object.assign(L.newGame(level), saved);
    hints = (saved && saved.hints) || 0;
    aim = null;
    map = null;
    spare = 0;
    shell.enter(number);
    view.setLevel(level);
    shell.say(state.hits ? '' : number === 1 ? 'Pull back anywhere, then let go' : `${level.name}: par ${level.par}`);
    refresh();
  }
  function refresh() {
    shell.setMoves(state.hits);
    $('restart').disabled = !state.hits;
    $('hint').disabled = state.rolling || state.over;
    if (!state.over && !state.rolling) shell.save({ level: level.number, x: state.x, y: state.y, hits: state.hits, hints });
    wake();
  }

  /** The first bit of the way, up to where something is touched. */
  function pathOf(angle, power) {
    const s = { ...state };
    const events = [];
    const path = [[s.x, s.y]];
    L.shoot(s, angle, power);
    for (let i = 1; i < 130 && s.rolling && !events.length; i++) { L.step(level, s, events); if (i % 13 === 0) path.push([s.x, s.y]); }
    return path;
  }
  function setAim(angle, power, more = {}) { aim = { angle, power, path: pathOf(angle, power), ...more }; wake(); }

  function hit() {
    const { angle, power } = aim;
    aim = null;
    L.shoot(state, angle, power);
    Sound.pick();
    Sound.plink(300 + power * 260, 0.12);
    shell.buzz(10 + power * 20);
    shell.say('');
    refresh();
  }

  function happen(event) {
    if (event.type === 'wall' || event.type === 'sail') { if (event.speed > 0.8) { Sound.tick(); view.ring(state.x, state.y, 'rgba(255,255,255,.9)'); } }
    if (event.type === 'mushroom') { Sound.pop(4); shell.buzz(12); view.ring(state.x, state.y, '#ff86bf'); }
    if (event.type === 'mole') { Sound.whoosh(); view.ring(event.x, event.y, '#7a5233'); }
    if (event.type === 'splash') { Sound.pour(0.5, 0.2, 0.8); shell.buzz([30, 30, 30]); view.ring(event.x, event.y, '#ffffff'); shell.say('Splash! One extra hit'); shell.announce(`Splash, back again. ${state.hits} hits.`); refresh(); }
    if (event.type === 'still') { shell.announce(`${state.hits} ${state.hits === 1 ? 'hit' : 'hits'}. The ball lies ${Math.hypot(level.cup[0] - state.x, level.cup[1] - state.y).toFixed(0)} metres from the cup.`); refresh(); }
    if (event.type === 'in') {
      const mine = state;
      const under = level.par - state.hits;
      Sound.win();
      shell.buzz([20, 40, 60]);
      view.ring(...level.cup, '#ffd034');
      view.ring(...level.cup, '#d6336c');
      shell.save({ level: level.number + 1 });
      refresh();
      const say = state.hits === 1 ? 'A hole in one!' : under > 0 ? `${under} under par!` : under === 0 ? `Just par ${level.par}.` : `Par is ${level.par}.`;
      setTimeout(() => { if (state === mine) shell.finish(level.par, { say, note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '' }); }, 1000);
    }
  }

  /** The first press shows a good shot, the second one plays it. */
  function hint() {
    if (state.rolling || state.over) return;
    if (aim && aim.hint && !level.lively) { hit(); return; }
    shell.say('Looking for a good shot…');
    const mine = state;
    setTimeout(() => {
      if (state !== mine || state.rolling) return;
      map = map || L.distances(level);
      const shot = L.best(level, state, map);
      hints++;
      setAim(shot.angle, shot.power, { hint: true });
      if (level.lively) { hit(); shell.say('This one was from the computer'); return; } // sails and gates don't wait
      shell.say('Press Hint again to play this');
      shell.announce('Hint: a good shot is shown. Press Hint again to play it.');
      refresh();
    }, 40);
  }

  /* ---------- Loop ---------- */

  function wake() { if (!frame && level) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    const resting = document.hidden || shell.dialogOpen();
    if (!resting) {
      const events = [];
      if (state.rolling || !reduced.matches) for (spare += dt; spare >= L.STEP; spare -= L.STEP) L.step(level, state, events);
      events.forEach(happen);
    }
    view.draw(state, { aim, clock, dt, cursor: aim && aim.keys });
    if (!resting && (state.rolling || view.busy || (!reduced.matches && !state.over))) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  let pull = null; // { id, x, y }
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.rolling || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    pull = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.id || state.rolling || state.over) return;
    const [dx, dy] = view.back(pull.x - e.clientX, pull.y - e.clientY);
    const far = Math.hypot(dx, dy) - 0.35;
    if (far <= 0) { if (aim) { aim = null; wake(); } return; } // back at the start: no shot
    const power = Math.min(1, far / PULL);
    if (!aim || Math.floor(aim.power * 10) !== Math.floor(power * 10)) Sound.tick();
    setAim(Math.atan2(dy, dx), Math.max(0.03, power));
  });
  window.addEventListener('pointerup', (e) => { if (!pull || e.pointerId !== pull.id) return; pull = null; if (aim && !aim.hint && !state.rolling) hit(); });
  window.addEventListener('pointercancel', (e) => { if (!pull || e.pointerId !== pull.id) return; pull = null; aim = null; wake(); });

  // Left and right turn the shot, up and down make it harder or softer, Enter plays it.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.rolling || state.over) return;
    if (e.key === 'h') { hint(); return; }
    if (e.key === 'Escape') { aim = null; wake(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button, a')) { if (aim) { e.preventDefault(); hit(); } return; }
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0;
    const more = { ArrowUp: 1, ArrowDown: -1 }[e.key] || 0;
    if (!turn && !more) return;
    e.preventDefault();
    const now = aim || { angle: Math.atan2(level.cup[1] - state.y, level.cup[0] - state.x), power: 0.4 };
    const fine = e.shiftKey ? 0.25 : 1;
    setAim(now.angle + turn * 0.05 * fine, Math.min(1, Math.max(0.05, now.power + more * 0.04 * fine)), { keys: true });
    shell.announce(`Power ${Math.round(aim.power * 100)}`);
  });

  $('restart').addEventListener('click', () => { Sound.drop(); start(level.number); });
  $('hint').addEventListener('click', hint);
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  window.Scenery.image('duck').addEventListener('load', wake);

  const { saved } = shell;
  if (saved && saved.hits) start(saved.level, { x: saved.x, y: saved.y, from: [saved.x, saved.y], hits: saved.hits, hints: saved.hints });
  else start(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  const relayout = () => { view.resize(); wake(); };
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
