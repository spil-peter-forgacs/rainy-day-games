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
  const N = L.COLS * L.ROWS;

  let state = null;
  let waiting = false;
  let spare = 0;
  let unit = 100; // width of a hole's place
  let left = 0;
  let top = 0;
  let cols = L.COLS;
  let texts = [];
  let bits = [];
  let theme = {};
  let last = 0;
  let frame = 0;
  let shaking = 0;

  const shell = window.createShell({
    store: 'peekaboo-v1',
    unit: ['point', 'points'],
    names: L.MODES.map((m) => m.name),
    done: 'You scored',
    higher: true,
    onLevel: (number) => begin(fresh(number)),
  });
  const fresh = (number) => L.newGame(number - 1, (Math.random() * 2 ** 31) | 0);

  function begin(next, resumed) {
    state = next;
    spare = 0;
    texts = [];
    bits = [];
    waiting = false;
    shell.enter(state.mode + 1);
    refresh();
    save();
    if (resumed) wait(true); else shell.say('Tap the animals, but not the hedgehog');
    wake();
  }

  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !state.score && state.leaves === L.LEAVES;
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

  function happen(event) {
    const at = event.hole === undefined ? [0, 0] : place(event.hole);
    if (event.type === 'caught') {
      if (state.caught === 1) shell.say('');
      Sound.pop(2 + Math.min(9, state.streak / 2));
      if (event.kind === 'star') Sound.merge(8);
      shell.buzz(12);
      texts.push({ x: at[0], y: at[1] - 0.95, text: `+${event.points}`, t: 0 });
      for (let i = 0; i < (reduced.matches ? 0 : 7); i++) bits.push({ x: at[0], y: at[1] - 0.45, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 3, r: 0.03 + Math.random() * 0.03, fill: ['#ffd034', '#ff86bf', '#fff'][i % 3], life: 0.5 });
      shell.setMoves(state.score);
    }
    if (event.type === 'lost') {
      Sound.nope();
      shell.buzz(event.why === 'spines' ? [30, 30, 40] : 35);
      shaking = event.why === 'spines' ? 0.4 : 0.18;
      texts.push({ x: at[0], y: at[1] - 0.8, text: event.why === 'spines' ? 'Ouch!' : 'Missed', t: 0, small: true });
      shell.announce(`${event.why === 'spines' ? 'A hedgehog' : 'One got away'}. ${state.leaves} leaves left.`);
      refresh();
      save();
    }
    if (event.type === 'over') {
      refresh();
      save();
      const mine = state;
      setTimeout(() => { if (state === mine) shell.finish(0, { say: `You found ${state.caught} ${state.caught === 1 ? 'animal' : 'animals'}.` }); }, 800);
    }
  }

  function tap(hole) {
    if (hole < 0) return;
    const events = [];
    L.tap(state, hole, events);
    events.forEach(happen);
    wake();
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }

  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    theme = { ink: v('--ink'), bg: v('--bg'), grass: v('--grass'), grass2: v('--grass2'), soil: v('--soil'), soil2: v('--soil2') };
    wake();
  }

  function layout() {
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    cols = area.width > area.height * 1.15 ? L.ROWS : L.COLS; // wide screens get wide meadows
    const rows = N / cols;
    unit = Math.min(area.width / cols, area.height / (rows * 1.06 + 0.72), 190);
    left = area.left + (area.width - unit * cols) / 2;
    top = area.top + (area.height - unit * (rows * 1.06 + 0.72)) / 2 + unit * 0.62;
    wake();
  }

  /** The middle of a hole, in hole widths. */
  const place = (hole) => [(hole % cols) + 0.5, (Math.floor(hole / cols) + 0.78) * 1.06];

  function oval(x, y, rx, ry, fill) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TURN); ctx.fillStyle = fill; ctx.fill(); }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const wobble = shaking > 0 && !reduced.matches ? Math.sin(shaking * 60) * 5 * shaking : 0;
    ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * (left + wobble), dpr * top);
    const rows = N / cols;
    ctx.beginPath();
    ctx.roundRect(0.02, 0, cols - 0.04, rows * 1.06 + 0.06, 0.18);
    ctx.fillStyle = theme.grass;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = theme.grass2;
    for (let y = 0; y < rows; y += 2) ctx.fillRect(0, (y + 1) * 1.06, cols, 1.06);
    ctx.restore();
    for (let i = 0; i < L.LEAVES; i++) { ctx.globalAlpha = i < state.leaves ? 1 : 0.18; S.draw(ctx, 'leaf', 0.3 + i * 0.34, -0.08, 0.36); }
    ctx.globalAlpha = 1;
    const worth = L.worthOf(state);
    if (worth > 1) {
      ctx.fillStyle = theme.ink;
      ctx.font = '800 .34px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`×${worth}`, cols - 0.12, -0.13);
    }
    for (let hole = 0; hole < N; hole++) {
      const [x, y] = place(hole);
      oval(x, y + 0.035, 0.43, 0.17, theme.soil2);
      oval(x, y, 0.38, 0.135, '#2b2320');
      const a = state.holes[hole];
      if (a) {
        const up = L.heightOf(a);
        ctx.save(); // only what is above the hole can be seen
        ctx.beginPath();
        ctx.rect(x - 0.6, y - 1.2, 1.2, 1.2);
        ctx.ellipse(x, y, 0.38, 0.135, 0, 0, Math.PI);
        ctx.clip();
        const squash = a.hit && a.kind !== 'hedgehog' ? 0.86 : 1;
        const jig = a.hit && a.kind === 'hedgehog' && !reduced.matches ? Math.sin(a.t * 60) * 0.03 : 0;
        ctx.translate(x + jig, y + 0.1 + (1 - up) * 0.86);
        ctx.scale(2 - squash, squash);
        const wide = { hedgehog: 0.62, mouse: 0.72, duck: 0.72, frog: 0.72, star: 0.85 }[a.kind] || 0.72;
        S.draw(ctx, a.kind, a.kind === 'mouse' ? 0.03 : a.kind === 'duck' ? -0.02 : a.kind === 'hedgehog' ? -0.03 : 0, 0, wide);
        ctx.restore();
      }
      // The edge of the hole in front of the animal.
      ctx.beginPath();
      ctx.ellipse(x, y, 0.405, 0.16, 0, 0.06, Math.PI - 0.06);
      ctx.lineWidth = 0.075;
      ctx.lineCap = 'round';
      ctx.strokeStyle = theme.soil;
      ctx.stroke();
      for (const s of [-1, 1]) { oval(x + s * 0.39, y + 0.02, 0.06, 0.05, theme.soil); }
    }
    for (const p of bits) { ctx.globalAlpha = Math.min(1, p.life * 4); oval(p.x, p.y, p.r, p.r, p.fill); }
    ctx.textAlign = 'center';
    for (const t of texts) {
      ctx.globalAlpha = Math.min(1, (0.8 - t.t) * 4);
      ctx.font = `800 ${t.small ? 0.2 : 0.3}px "Bricolage Grotesque", sans-serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = theme.bg;
      ctx.strokeText(t.text, t.x, t.y - t.t * 0.3);
      ctx.fillStyle = theme.ink;
      ctx.fillText(t.text, t.x, t.y - t.t * 0.3);
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    const going = state && !waiting && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      spare += dt;
      const events = [];
      while (spare >= L.STEP) { spare -= L.STEP; L.step(state, events); }
      events.forEach(happen);
    }
    shaking = Math.max(0, shaking - dt);
    for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 9 * dt; p.life -= dt; }
    bits = bits.filter((p) => p.life > 0);
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < 0.8);
    draw();
    if (going || bits.length || texts.length || shaking) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  $('app').addEventListener('pointerdown', (e) => { // several fingers may tap at once
    if (e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    if (waiting) { wait(false); return; }
    const [px, py] = [(e.clientX - left) / unit, (e.clientY - top) / unit];
    let best = -1;
    let near = 0.68;
    for (let hole = 0; hole < N; hole++) {
      const [x, y] = place(hole);
      const d = Math.hypot(px - x, (py - y + 0.36) * 0.9);
      if (d < near) { near = d; best = hole; }
    }
    tap(best);
  });
  // The keys lie like the holes: 1 2 3, then Q W E, A S D and Z X C.
  const KEYS = '123qweasdzxc';
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over || e.repeat) return;
    const key = e.key.toLowerCase();
    if (KEYS.includes(key) && key) { if (waiting) wait(false); else tap(KEYS.indexOf(key)); } else if (key === 'p') wait(!waiting);
    else if (key === ' ' && waiting && !e.target.closest('button, a')) { e.preventDefault(); wait(false); }
  });

  $('restart').addEventListener('click', () => { Sound.drop(); begin(fresh(state.mode + 1)); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { rest(); save(); } });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  for (const name of L.KINDS.concat('leaf')) S.image(name).addEventListener('load', wake);

  const { saved } = shell;
  state = saved && saved.state ? saved.state : fresh(saved ? saved.level : 1);
  readTheme();
  shell.applySettings();
  layout();
  begin(state, !!(saved && saved.state && saved.state.time > 1));
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
