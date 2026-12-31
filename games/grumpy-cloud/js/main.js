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
  
  let state = null;
  let history = []; // what undo goes back to
  let aim = null; // angle
  let hinted = null; // { angle } that the next press on Hint fires
  let slide = 1;
  let shake = 0;
  let joy = 0; // after winning the cloud turns white and the sun comes out
  let ouch = 0;
  let clock = 0;
  let box = { unit: 40, left: 0, top: 0, w: 1, h: 1 };
  let [last, frame] = [0, 0];

  const shell = window.createShell({
    store: 'grumpy-cloud-v1',
    unit: ['shot', 'shots'],
    done: 'Cheered up in',
    onLevel: (number) => start(number),
    onSettings: (settings) => { paint.setSymbols(settings.symbols); wake(); },
  });

  function start(number, saved) {
    state = L.newGame(number);
    history = [];
    if (saved && saved.now) { L.back(state, saved.now); history = saved.history || []; }
    aim = hinted = null;
    slide = 1;
    joy = ouch = 0;
    paint.clear();
    shell.enter(number);
    shell.say(state.shots ? '' : { 1: 'Shoot a hole and hit the cloud', 2: 'Three of a colour burst', 3: 'Too many empty shots bring a new row' }[number] || '');
    refresh();
    save();
  }
  function refresh() {
    shell.setMoves(state.shots);
    $('undo').disabled = !history.length || state.won;
    $('restart').disabled = !state.shots || state.won;
    if (state.over) shell.say('Too low. Undo or restart.');
    wake();
  }
  const save = () => { if (state && !state.won) shell.save({ level: state.level, now: L.keep(state), history: history.slice(-12) }); };

  /* ---------- Playing ---------- */

  const going = () => state && !document.hidden && !shell.dialogOpen();
  const canPlay = () => going() && !state.over && !state.won && !state.ball && state.slip <= 0;
  function wake() { if (!frame && state) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    if (going() && $('done').hidden) {
      const events = [];
      if (!state.over || state.ball) L.tick(state, dt, events);
      for (const event of events) happen(event);
    }
    slide = Math.min(1, slide + dt * 7);
    shake = Math.max(0, shake - dt);
    ouch = Math.max(0, ouch - dt);
    if (state.won) joy = Math.min(1, joy + dt * 1.1);
    if (!reduced.matches) clock += dt;
    draw(dt);
    if (going() && $('done').hidden) frame = requestAnimationFrame(tick); else if (paint.busy()) frame = requestAnimationFrame(tick);
  }
  function happen(event) {
    if (event.type === 'stick') Sound.drop();
    if (event.type === 'gone') { Sound.whoosh(); paint.word('Missed', Math.max(1.4, Math.min(7.6, event.x)), 2.3); }
    if (event.type === 'burst') {
      paint.burst(event);
      Sound.pop(Math.min(14, event.popped.length + event.fallen.length));
      shell.buzz(event.fallen.length > 3 ? [15, 30, 15] : 12);
      shell.announce(`${event.popped.length + event.fallen.length} balls gone.`);
    }
    if (event.type === 'hit') {
      ouch = 1.1;
      paint.splash(event.x, event.y, event.color, 16, 1.3);
      Sound.merge(4 + state.hits * 2);
      shell.buzz([20, 30, 20]);
      const more = L.shapeOf(state.level).need - state.hits;
      if (more) paint.word('Ouch!', event.x, 2.6);
      shell.announce(more ? `Hit! ${more} more.` : 'Hit!');
    }
    if (event.type === 'row') { shake = 0.25; Sound.tick(); shell.say('A new row!'); shell.announce('A new row of balls.'); setTimeout(() => { if (!state.over && !state.won) shell.say(''); }, 1300); }
    if (event.type === 'over') { shake = 0.5; Sound.nope(); shell.buzz(60); }
    if (event.type === 'won') {
      paint.burst(event);
      shell.save({ level: state.level + 1 });
      const mine = state;
      setTimeout(() => { if (state === mine) Sound.win(); }, 500);
      setTimeout(() => { if (state === mine) { shell.finish(0, { say: state.added ? `${state.added} new ${state.added === 1 ? 'row' : 'rows'} came down.` : 'Not one new row came down!' }); } }, 2300);
    }
    refresh();
    save();
  }
  function shoot(angle) {
    if (!canPlay()) return;
    const old = L.keep(state);
    if (!L.shoot(state, angle)) return;
    history.push(old);
    hinted = null;
    slide = 0;
    Sound.pick();
    if (state.level < 4) shell.say('');
    refresh();
  }
  function swap() {
    if (!canPlay() || !L.swap(state)) return;
    slide = 0;
    hinted = null;
    Sound.turn();
    shell.announce(`Now ${PALETTE[state.now].name}, next ${PALETTE[state.next].name}.`);
    save();
    wake();
  }
  function undo() {
    if (!history.length || state.won || state.ball) return;
    L.back(state, history.pop());
    aim = hinted = null;
    paint.clear();
    shell.say('');
    Sound.drop();
    refresh();
    save();
  }
  /** Restarting can be undone. */
  function restart() {
    if (state.won || !state.shots || state.ball) return;
    history.push(L.keep(state));
    L.back(state, L.keep(L.newGame(state.level)));
    aim = hinted = null;
    paint.clear();
    shell.say('');
    Sound.drop();
    refresh();
    save();
  }
  /** The first press shows a shot, the second one fires it. A way to the cloud changes all the time, so it is looked up again. */
  function hint() {
    if (!canPlay()) return;
    const plan = L.robot(state, 121);
    if (hinted && !hinted.sure) { shoot(hinted.angle); return; }
    if (!plan) return;
    if (plan.swap) { L.swap(state); slide = 0; }
    if (hinted && plan.sure) { shoot(plan.angle); return; }
    hinted = { angle: plan.angle, sure: plan.sure };
    aim = plan.angle;
    shell.say(plan.sure ? 'The cloud is in the way: shoot!' : 'Press Hint again to shoot this');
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
    S.draw(ctx, 'mole', 7.6, 13.5 - (joy > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7)) * 0.4 : 0), 1.9, 0);
    S.draw(ctx, 'mushroom', 0.6, 14, 0.9, 0);
    S.draw(ctx, 'mushroom', 8.6, 14.15, 0.7, 0);
    // Beside the field it is a little darker, so one sees where balls bounce.
    if (x0 < -0.4) { ctx.fillStyle = dark ? 'rgba(0,0,0,.25)' : 'rgba(18,50,59,.1)'; ctx.fillRect(x0, y0, -x0, HEIGHT - y0); ctx.fillRect(C.COLS, y0, x1 - C.COLS, HEIGHT - y0); }
    // The line that no ball may reach; it glows when one is near.
    const low = L.ROPE + C.lowest(state.rows) * C.HIGH;
    const danger = Math.max(0, Math.min(1, (low - L.LINE + 2.6) / 2));
    ctx.setLineDash([0.18, 0.22]);
    ctx.lineWidth = 0.06 + danger * 0.05;
    ctx.strokeStyle = danger ? `rgba(214,51,108,${0.4 + danger * 0.6})` : dark ? 'rgba(255,255,255,.3)' : 'rgba(18,50,59,.25)';
    ctx.beginPath();
    ctx.moveTo(x0, L.LINE + 0.5);
    ctx.lineTo(x1, L.LINE + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    if (joy > 0) sunshine();
    drawCloud(dark);
    // The rope, and what hangs on it.
    ctx.strokeStyle = '#b98a55';
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(x0, L.ROPE - 0.52);
    ctx.lineTo(x1, L.ROPE - 0.52);
    ctx.stroke();
    const up = state.slip ? -state.slip * state.slip * C.HIGH : 0;
    if (up) { ctx.save(); ctx.beginPath(); ctx.rect(x0, L.ROPE - 0.5, x1 - x0, 20); ctx.clip(); }
    state.rows.forEach((row, r) => row.cells.forEach((v, c) => { if (v !== C.NONE) paint.ball(C.xOf(row, c), L.ROPE + r * C.HIGH + up, v); }));
    if (up) ctx.restore();
    const ink = dark ? '#eaf4f4' : '#12323b';
    if (aim !== null && canPlay()) paint.aim(L.trace(state, aim), state.now, ink, ink);
    if (state.ball) paint.ball(state.ball.x, state.ball.y, state.ball.color);
    paint.hand(L.SHOOTER, state.now, state.next, slide, ink);
    // Empty shots that are left before a new row comes.
    const { patience } = L.shapeOf(state.level);
    for (let i = 0; i < patience; i++) {
      ctx.beginPath();
      ctx.arc(L.SHOOTER.x + 1 + i * 0.32, L.SHOOTER.y + 0.42, 0.12, 0, 7);
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = ink;
      ctx.stroke();
      if (i < patience - state.misses) { ctx.fillStyle = patience - state.misses === 1 ? '#e8558f' : ink; ctx.fill(); }
    }
    paint.effects(dt, ink, dark ? '#1d2c4d' : '#ffffff');
    ctx.restore();
  }

  function sunshine() {
    const [x, y, r] = [C.COLS / 2, 5.2, 1.9 * joy];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clock * 0.3);
    ctx.fillStyle = '#ffc021';
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(-0.36, -r - 0.14); ctx.lineTo(0, -r - 1.1 * joy); ctx.lineTo(0.36, -r - 0.14); ctx.fill(); }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 7);
    ctx.fill();
    ctx.restore();
  }

  /** The cloud with its face, and drops for the hits that it still needs. */
  function drawCloud(dark) {
    const { x, y, wide } = L.cloudAt(state);
    const { need } = L.shapeOf(state.level);
    const good = state.won ? joy : 0;
    const k = Math.min(1, (state.hits / need) * 0.6 + good);
    const mix = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join()})`;
    ctx.save();
    ctx.translate(x + (ouch > 0 && !reduced.matches ? Math.sin(ouch * 45) * 0.12 * ouch : 0), y);
    ctx.scale(wide / 1.5, wide / 1.5);
    const puffs = [[-1.05, 0.12, 0.52], [-0.5, -0.28, 0.68], [0.25, -0.36, 0.74], [0.95, 0.02, 0.6], [0.1, 0.2, 0.62], [-0.6, 0.28, 0.44], [0.6, 0.3, 0.44]];
    for (const [grow, color] of [[0.09, dark ? '#0f1b30' : '#33454f'], [0, mix([112, 126, 142], [255, 255, 255])]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [a, b, r] of puffs) { ctx.moveTo(a, b); ctx.arc(a, b, r + grow, 0, 7); }
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath();
    ctx.ellipse(-0.1, -0.72, 0.5, 0.16, -0.1, 0, 7);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = '#12323b';
    ctx.lineWidth = 0.1;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      if (ouch > 0 && !state.won) { ctx.moveTo(side * 0.42 - 0.13, -0.24); ctx.lineTo(side * 0.42 + 0.13, 0.02); ctx.moveTo(side * 0.42 + 0.13, -0.24); ctx.lineTo(side * 0.42 - 0.13, 0.02); ctx.stroke(); continue; }
      if (state.won) { ctx.arc(side * 0.42, -0.02, 0.15, Math.PI, 0); ctx.stroke(); continue; }
      ctx.arc(side * 0.42, -0.08, 0.11, 0, 7);
      ctx.fill();
      ctx.beginPath(); // brows
      ctx.moveTo(side * 0.66, -0.42);
      ctx.lineTo(side * 0.22, -0.24);
      ctx.stroke();
    }
    ctx.beginPath();
    if (state.won) ctx.arc(0, 0.1, 0.32, 0.3, Math.PI - 0.3); else if (ouch > 0) ctx.ellipse(0, 0.32, 0.13, 0.17, 0, 0, 7); else ctx.arc(0, 0.52, 0.27, Math.PI + 0.45, -0.45);
    ctx.stroke();
    if (state.won) { ctx.fillStyle = 'rgba(255,134,191,.7)'; for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * 0.72, 0.14, 0.16, 0.1, 0, 0, 7); ctx.fill(); } }
    ctx.restore();
    if (state.won) return;
    for (let i = 0; i < need - state.hits; i++) { // one drop for every hit that is still needed
      const dx = x + (i - (need - state.hits - 1) / 2) * 0.36;
      const dy = y + wide * 0.62 + 0.05;
      ctx.fillStyle = '#2b7de0';
      ctx.beginPath();
      ctx.moveTo(dx, dy - 0.17);
      ctx.bezierCurveTo(dx + 0.05, dy - 0.05, dx + 0.13, dy, dx + 0.13, dy + 0.08);
      ctx.arc(dx, dy + 0.08, 0.13, 0, Math.PI);
      ctx.bezierCurveTo(dx - 0.13, dy, dx - 0.05, dy - 0.05, dx, dy - 0.17);
      ctx.fill();
    }
  }

  /* ---------- Input ---------- */

  let pressed = null; // 'aim' or 'hand'
  const toSky = (e) => { const b = $('canvas').getBoundingClientRect(); return [(e.clientX - b.left - box.left) / box.unit, (e.clientY - b.top - box.top) / box.unit]; };
  const onHand = (x, y) => y > L.SHOOTER.y - 0.75 && x > L.SHOOTER.x - 3 && x < L.SHOOTER.x + 1;
  function angleTo(x, y) { const dy = L.SHOOTER.y - y; return dy < 0.35 ? null : Math.max(-STEEPEST, Math.min(STEEPEST, Math.atan2(x - L.SHOOTER.x, dy))); }
  $('stage').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || !canPlay()) return;
    e.preventDefault();
    hinted = null;
    const [x, y] = toSky(e);
    pressed = onHand(x, y) ? 'hand' : 'aim';
    $('stage').setPointerCapture(e.pointerId);
    if (pressed === 'aim') aim = angleTo(x, y);
  });
  $('stage').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !canPlay() || (hinted && !pressed) || (e.pointerType !== 'mouse' && !pressed)) return;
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
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    if (key === 'u') { undo(); return; }
    if (key === 'h') { hint(); return; }
    const turn = { arrowleft: -1, arrowright: 1 }[key];
    if (!turn && !['arrowdown', 'arrowup', ' ', 'enter', 's'].includes(key)) return;
    if (key === 'enter' && e.target.closest('button, a')) return;
    e.preventDefault();
    if (!canPlay()) return;
    if (turn) aim = Math.max(-STEEPEST, Math.min(STEEPEST, (aim || 0) + turn * (e.shiftKey ? 0.01 : 0.04)));
    else if (e.repeat) return;
    else if (key === 's' || key === 'arrowdown') swap();
    else { if (aim === null) aim = 0; shoot(aim); }
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', wake);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else wake(); });
  window.addEventListener('pagehide', save);
  night.addEventListener('change', wake);
  for (const name of ['mole', 'mushroom']) S.image(name).addEventListener('load', wake);

  shell.applySettings();
  layout();
  const { saved } = shell;
  start(saved ? saved.level : shell.progress.unlocked, saved);
  new ResizeObserver(layout).observe($('stage'));
})();
