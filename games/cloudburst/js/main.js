/* Game loop, drawing of the sky, and input. Balls are drawn in paint.js; menus and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const C = window.Comb;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const night = window.matchMedia('(prefers-color-scheme: dark)');
  const { PALETTE } = window.Balls;
  const ctx = $('canvas').getContext('2d');
  const HEIGHT = 14.6;
  const paint = window.createPaint(ctx, HEIGHT - 0.35);
  const STEEPEST = Math.PI / 2 - L.FLATTEST;
  const START = 'Drag to aim, let go to shoot. Tap to start';

  const ENDLESS = 1000; // numbers of the endless modes begin after this
  let state = null;
  let waiting = false;
  let aim = null; // angle
  let slide = 1;
  let shake = 0;
  let joy = 0; // after winning the sun comes out
  let clock = 0;
  let box = { unit: 40, left: 0, top: 0, w: 1, h: 1 };
  let [last, frame] = [0, 0];

  const shell = window.createShell({
    store: 'cloudburst-v1',
    unit: ['point', 'points'],
    extra: L.MODES.map((m) => `Endless: ${m.name}`),
    renewed: { mark: 'levels', levels: (n) => n < 4, to: (n) => ENDLESS + n },
    done: 'You scored',
    higher: true,
    onLevel: open,
    onSettings: (settings) => { paint.setSymbols(settings.symbols); wake(); },
  });

  function open(number) {
    begin(number > ENDLESS ? L.newGame(number - ENDLESS - 1, Date.now()) : L.newGame(0, number * 977, number), number);
    wait(true, number === 1 ? START : number < 4 ? 'Clear them all. Tap to start' : 'Tap to start');
  }
  const numberOf = () => state.level || ENDLESS + 1 + state.mode;
  function begin(next, number) {
    state = next;
    waiting = false;
    aim = null;
    slide = 1;
    joy = 0;
    paint.clear();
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
  const save = () => shell.save({ level: numberOf() + (state.won ? 1 : 0), state: state.over ? null : { ...state, balls: [] } });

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
    slide = Math.min(1, slide + dt * 7);
    shake = Math.max(0, shake - dt);
    if (state.won) joy = Math.min(1, joy + dt);
    if (!reduced.matches) clock += dt;
    draw(dt);
    if (going() || paint.busy() || slide < 1 || shake > 0 || (state.won && $('done').hidden)) frame = requestAnimationFrame(tick);
  }
  function happen(event) {
    if (event.type === 'stick') { Sound.drop(); refresh(); }
    if (event.type === 'burst') {
      const n = event.popped.length + event.fallen.length;
      paint.burst(event);
      Sound.pop(Math.min(14, n + event.chain));
      if (event.suns) Sound.whoosh();
      shell.buzz(event.fallen.length > 3 ? [15, 30, 15] : 12);
      shell.announce(`${n} balls gone. ${state.score} points.`);
      refresh();
    }
    if (event.type === 'row') save();
    if (event.type === 'over') {
      shake = 0.5;
      Sound.nope();
      shell.buzz(60);
      const mine = state;
      refresh();
      save();
      if (state.level) shell.say('Too low. Restart to try again');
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
  function shoot(angle) {
    if (!going() || !L.shoot(state, angle)) return;
    slide = 0;
    Sound.pick();
    wake();
  }
  function swap() {
    if (!going() || !L.swap(state)) return;
    slide = 0;
    Sound.turn();
    shell.announce(`Now ${PALETTE[state.now].name}, next ${PALETTE[state.next].name}.`);
    wake();
  }

  /* ---------- Drawing ---------- */

  function layout() {
    const b = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    $('canvas').width = Math.round(b.width * dpr);
    $('canvas').height = Math.round(b.height * dpr);
    const unit = Math.min(b.width / (C.COLS + 0.3), b.height / HEIGHT);
    box = { unit, dpr, left: (b.width - unit * C.COLS) / 2, top: b.height - unit * HEIGHT, w: b.width, h: b.height };
    wake();
  }

  function draw(dt) {
    const { unit, dpr, left, top, w, h } = box;
    const dark = night.matches;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    for (const [k, c] of dark ? [[0, '#1d2c4d'], [0.7, '#2f4a70'], [1, '#3c5f7c']] : [[0, '#9fc3da'], [0.6, '#cfe8f3'], [1, '#eef7ee']]) sky.addColorStop(k, c);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(left + (shake > 0 && !reduced.matches ? Math.sin(shake * 60) * 5 : 0), top);
    ctx.scale(unit, unit);
    const [x0, x1, y0] = [-left / unit, (w - left) / unit, -top / unit];
    // Rain in the distance.
    ctx.strokeStyle = dark ? 'rgba(170,205,255,.2)' : 'rgba(70,120,160,.18)';
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    for (let i = 0; i < 34; i++) { const x = x0 + ((i * 0.618) % 1) * (x1 - x0); const y = y0 + ((i * 0.37 + clock * 0.55 * (1 + (i % 3) * 0.2)) % 1) * (HEIGHT - y0); ctx.moveTo(x, y); ctx.lineTo(x - 0.06, y + 0.5); }
    ctx.stroke();
    // Hills with the mole.
    for (const [y, c, bend] of [[13.1, dark ? '#33584c' : '#b7d99a', 0.5], [13.75, dark ? '#27473d' : '#93c374', -0.35]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x0, HEIGHT); ctx.lineTo(x0, y); ctx.quadraticCurveTo(C.COLS / 2, y - bend, x1, y); ctx.lineTo(x1, HEIGHT); ctx.fill(); }
    S.draw(ctx, 'mole', 7.4, 13.5 - (joy > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7)) * 0.4 : 0), 1.9, 0);
    S.draw(ctx, 'mushroom', 0.6, 14, 0.9, 0);
    S.draw(ctx, 'mushroom', 8.6, 14.15, 0.7, 0);
    // Beside the field it is a little darker, so one sees where balls bounce.
    if (x0 < -0.4) { ctx.fillStyle = dark ? 'rgba(0,0,0,.25)' : 'rgba(18,50,59,.1)'; ctx.fillRect(x0, y0, -x0, HEIGHT - y0); ctx.fillRect(C.COLS, y0, x1 - C.COLS, HEIGHT - y0); }
    // The line that no ball may reach; it glows when one is near.
    const low = state.top + C.lowest(state.rows) * C.HIGH;
    const danger = Math.max(0, Math.min(1, (low - L.LINE + 2.6) / 2));
    ctx.setLineDash([0.18, 0.22]);
    ctx.lineWidth = 0.06 + danger * 0.05;
    ctx.strokeStyle = danger ? `rgba(214,51,108,${0.4 + danger * 0.6})` : dark ? 'rgba(255,255,255,.3)' : 'rgba(18,50,59,.25)';
    ctx.beginPath();
    ctx.moveTo(x0, L.LINE + 0.5);
    ctx.lineTo(x1, L.LINE + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    state.rows.forEach((row, r) => row.cells.forEach((v, c) => { if (v !== C.NONE) paint.ball(C.xOf(row, c), state.top + r * C.HIGH, v); }));
    if (joy > 0) paint.sunshine(C.COLS / 2, 5, joy);
    // The cloud that everything comes out of. When the last row is out, it comes down with it.
    const sunk = Math.max(0, state.top - 0.5) * (state.level ? 1 : 0);
    ctx.fillStyle = dark ? '#7f90b5' : '#ffffff';
    if (sunk > 0 && !joy) ctx.fillRect(x0, y0 - 1, x1 - x0, sunk + 1);
    ctx.beginPath();
    for (let i = -8; i < 24; i++) { const x = i * 0.95 + 0.2; const y = y0 - 0.15 + sunk - joy * 2 + Math.sin(i * 2.3 + clock * 0.6) * 0.07; ctx.moveTo(x, y); ctx.arc(x, y, 0.62 + ((i * 7 + 70) % 4) * 0.07, 0, 7); }
    ctx.fill();
    const ink = dark ? '#eaf4f4' : '#12323b';
    if (aim !== null && !state.over) paint.aim(L.trace(state, aim), state.now, ink, ink);
    for (const ball of state.balls) paint.ball(ball.x, ball.y, ball.color);
    paint.hand(L.SHOOTER, state.now, state.next, slide, ink);
    paint.effects(dt, ink, dark ? '#1d2c4d' : '#ffffff');
    ctx.restore();
  }

  /* ---------- Input ---------- */

  let pressed = null; // 'aim' or 'hand'
  const toSky = (e) => { const b = $('canvas').getBoundingClientRect(); return [(e.clientX - b.left - box.left) / box.unit, (e.clientY - b.top - box.top) / box.unit]; };
  const onHand = (x, y) => y > L.SHOOTER.y - 0.75 && x > L.SHOOTER.x - 3 && x < L.SHOOTER.x + 1;
  function angleTo(x, y) { const dy = L.SHOOTER.y - y; return dy < 0.35 ? null : Math.max(-STEEPEST, Math.min(STEEPEST, Math.atan2(x - L.SHOOTER.x, dy))); }
  $('stage').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !state || state.over) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    const [x, y] = toSky(e);
    pressed = onHand(x, y) ? 'hand' : 'aim';
    $('stage').setPointerCapture(e.pointerId);
    if (pressed === 'aim') aim = angleTo(x, y);
  });
  $('stage').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !going() || (e.pointerType !== 'mouse' && !pressed)) return;
    const [x, y] = toSky(e);
    if (pressed === 'hand') { if (onHand(x, y)) return; pressed = 'aim'; }
    aim = angleTo(x, y);
  });
  $('stage').addEventListener('pointerup', (e) => {
    const was = pressed;
    pressed = null;
    if (!e.isPrimary || !was) return;
    if (was === 'hand') { swap(); return; }
    const at = angleTo(...toSky(e));
    if (e.pointerType !== 'mouse') aim = null;
    if (at !== null) shoot(at);
  });
  $('stage').addEventListener('pointercancel', () => { pressed = aim = null; });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    const turn = { arrowleft: -1, arrowright: 1 }[key];
    if (!turn && !['arrowdown', 'arrowup', ' ', 'enter', 's', 'p'].includes(key)) return;
    if (key === 'enter' && e.target.closest('button, a')) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    if (turn) aim = Math.max(-STEEPEST, Math.min(STEEPEST, (aim || 0) + turn * (e.shiftKey ? 0.01 : 0.04)));
    else if (key === 'p') wait(true);
    else if (e.repeat) return;
    else if (key === 's' || key === 'arrowdown') swap();
    else { if (aim === null) aim = 0; shoot(aim); }
  });

  $('restart').addEventListener('click', () => { Sound.drop(); open(numberOf()); wait(false); });
  $('pause').addEventListener('click', () => wait(true));
  $('swap').addEventListener('click', swap);
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { rest(); wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); save(); } else wake(); });
  window.addEventListener('pagehide', save);
  night.addEventListener('change', wake);
  for (const name of ['mole', 'mushroom']) S.image(name).addEventListener('load', wake);

  shell.applySettings();
  const { saved } = shell;
  layout();
  if (saved && saved.state && 'level' in saved.state) { begin(saved.state, saved.level); wait(true); } else open(saved ? saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('stage'));
})();
