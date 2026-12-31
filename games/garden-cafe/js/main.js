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
  const NAMES = { cup: 'tea', cake: 'cake', pumpkin: 'pumpkin soup' };
  const nameOf = (food) => NAMES[food] || food;
  // Sizes in the drawing: the cafe is W wide, the kitchen lies below it or beside it.
  const [W, ROOM, KITCHEN] = [10, 6.9, 6.75];

  let level = null;
  let state = null;
  let goal = 0;
  let begun = false; // the day starts with the first tap
  let waiting = false;
  let spare = 0;
  let unit = 40;
  let left = 0;
  let top = 0;
  let side = false;
  let spots = []; // what can be tapped: { x, y, w, h, act }
  let flights = [];
  let texts = [];
  let shakes = {}; // things that say no
  let theme = {};
  let clock = 0;
  let last = 0;
  let frame = 0;

  const shell = window.createShell({
    store: 'garden-cafe-v1',
    unit: ['coin', 'coins'],
    done: 'You earned',
    higher: true,
    settings: { calm: false },
    onLevel: (number) => startDay(number),
  });
  const { settings } = shell.progress;

  function startDay(number) {
    level = L.createDay(number);
    goal = L.goalOf(level);
    state = L.newGame(level);
    begun = false;
    waiting = false;
    spare = 0;
    flights = [];
    texts = [];
    shakes = {};
    shell.enter(number);
    shell.save({ level: number });
    layout();
    refresh();
    const { cooked, burns, spots: many } = level.shape;
    const before = L.createDay(Math.max(1, number - 1)).shape;
    const fresh = cooked.find((f) => !before.cooked.includes(f));
    shell.say(number === 1 ? 'Tap food for the tray, then tap the guest'
      : fresh ? `New: ${nameOf(fresh)}! Tap to make it, tap again when it is ready`
        : burns && !before.burns ? 'New: what waits too long gets burnt' : many > before.spots ? 'New: two of everything at a time' : `Day ${number}. Tap to open`);
    wake();
  }

  function refresh() {
    shell.setMoves(state.coins);
    $('restart').disabled = !begun;
    $('pause').disabled = !begun || waiting || state.over;
  }

  function wait(on) {
    if (state.over || !begun) return;
    waiting = on;
    shell.say(on ? 'Taking a break. Tap to go on.' : '');
    refresh();
    wake();
  }

  /* ---------- Playing ---------- */

  const no = (key) => { shakes[key] = 0.3; Sound.nope(); wake(); };
  const fly = (food, from, to) => { if (!reduced.matches) flights.push({ food, from, to, t: 0 }); };

  function take(food, from) {
    if (state.tray.length >= L.TRAY) { no('tray'); return; }
    fly(food, from, trayAt(state.tray.length));
    L.take(state, food);
    Sound.pick();
    shell.buzz(7);
    shell.announce(`${nameOf(food)} on the tray`);
  }
  function use(k, from) {
    const { food } = state.machines[k];
    const n = state.tray.length;
    const did = L.use(level, state, k);
    if (!did) { no(n >= L.TRAY && state.machines[k].spots.some((t) => L.isReady(state.machines[k], t)) ? 'tray' : `m${k}`); return; }
    if (did === 'take') { fly(food, from, trayAt(n)); Sound.pick(); } else if (did === 'clean') Sound.whoosh(); else Sound.tick();
    shell.buzz(7);
    shell.announce(did === 'take' ? `${nameOf(food)} on the tray` : did === 'start' ? `making ${nameOf(food)}` : 'thrown away');
  }
  function drop(i) { if (L.drop(state, i)) { Sound.drop(); shell.announce('Taken off the tray'); } }
  function serve(seat) {
    const events = [];
    const given = L.serve(level, state, seat, events);
    if (!given.length) { if (state.seats[seat] && state.seats[seat].gone === undefined) no(`g${seat}`); return; }
    given.forEach((food, i) => fly(food, trayAt(i), [seatX(seat), 5]));
    Sound.pop(given.length + 1);
    shell.buzz(12);
    events.forEach(happen);
    refresh();
  }

  function happen(event) {
    if (event.type === 'happy') {
      Sound.merge(5 + event.tip);
      texts.push({ x: seatX(event.seat), y: 3, text: `+${event.coins}`, t: 0 });
      shell.announce(`Happy guest, ${event.coins} coins.`);
    }
    if (event.type === 'angry') { Sound.nope(); shell.buzz(40); texts.push({ x: seatX(event.seat), y: 3, text: 'Too late', t: 0, small: true }); shell.announce('A guest has left.'); }
    if (event.type === 'guest') { Sound.plink(880, 0.16); shell.announce(`${event.who} at seat ${event.seat + 1} wants ${event.wants.map(nameOf).join(', ')}`); }
    if (event.type === 'ready') { Sound.plink(1175, 0.2); shell.announce(`${nameOf(event.food)} is ready`); }
    if (event.type === 'burnt') { Sound.drop(); shell.announce(`${nameOf(event.food)} is burnt`); }
    if (event.type === 'over') {
      refresh();
      const mine = state;
      const lost = state.lost ? `${state.lost} left without eating.` : 'Everybody was happy!';
      if (state.coins >= goal) {
        Sound.win();
        shell.buzz([20, 40, 60]);
        setTimeout(() => { if (state === mine) shell.finish(L.robot(level).coins, { say: `${lost} The computer got ${L.robot(level).coins}.` }); }, 1100);
      } else shell.say(`${state.coins} of ${goal} coins. Restart to try again`);
    }
  }

  /* ---------- Places ---------- */

  const seatX = (i) => ((i + 0.5) * W) / level.shape.seats;
  const kitchen = () => (side ? [W + 0.4, 0.1] : [0, ROOM + 0.15]);
  const trayAt = (i) => { const [x, y] = kitchen(); return [x + W / 2 + (i - 1) * 1.75, y + 1.36]; };
  function machineAt(k) { const [x, y] = kitchen(); const n = state.machines.length; const w = Math.min(4.6, (W - 0.2 * (n - 1)) / n); return { x: x + W / 2 - (n * w + (n - 1) * 0.2) / 2 + k * (w + 0.2), y: y + 1.95, w, h: 2.5 }; }
  function shelfAt(k) { const [x, y] = kitchen(); const n = level.shape.shelf.length; const w = Math.min(2.6, (W - 0.16 * (n - 1)) / n); return { x: x + W / 2 - (n * w + (n - 1) * 0.16) / 2 + k * (w + 0.16), y: y + (state.machines.length ? 4.65 : 2.4), w, h: 1.95 }; }

  function layout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    const [w1, h1, w2, h2] = [W, ROOM + KITCHEN, W * 2 + 0.4, ROOM + 0.1];
    const below = Math.min(area.width / w1, area.height / h1);
    const beside = Math.min(area.width / w2, area.height / h2);
    side = beside > below;
    unit = Math.min(Math.max(below, beside), 64);
    left = area.left + (area.width - unit * (side ? w2 : w1)) / 2;
    top = area.top + (area.height - unit * (side ? h2 : h1)) / 2;
    spots = [];
    for (let i = 0; i < level.shape.seats; i++) spots.push({ x: seatX(i) - W / level.shape.seats / 2, y: 0.4, w: W / level.shape.seats, h: ROOM - 0.4, act: () => serve(i) });
    for (let i = 0; i < L.TRAY; i++) { const [x, y] = trayAt(i); spots.push({ x: x - 0.87, y: y - 1.2, w: 1.74, h: 1.6, act: () => drop(i) }); }
    state.machines.forEach((_, k) => { const m = machineAt(k); spots.push({ ...m, act: () => use(k, [m.x + m.w / 2, m.y + 1.7]) }); });
    level.shape.shelf.forEach((food, k) => { const m = shelfAt(k); spots.push({ ...m, act: () => take(food, [m.x + m.w / 2, m.y + 1.4]) }); });
    wake();
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    theme = { ink: v('--ink'), bg: v('--bg'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), accent: v('--accent'), wall: v('--wall'), wall2: v('--wall2') };
    wake();
  }

  const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
  const oval = (x, y, rx, ry, fill) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
  const box = (x, y, w, h, r, fill) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); };
  function write(text, x, y, size, fill, align = 'center') { ctx.font = `750 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = fill; ctx.fillText(text, x, y); }
  const jolt = (key) => (shakes[key] ? Math.sin(shakes[key] * 60) * 0.12 : 0);

  function drawRoom() {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, W, ROOM, 0.35);
    ctx.clip();
    ctx.fillStyle = theme.wall;
    ctx.fillRect(0, 0, W, ROOM);
    ctx.fillStyle = theme.wall2;
    for (let i = 0; i < 9; i++) ctx.fillRect(i * 1.2 + 0.15, 0, 0.55, ROOM);
    for (let i = 0; i < 10; i++) { // the awning
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 1, 0);
      ctx.lineTo(i + 1, 0.45);
      ctx.arc(i + 0.5, 0.45, 0.5, 0, Math.PI);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? '#fffaf0' : '#d9534f';
      ctx.fill();
    }
    state.seats.forEach((g, i) => { if (g) drawGuest(g, i); });
    ctx.fillStyle = '#a9713f'; // the counter
    ctx.fillRect(0, ROOM - 0.95, W, 0.95);
    ctx.fillStyle = '#c58d56';
    ctx.fillRect(0, ROOM - 1.05, W, 0.26);
    ctx.fillStyle = 'rgba(60,30,20,.16)';
    for (let i = 1; i < 7; i++) ctx.fillRect(i * 1.45, ROOM - 0.78, 0.04, 0.8);
    // Coins and goal, and how many guests are still to come.
    const part = Math.min(1, state.coins / goal);
    box(0.3, ROOM - 0.62, 5.4, 0.46, 0.23, 'rgba(60,30,20,.35)');
    if (part > 0) box(0.3, ROOM - 0.62, Math.max(0.46, 5.4 * part), 0.46, 0.23, part === 1 ? '#6fc06a' : '#ffc021');
    write(`${state.coins} / ${goal} coins`, 3, ROOM - 0.38, 0.34, part > 0.45 ? '#12323b' : '#fff');
    const todo = level.guests.length - state.next;
    if (todo) write(`${todo} to come`, W - 0.35, ROOM - 0.38, 0.36, '#fff', 'right');
    ctx.restore();
  }

  function drawGuest(g, i) {
    const x = seatX(i);
    const going = g.gone !== undefined ? g.gone / L.LEAVE : 0;
    const come = reduced.matches ? 1 : Math.min(1, g.waited / 0.3 + (g.gone !== undefined ? 1 : 0));
    const mood = L.moodOf(level, g);
    const wide = W / level.shape.seats;
    const size = Math.min(2.55, wide * 0.92);
    const hop = g.gone !== undefined && !g.angry && !reduced.matches ? Math.abs(Math.sin(going * Math.PI * 2)) * 0.35 : 0;
    const fidget = mood < 0.3 && !g.gone && !reduced.matches ? Math.sin(clock * 16) * 0.04 : 0;
    ctx.save();
    ctx.globalAlpha = g.gone !== undefined ? Math.max(0, 1 - Math.max(0, going - 0.5) * 2) : 1;
    S.draw(ctx, g.who, x + fidget + jolt(`g${i}`), ROOM - 0.85 + (1 - come) * 1.6 - hop + (g.angry ? going * 0.8 : 0), size);
    if (g.gone === undefined && come === 1) { // the wish
      const n = g.wants.length;
      const w = Math.min(wide - 0.14, 0.55 + n * 0.98);
      const [bx, by] = [Math.max(0.08, Math.min(W - w - 0.08, x - w / 2)), 1.08];
      box(bx, by, w, 1.62, 0.32, '#fffdf8');
      ctx.beginPath();
      ctx.moveTo(x - 0.2, by + 1.58);
      ctx.lineTo(x, by + 1.92);
      ctx.lineTo(x + 0.2, by + 1.58);
      ctx.fillStyle = '#fffdf8';
      ctx.fill();
      const tray = state.tray.slice();
      const step = (w - 0.3) / n;
      g.wants.forEach((food, k) => {
        const fx = bx + 0.15 + step * (k + 0.5);
        const have = tray.indexOf(food);
        if (have >= 0) { tray.splice(have, 1); disc(fx, by + 0.62, Math.min(0.5, step * 0.52), '#bfe5b5'); } // lies on the tray already
        S.draw(ctx, food, fx, by + 1.08, Math.min(0.98, step * 0.98));
      });
      box(bx + 0.18, by + 1.26, w - 0.36, 0.17, 0.085, '#e3e0d6');
      box(bx + 0.18, by + 1.26, Math.max(0.17, (w - 0.36) * mood), 0.17, 0.085, mood > 0.55 ? '#57ad55' : mood > 0.28 ? '#f0a020' : '#e23b3f');
    }
    if (g.gone !== undefined && !g.angry) S.draw(ctx, 'heart', x + 0.75, ROOM - 3.2 - going * 0.7, 0.75);
    ctx.restore();
  }

  function drawKitchen() {
    const [kx, ky] = kitchen();
    const shift = jolt('tray');
    oval(kx + W / 2 + shift, ky + 1.28, 3.15, 0.5, '#8d9aa0');
    oval(kx + W / 2 + shift, ky + 1.2, 3.15, 0.48, '#c3ced3');
    oval(kx + W / 2 + shift, ky + 1.18, 2.85, 0.38, '#dbe3e6');
    for (let i = 0; i < L.TRAY; i++) {
      const [x, y] = trayAt(i);
      if (state.tray[i] && !flights.some((f) => f.to[0] === x && f.to[1] === y)) S.draw(ctx, state.tray[i], x + shift, y, 1.35);
      else if (!state.tray[i]) oval(x + shift, y - 0.17, 0.5, 0.14, '#c3ced3');
    }
    state.machines.forEach((m, k) => drawMachine(m, k));
    level.shape.shelf.forEach((food, k) => {
      const { x, y, w, h } = shelfAt(k);
      box(x, y, w, h, 0.28, theme.panel);
      S.draw(ctx, food, x + w * 0.36, y + h * 0.66, Math.min(1.15, w * 0.62));
      S.draw(ctx, food, x + w * 0.66, y + h * 0.7, Math.min(1.15, w * 0.62));
      box(x + 0.1, y + h * 0.62, w - 0.2, h * 0.32, 0.1, '#c98f52');
      ctx.fillStyle = '#a3703c';
      ctx.fillRect(x + 0.1, y + h * 0.77, w - 0.2, 0.06);
    });
  }

  function drawMachine(m, k) {
    const { x, y, w, h } = machineAt(k);
    const shift = jolt(`m${k}`);
    const { time } = L.COOKED[m.food];
    box(x + shift, y, w, h, 0.3, theme.panel);
    if (m.food === 'cup') { // a stove with a kettle
      S.draw(ctx, 'teapot', x + w * 0.5 + shift, y + 1.08, Math.min(1.15, w * 0.3));
      box(x + 0.25 + shift, y + 1.06, w - 0.5, 0.17, 0.08, '#5d6b78');
    } else if (m.food === 'cake') { // an oven
      box(x + 0.25 + shift, y + 0.18, w - 0.5, 1.05, 0.14, '#5d6b78');
      const hot = m.spots.some((t) => t !== null && t < time);
      box(x + 0.55 + shift, y + 0.45, w - 1.1, 0.66, 0.1, hot ? '#ffb84a' : '#2b3a42');
      for (let i = 0; i < 3; i++) disc(x + w / 2 + (i - 1) * 0.4 + shift, y + 0.31, 0.07, '#dfe6ea');
    } else { // a big pot
      const bubble = m.spots.some((t) => t !== null && t < time);
      box(x + w * 0.2 + shift, y + 0.42, w * 0.6, 0.8, 0.26, '#4a5a66');
      oval(x + w / 2 + shift, y + 0.45, w * 0.32, 0.15, '#7d8e9a');
      oval(x + w / 2 + shift, y + 0.45, w * 0.27, 0.1, '#f0922e');
      if (bubble && !reduced.matches) for (let i = 0; i < 3; i++) disc(x + w * (0.38 + i * 0.12) + shift, y + 0.4 - ((clock * 0.9 + i * 0.35) % 1) * 0.35, 0.06, '#ffd9a0');
    }
    m.spots.forEach((t, i) => {
      const cx = x + (w * (i + 1)) / (m.spots.length + 1) + (m.spots.length > 1 ? (i - 0.5) * w * 0.1 : 0) + shift;
      const cy = y + 1.84;
      disc(cx, cy, 0.52, theme.bg);
      if (t === null) { write('+', cx, cy + 0.03, 0.62, theme.muted); return; }
      const ready = L.isReady(m, t);
      const burnt = L.isBurnt(level, m, t);
      const hop = ready && !burnt && !reduced.matches ? Math.abs(Math.sin(clock * 6)) * 0.12 : 0;
      ctx.save();
      if (!ready) ctx.globalAlpha = 0.35;
      if (burnt) ctx.filter = 'brightness(.25)';
      S.draw(ctx, m.food, cx - (m.food === 'cup' ? 0.06 : 0), cy + 0.36 - hop, 0.92);
      ctx.restore();
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.11;
      ctx.beginPath();
      if (!ready) { ctx.strokeStyle = '#f0a020'; ctx.arc(cx, cy, 0.54, -Math.PI / 2, -Math.PI / 2 + (TURN * t) / time); } else if (!burnt) {
        ctx.strokeStyle = level.shape.burns && t - time > L.BURN * 0.55 ? '#e23b3f' : '#57ad55';
        ctx.arc(cx, cy, 0.54, -Math.PI / 2, -Math.PI / 2 + TURN * (level.shape.burns ? 1 - (t - time) / L.BURN : 0.9999));
      }
      ctx.stroke();
    });
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
    drawRoom();
    drawKitchen();
    for (const f of flights) {
      const e = f.t / 0.2;
      S.draw(ctx, f.food, f.from[0] + (f.to[0] - f.from[0]) * e, f.from[1] + (f.to[1] - f.from[1]) * e - Math.sin(e * Math.PI) * 0.7, 1.35);
    }
    for (const t of texts) {
      ctx.globalAlpha = Math.min(1, (1.1 - t.t) * 3);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.2;
      ctx.strokeStyle = '#12323b';
      ctx.font = `750 ${t.small ? 0.5 : 0.95}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(t.text, t.x, t.y - t.t);
      ctx.fillStyle = t.small ? '#fff' : '#ffd034';
      ctx.fillText(t.text, t.x, t.y - t.t);
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    const going = begun && !waiting && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      spare += settings.calm ? dt * 0.62 : dt;
      const events = [];
      while (spare >= L.STEP) { spare -= L.STEP; L.step(level, state, events); }
      events.forEach(happen);
    }
    for (const f of flights) f.t += dt;
    flights = flights.filter((f) => f.t < 0.2);
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < 1.1);
    for (const key of Object.keys(shakes)) { shakes[key] -= dt; if (shakes[key] <= 0) delete shakes[key]; }
    draw();
    if (going || flights.length || texts.length || Object.keys(shakes).length) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  function open() { // the first tap opens the cafe
    begun = true;
    Sound.plink(660, 0.3);
    shell.say(level.day === 1 ? 'Tap food for the tray, then tap the guest' : '');
    refresh();
    wake();
  }

  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    if (!begun) { open(); return; }
    if (waiting) { wait(false); return; }
    const [x, y] = [(e.clientX - left) / unit, (e.clientY - top) / unit];
    const spot = spots.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h);
    if (!spot) return;
    if (level.day === 1 && state.happy) shell.say('');
    spot.act();
    wake();
  });
  // Keys: 1 to 4 the guests, Q W E R T the shelf, A S D the machines, Backspace empties the tray from the end.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button, a')) return;
    if (key === 'p') { wait(!waiting); return; }
    if (!begun && key === ' ') { e.preventDefault(); open(); return; }
    if (waiting && key === ' ') { e.preventDefault(); wait(false); return; }
    if (!begun || waiting) return;
    if (key >= '1' && key <= String(level.shape.seats)) serve(key - 1);
    const food = 'qwert'.indexOf(key);
    if (food >= 0 && level.shape.shelf[food]) { const m = shelfAt(food); take(level.shape.shelf[food], [m.x + m.w / 2, m.y + 1.4]); }
    const machine = 'asd'.indexOf(key);
    if (machine >= 0 && state.machines[machine]) { const m = machineAt(machine); use(machine, [m.x + m.w / 2, m.y + 1.7]); }
    if (key === 'backspace') drop(state.tray.length - 1);
    wake();
  });

  $('restart').addEventListener('click', () => { Sound.drop(); startDay(level.day); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && begun && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  for (const name of [...L.SHELF, ...Object.keys(L.COOKED), ...L.GUESTS, 'heart', 'teapot']) S.image(name).addEventListener('load', wake);

  readTheme();
  shell.applySettings();
  startDay(shell.saved ? shell.saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
