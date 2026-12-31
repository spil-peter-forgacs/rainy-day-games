/* Drawing, game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TURN = Math.PI * 2;
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const COLORS = ['#e23b3f', '#2b5ce0', '#ffb12b', '#8a3fd6']; // right, left, down, up

  let state = null;
  let waiting = false; // standing still until the player taps
  let spare = 0;
  let unit = 100;
  let middle = [0, 0];
  let bits = [];
  let texts = [];
  let theme = {};
  let clock = 0;
  let last = 0;
  let frame = 0;
  let used = false; // somebody has raised a hedge already

  const shell = window.createShell({
    store: 'four-hedges-v1',
    unit: ['point', 'points'],
    names: L.MODES.map((m) => m.name),
    done: 'You scored',
    higher: true,
    settings: { arrows: window.matchMedia('(pointer: coarse)').matches }, // on phones they help a lot
    onSettings: () => layout(),
    onLevel: (number) => begin(L.newGame(number - 1, (Math.random() * 2 ** 31) | 0)),
  });

  function begin(next, resumed) {
    state = next;
    spare = 0;
    bits = [];
    texts = [];
    waiting = false;
    shell.enter(state.mode + 1);
    refresh();
    save();
    if (resumed) wait(true); else shell.say(used ? '' : 'Tap the side the ball is heading for');
    wake();
  }

  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !state.score && state.lives === L.LIVES;
    $('pause').disabled = waiting || state.over;
  }
  const save = () => shell.save({ level: state.mode + 1, state: state.over ? null : state });

  function wait(on) {
    if (state.over) return;
    waiting = on;
    shell.say(on ? 'Taking a break. Tap to go on.' : '');
    refresh();
    wake();
  }

  /* ---------- Playing ---------- */

  function raise(side) {
    if (waiting) { wait(false); return; }
    if (!L.raise(state, side)) return;
    if (!used) { used = true; shell.say(''); }
    Sound.tick();
    shell.buzz(6);
    wake();
  }

  function happen(event) {
    if (event.type === 'bounce') {
      Sound.pop(1 + Math.min(8, state.score / 8));
      shell.buzz(10);
      splash(event.x, event.y, '#57ad55', 8);
      shell.setMoves(state.score);
      if (state.score % 10 === 0) shell.announce(`${state.score} points`);
    }
    if (event.type === 'star') { Sound.merge(7); splash(event.x, event.y, '#ffd034', 14); texts.push({ x: event.x, y: event.y, text: '+3', t: 0 }); shell.setMoves(state.score); }
    if (event.type === 'serve') Sound.pick();
    if (event.type === 'lost') { Sound.nope(); shell.buzz(50); shell.announce(`Lost. ${state.lives} left.`); refresh(); save(); }
    if (event.type === 'over') {
      save();
      refresh();
      const mine = state;
      setTimeout(() => { if (state === mine) shell.finish(0, { say: state.score > 40 ? 'Quick hands!' : 'Watch where the ball is heading, not where it is.' }); }, 700);
    }
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }

  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    theme = { ink: v('--ink'), bg: v('--bg'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), grass: v('--grass'), grass2: v('--grass2'), hedge: v('--hedge'), hedge2: v('--hedge2'), hedge3: v('--hedge3') };
    wake();
  }

  function layout() {
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    // The pad lies below the garden, or beside it on a lying screen.
    const pad = shell.progress.settings.arrows;
    const beside = area.width > area.height * 1.1;
    const room = pad ? (beside ? Math.min(250, area.width * 0.4) : Math.min(236, area.height * 0.4)) : 0;
    $('pad').hidden = !pad;
    $('pad').classList.toggle('beside', beside);
    $('pad').style.setProperty('--room', `${Math.floor(room)}px`);
    const [w, h] = beside ? [area.width - room, area.height] : [area.width, area.height - room];
    unit = Math.min(w, h, 620) / 2.62;
    middle = [area.left + w / 2, area.top + h / 2];
    wake();
  }

  function splash(x, y, fill, n) {
    if (reduced.matches) return;
    for (let i = 0; i < n; i++) bits.push({ x, y, fill, vx: (Math.random() - 0.5) * 2.2, vy: (Math.random() - 0.7) * 2, r: 0.015 + Math.random() * 0.025, life: 0.3 + Math.random() * 0.3 });
  }

  const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };

  /** One side, as if it were the top: buttons to tap, and the hedge when it has grown. */
  function drawSide(side) {
    const t = state.walls[side];
    const up = L.isUp(state, side);
    const grow = up ? Math.min(1, (L.UP + L.REST - t) / 0.06, (t - L.REST) / 0.07) : 0;
    ctx.save();
    ctx.rotate([Math.PI / 2, -Math.PI / 2, Math.PI, 0][side]);
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS[side];
    ctx.globalAlpha = t > 0 && !up ? 0.35 : 1;
    ctx.lineWidth = 0.035;
    ctx.setLineDash([0.001, 0.115]);
    ctx.beginPath(); // where the hedge will grow
    ctx.moveTo(-0.93, -1.04);
    ctx.lineTo(0.93, -1.04);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); // an arrow
    ctx.moveTo(-0.075, -1.165);
    ctx.lineTo(0, -1.24);
    ctx.lineTo(0.075, -1.165);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.045;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (grow > 0) {
      for (const [dy, r, fill] of [[0.02, 0.1, theme.hedge], [-0.012, 0.075, theme.hedge2]]) for (let i = 0; i < 13; i++) disc(-0.93 + i * 0.155, -1.05 + dy + (i % 2 ? 0.018 : -0.012), r * grow, fill);
      for (let i = 0; i < 6; i++) { disc(-0.8 + i * 0.32, -1.075, 0.03 * grow, theme.hedge3); if (i % 2) for (let k = 0; k < 5; k++) disc(-0.64 + i * 0.32 + Math.cos(k * 1.257) * 0.025, -1.05 + Math.sin(k * 1.257) * 0.025, 0.015 * grow, k ? '#fff' : '#ffd034'); }
    }
    ctx.restore();
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * middle[0], dpr * middle[1]);
    ctx.beginPath();
    ctx.roundRect(-1, -1, 2, 2, 0.1);
    ctx.fillStyle = theme.grass;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = theme.grass2;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x + y) % 2) ctx.fillRect(-1 + x * 0.4, -1 + y * 0.4, 0.4, 0.4);
    ctx.restore();
    ctx.fillStyle = theme.ink;
    ctx.globalAlpha = 0.13;
    ctx.font = '750 .62px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.score, 0, 0.02);
    ctx.globalAlpha = 1;
    for (let i = 0; i < L.LIVES; i++) { ctx.globalAlpha = i < state.lives ? 1 : 0.2; S.draw(ctx, 'heart', -0.2 + i * 0.2, -0.76, 0.17); }
    ctx.globalAlpha = 1;
    for (let side = 0; side < 4; side++) drawSide(side);
    if (state.star) { const k = Math.min(1, state.star.left * 2); S.draw(ctx, 'star', state.star.x, state.star.y + 0.1, 0.24 * k * (1 + (reduced.matches ? 0 : Math.sin(clock * 5) * 0.05))); }
    for (const ball of state.balls) {
      const far = Math.max(Math.abs(ball.x), Math.abs(ball.y));
      ctx.globalAlpha = Math.max(0, Math.min(1, (L.EDGE + 0.5 - far) * 4));
      ctx.beginPath();
      ctx.ellipse(ball.x + 0.02, ball.y + 0.07, L.R, L.R * 0.6, 0, 0, TURN);
      ctx.fillStyle = 'rgba(8,40,30,.22)';
      ctx.fill();
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.rotate(ball.spin);
      S.draw(ctx, 'ball', 0, L.R, (L.R * 2 * 100) / 64);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    for (const p of bits) { ctx.globalAlpha = Math.min(1, p.life * 4); disc(p.x, p.y, p.r, p.fill); }
    for (const t of texts) { ctx.globalAlpha = Math.min(1, (0.9 - t.t) * 3); ctx.fillStyle = theme.ink; ctx.font = '800 .17px "Bricolage Grotesque", sans-serif'; ctx.fillText(t.text, t.x, t.y - 0.1 - t.t * 0.25); }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    const going = state && !waiting && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      clock += dt;
      spare += dt;
      const events = [];
      while (spare >= L.STEP) { spare -= L.STEP; L.step(state, events); }
      events.forEach(happen);
    }
    for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 4 * dt; p.life -= dt; }
    bits = bits.filter((p) => p.life > 0);
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < 0.9);
    draw();
    if (going || bits.length || texts.length) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  // The screen has four parts that meet in the middle of the garden.
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    const [x, y] = [e.clientX - middle[0], e.clientY - middle[1]];
    raise(Math.abs(x) > Math.abs(y) ? (x > 0 ? 0 : 1) : y > 0 ? 2 : 3);
  });
  for (const button of $('pad').children) {
    const press = (e) => { if (state.over) return; e.preventDefault(); raise(+button.dataset.side); };
    button.addEventListener('pointerdown', (e) => { if (!e.button) press(e); }); // sooner than a click
    button.addEventListener('click', (e) => { if (!e.detail) press(e); }); // from the keyboard
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over || e.repeat) return;
    const key = e.key.toLowerCase();
    const side = { arrowright: 0, arrowleft: 1, arrowdown: 2, arrowup: 3, d: 0, a: 1, s: 2, w: 3 }[key];
    if (side !== undefined) { e.preventDefault(); raise(side); } else if (key === 'p') wait(!waiting);
    else if (key === ' ' && waiting && !e.target.closest('button, a')) { e.preventDefault(); wait(false); }
  });

  $('restart').addEventListener('click', () => { Sound.drop(); begin(L.newGame(state.mode, (Math.random() * 2 ** 31) | 0)); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); save(); } });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  for (const name of ['ball', 'heart', 'star']) S.image(name).addEventListener('load', wake);

  const { saved } = shell;
  state = saved && saved.state ? saved.state : L.newGame(saved ? saved.level - 1 : 0, (Math.random() * 2 ** 31) | 0);
  readTheme();
  shell.applySettings();
  layout();
  begin(state, !!(saved && saved.state && saved.state.score));
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
