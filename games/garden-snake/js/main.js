/* Drawing, game loop and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TURN = Math.PI * 2;
  const FONT = '"Bricolage Grotesque", sans-serif';
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const FOOD = ['apple', 'pear', 'carrot', 'mushroom', 'cherry', 'acorn', 'pumpkin'];

  let state = null;
  let begun = false;
  let waiting = false;
  let part = 0; // how far the current step is, 0 to 1
  let cell = 20;
  let [left, top] = [0, 0];
  let flip = false; // in a wide window the garden lies on its side
  let ground = null; // garden with hedges, drawn once
  let texts = [];
  let crash = 0; // seconds since a crash
  let theme = {};
  let [clock, last, frame] = [0, 0, 0];

  const shell = window.createShell({
    store: 'garden-snake-v1',
    unit: ['point', 'points'],
    names: L.GARDENS.map((g) => g.name),
    done: 'You scored',
    higher: true,
    settings: { calm: false },
    onLevel: (number) => begin(L.newGame(number - 1, (Math.random() * 2 ** 31) | 0)),
  });
  const { settings } = shell.progress;
  const garden = () => L.GARDENS[state.mode];

  function begin(next, resumed) {
    state = next;
    begun = !!resumed;
    waiting = !!resumed;
    part = 0;
    texts = [];
    crash = 0;
    shell.enter(state.mode + 1);
    shell.say(resumed ? 'Taking a break. Swipe to go on.' : 'Swipe to steer, eat and grow');
    layout();
    refresh();
    save();
  }
  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !begun && !state.eaten && state.hearts === (garden().goal ? L.HEARTS : 1);
    $('pause').disabled = !begun || waiting || state.over;
  }
  const save = () => shell.save({ level: state.mode + 1, state: state.over ? null : state });
  function wait(on) {
    if (state.over || !begun) return;
    waiting = on;
    shell.say(on ? 'Taking a break. Swipe to go on.' : '');
    refresh();
    if (on) save();
    wake();
  }

  /* ---------- Playing ---------- */

  /** `dir` is as seen on the screen. */
  function steer(dir) {
    if (state.over) return;
    if (!begun || waiting) { begun = true; waiting = false; shell.say(''); refresh(); }
    if (L.turn(state, flip ? [1, 0, 3, 2][dir] : dir)) { Sound.tick(); shell.buzz(5); }
    wake();
  }

  const middleOf = (p) => [(p % L.W) + 0.5, Math.floor(p / L.W) + 0.5];
  function happen(event) {
    if (event.points) texts.push({ at: middleOf(event.p), text: `+${event.points}`, t: 0 });
    if (event.type === 'eat') {
      Sound.pop(1 + Math.min(8, state.eaten / 2));
      shell.buzz(12);
      const { goal } = garden();
      shell.announce(goal ? `${goal - state.eaten} to go` : `${state.eaten} eaten`);
    }
    if (event.type === 'treat') { Sound.merge(7); shell.buzz(16); }
    if (event.type === 'crash') {
      Sound.nope();
      shell.buzz([40, 30, 40]);
      crash = 0.01;
      if (state.hearts) shell.say(event.bites ? 'Ouch, your own tail! Swipe to go on' : 'Ouch, a hedge! Swipe to go on');
      begun = false; // stands still until the next swipe
    }
    if (event.type === 'won' || (event.type === 'over' && !garden().goal)) {
      const mine = state;
      if (event.type === 'won') { Sound.win(); shell.buzz([20, 40, 60]); }
      setTimeout(() => { if (state === mine) shell.finish(0, { say: garden().goal ? `Everything eaten, ${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left.` : `${state.eaten} bites long!` }); }, 1000);
    } else if (event.type === 'over') shell.say('No hearts left. Restart to try again');
    refresh();
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame && state) { last = 0; frame = requestAnimationFrame(tick); } }
  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    theme = { ink: css.getPropertyValue('--ink').trim(), panel: css.getPropertyValue('--panel').trim(), muted: css.getPropertyValue('--muted').trim(), grass: dark ? ['#3f6b45', '#3a6440'] : ['#b5da86', '#abd27b'] };
    if (state) layout();
  }

  function layout() {
    if (!state) return;
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    flip = area.width > area.height;
    const [w, h] = flip ? [L.H, L.W] : [L.W, L.H];
    cell = Math.min((area.width - 8) / w, (area.height - 44) / h, 42);
    left = area.left + (area.width - cell * w) / 2;
    top = area.top + 38 + (area.height - 38 - cell * h) / 2;
    drawGround(dpr);
    wake();
  }

  const disc = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TURN); g.fillStyle = fill; g.fill(); };
  /** From the garden to the screen, in cells. */
  const see = ([x, y]) => (flip ? [y, x] : [x, y]);

  function drawGround(dpr) {
    const [w, h] = flip ? [L.H, L.W] : [L.W, L.H];
    ground = document.createElement('canvas');
    ground.width = Math.ceil(w * cell * dpr);
    ground.height = Math.ceil(h * cell * dpr);
    const g = ground.getContext('2d');
    g.scale(cell * dpr, cell * dpr);
    const random = S.rng(state.mode + 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { g.fillStyle = theme.grass[(x + y) % 2]; g.fillRect(x, y, 1.02, 1.02); }
    for (let i = 0; i < 26; i++) {
      const [x, y] = [random() * w, random() * h];
      if (random() < 0.5) { for (let a = 0; a < 5; a++) disc(g, x + Math.cos(a * 1.257) * 0.09, y + Math.sin(a * 1.257) * 0.09, 0.07, 'rgba(255,255,255,.55)'); disc(g, x, y, 0.06, '#f0c040'); } else { g.strokeStyle = 'rgba(60,120,50,.35)'; g.lineWidth = 0.06; g.beginPath(); g.moveTo(x - 0.1, y); g.lineTo(x - 0.16, y - 0.2); g.moveTo(x, y); g.lineTo(x, y - 0.26); g.moveTo(x + 0.1, y); g.lineTo(x + 0.17, y - 0.2); g.stroke(); }
    }
    for (const hole of (garden().holes || [])) for (const p of hole) { // a molehill with a dark hole
      const [x, y] = see(middleOf(p));
      disc(g, x, y, 0.62, '#8a5f3c');
      for (let i = 0; i < 9; i++) disc(g, x + Math.cos(i * 0.7) * 0.52, y + Math.sin(i * 0.7) * 0.52, 0.15, i % 2 ? '#9c6e47' : '#7a5233');
      disc(g, x, y, 0.42, '#3a2516');
    }
    const cells = [];
    for (let p = 0; p < L.W * L.H; p++) if (L.isHedge(state.mode, p)) cells.push(see(middleOf(p)));
    for (const [x, y] of cells) { g.fillStyle = 'rgba(20,50,30,.28)'; g.beginPath(); g.roundRect(x - 0.5, y - 0.38, 1.02, 1.0, 0.2); g.fill(); }
    for (const [x, y] of cells) { g.fillStyle = '#2f7a43'; g.beginPath(); g.roundRect(x - 0.52, y - 0.52, 1.04, 1.04, 0.26); g.fill(); }
    for (const [x, y] of cells) { // leaves
      for (let i = 0; i < 6; i++) disc(g, x - 0.36 + random() * 0.72, y - 0.36 + random() * 0.72, 0.13 + random() * 0.08, i % 2 ? '#3f9455' : '#55ab63');
      if (random() < 0.22) disc(g, x - 0.2 + random() * 0.4, y - 0.2 + random() * 0.4, 0.085, random() < 0.5 ? '#ff86bf' : '#fff');
    }
  }

  /** The line through the body, cut where it goes over the edge or through a hole. */
  function bodyLines() {
    const { body, left: behind, mode } = state;
    const f = begun && !waiting && !state.over && !state.stuck && !reduced.matches ? part : 1;
    const between = (a, b, k) => { const [x0, y0] = middleOf(a); const [x1, y1] = middleOf(b); return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]; };
    const near = (a, b) => { const [x0, y0] = middleOf(a); const [x1, y1] = middleOf(b); return Math.abs(x0 - x1) + Math.abs(y0 - y1) === 1; };
    const cells = behind === body[body.length - 1] ? body : body.concat(behind);
    const lines = [[]];
    cells.forEach((p, i) => {
      const line = lines[lines.length - 1];
      const tail = i === cells.length - 1 && cells !== body;
      if (i === 0) { line.push(near(cells[1], p) ? between(cells[1], p, f) : middleOf(p)); return; }
      const before = cells[i - 1];
      if (near(before, p)) { if (tail) line.push(between(p, before, f)); else line.push(middleOf(p)); return; }
      // It left through a side or a hole: both ends go half a cell on.
      const dir = [0, 1, 2, 3].find((d) => L.ahead(mode, p, d) === before);
      const [dx, dy] = L.STEPS[dir];
      const holes = (L.GARDENS[mode].holes || []).flat().includes(before);
      const [x, y] = middleOf(before);
      if (!holes) line.push([x - dx * 0.6, y - dy * 0.6]);
      if (tail && f > 0.6) return;
      const [u, v] = middleOf(p);
      lines.push([[u + dx * (holes ? 0.9 : 0.6), v + dy * (holes ? 0.9 : 0.6)], [u, v]]);
    });
    return lines.map((line) => line.map(see)).filter((line) => line.length);
  }

  function drawSnake() {
    const lines = bodyLines();
    const paint = (color, width, dash) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = dash ? 'butt' : 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(dash || []);
      for (const line of lines) { ctx.beginPath(); line.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); if (line.length === 1) ctx.lineTo(line[0][0] + 0.001, line[0][1]); ctx.stroke(); }
      ctx.setLineDash([]);
    };
    paint('rgba(20,50,30,.25)', 0.86);
    paint('#a8431a', 0.8);
    paint('#ff8a3c', 0.66);
    paint('#ffd034', 0.62, [0.2, 0.8]);
    paint('rgba(255,255,255,.28)', 0.14);

    const [hx, hy] = lines[0][0];
    const dir = flip ? [1, 0, 3, 2][state.dir] : state.dir;
    const food = state.food >= 0 ? see(middleOf(state.food)) : [99, 99];
    const near = Math.hypot(food[0] - hx, food[1] - hy) < 2.2;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(dir * (Math.PI / 2));
    if ((clock % 1.6 < 0.35 || crash) && !near) { // tongue
      ctx.strokeStyle = '#d6336c';
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.moveTo(0.4, 0);
      ctx.lineTo(0.72, 0);
      ctx.lineTo(0.86, -0.1);
      ctx.moveTo(0.72, 0);
      ctx.lineTo(0.86, 0.1);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0.06, 0, 0.54, 0.47, 0, 0, TURN);
    ctx.fillStyle = '#a8431a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0.06, 0, 0.47, 0.4, 0, 0, TURN);
    ctx.fillStyle = '#ff9a4c';
    ctx.fill();
    if (near) { ctx.beginPath(); ctx.moveTo(0.16, 0); ctx.arc(0.16, 0, 0.44, -0.55, 0.55); ctx.closePath(); ctx.fillStyle = '#8f2338'; ctx.fill(); }
    for (const s of [-1, 1]) {
      disc(ctx, 0.05, s * 0.27, 0.19, '#fff');
      if (crash) { ctx.strokeStyle = '#12323b'; ctx.lineWidth = 0.06; ctx.beginPath(); ctx.moveTo(-0.03, s * 0.27 - 0.08); ctx.lineTo(0.13, s * 0.27 + 0.08); ctx.moveTo(0.13, s * 0.27 - 0.08); ctx.lineTo(-0.03, s * 0.27 + 0.08); ctx.stroke(); } else disc(ctx, 0.11, s * 0.27, 0.1, '#12323b');
    }
    ctx.restore();
  }

  function write(text, x, y, size, fill, align = 'left') { ctx.font = `750 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = fill; ctx.fillText(text, x, y); }

  function draw() {
    const dpr = canvas.dpr || 1;
    const [w, h] = flip ? [L.H, L.W] : [L.W, L.H];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    // Above the garden: how much is eaten, and the hearts.
    const { goal } = garden();
    const y = top - 18;
    S.draw(ctx, 'apple', left + 14, y + 13, 26);
    write(goal ? `${state.eaten} of ${goal}` : `${state.eaten}`, left + 33, y + 1, 21, theme.ink);
    if (goal) for (let i = 0; i < L.HEARTS; i++) { ctx.globalAlpha = i < state.hearts ? 1 : 0.2; S.draw(ctx, 'heart', left + w * cell - 14 - i * 30, y + 13, 27); }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(left, top, w * cell, h * cell, Math.min(16, cell * 0.6));
    ctx.clip();
    ctx.drawImage(ground, left, top, w * cell, h * cell);
    ctx.translate(left + (crash && !reduced.matches ? Math.sin(crash * 60) * Math.max(0, 0.35 - crash) * 14 : 0), top);
    ctx.scale(cell, cell);
    const bob = reduced.matches ? 0 : Math.sin(clock * 4) * 0.05;
    if (state.food >= 0) { const [x, fy] = see(middleOf(state.food)); ctx.beginPath(); ctx.ellipse(x, fy + 0.45, 0.4, 0.12, 0, 0, TURN); ctx.fillStyle = 'rgba(20,50,30,.25)'; ctx.fill(); S.draw(ctx, FOOD[state.eaten % FOOD.length], x, fy + 0.46 - Math.abs(bob), 1.08); }
    if (state.treat) {
      const [x, ty] = see(middleOf(state.treat.p));
      ctx.beginPath();
      ctx.arc(x, ty, 0.66, -Math.PI / 2, -Math.PI / 2 + TURN * (state.treat.t / L.TREAT));
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 0.13;
      ctx.stroke();
      S.draw(ctx, 'cake', x, ty + 0.44, 1.05);
    }
    drawSnake();
    ctx.restore();
    for (const t of texts) {
      const [x, ty] = see(t.at);
      ctx.globalAlpha = Math.min(1, (0.9 - t.t) * 3);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#12323b';
      ctx.font = `800 25px ${FONT}`;
      ctx.textAlign = 'center';
      const [px, py] = [Math.min(left + w * cell - 26, Math.max(left + 26, left + x * cell)), Math.max(top + 16, top + (ty - 0.8 - t.t) * cell)];
      ctx.strokeText(t.text, px, py);
      ctx.fillStyle = '#ffd034';
      ctx.fillText(t.text, px, py);
      ctx.globalAlpha = 1;
    }
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    const going = begun && !waiting && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      crash = 0;
      part += dt / (L.pace(state) * (settings.calm ? 1.55 : 1));
      if (part >= 1) {
        part = Math.min(part - 1, 0.9);
        const events = [];
        L.step(state, events);
        events.forEach(happen);
        if (!begun) part = 0;
      }
    } else if (crash) crash += dt;
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < 0.9);
    draw();
    if (going || texts.length || (crash && crash < 0.6)) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  let finger = null; // where the current swipe started
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button, a')) return;
    e.preventDefault();
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id || !state || state.over || shell.dialogOpen()) return;
    const [dx, dy] = [e.clientX - finger.x, e.clientY - finger.y];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3)); // the finger can stay down and go round corners
    finger.x = e.clientX;
    finger.y = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (finger && e.pointerId === finger.id) finger = null; });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    const dir = { ArrowRight: 0, d: 0, ArrowDown: 1, s: 1, ArrowLeft: 2, a: 2, ArrowUp: 3, w: 3 }[e.key];
    if (dir !== undefined) { e.preventDefault(); if (!e.repeat) steer(dir); } else if (e.key === 'p') wait(!waiting);
  });

  $('restart').addEventListener('click', () => { Sound.drop(); begin(L.newGame(state.mode, (Math.random() * 2 ** 31) | 0)); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && begun && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  for (const name of [...FOOD, 'heart', 'cake']) S.image(name).addEventListener('load', wake);

  readTheme();
  shell.applySettings();
  const { saved } = shell;
  if (saved && saved.state) begin(saved.state, true); else begin(L.newGame(saved ? saved.level - 1 : 0, (Math.random() * 2 ** 31) | 0));
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
