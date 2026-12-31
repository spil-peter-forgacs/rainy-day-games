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
  const { P, C, E, R, range, INK } = S;
  const GIFTS = { wide: 'Wide rainbow', three: 'Three suns', slow: 'Slow', fire: 'Straight through', heart: 'One more heart' };

  /* ---------- Pictures: [svg, x, y, width, height], 100 is one unit ---------- */

  const puff = (color, light, face) => R(-49, -16, 98, 46, color, 22) + C(-27, -8, 21, color) + C(2, -13, 18, color) + C(28, -7, 20, color) + E(-28, -14, 11, 7, light) + E(3, -20, 9, 6, light) + E(29, -13, 10, 6, light) + face;
  const eyes = (y, angry) => C(-12, y, 4.2, INK) + C(12, y, 4.2, INK) + (angry ? S.L(`M-20 ${y - 10}l11 5M20 ${y - 10}l-11 5`, INK, 3.4) + S.L(`M-7 ${y + 12}q7-6 14 0`, INK, 3.4) : S.L(`M-6 ${y + 8}q6 5 12 0`, INK, 3.2));
  const star = (color) => P(`M${range(16).map((i) => { const a = (i * Math.PI) / 8; const q = i % 2 ? 26 : 34; return `${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`; }).join('L')}z`, color);
  const bubble = (inner) => C(0, 0, 40, '#fff') + C(0, 0, 35, '#d6336c') + inner;
  const white = (d, w = 7) => S.L(d, '#fff', w);
  const PICTURES = {
    cloud1: [puff('#f4f8fb', '#ffffff', eyes(6)), -52, -34, 104, 68],
    cloud2: [puff('#aebfce', '#c7d4df', eyes(6)), -52, -34, 104, 68],
    cloud3: [puff('#66788f', '#8194aa', eyes(8, true)), -52, -34, 104, 68],
    rock: [P('M-48 26L-44-8-26-27 6-30 32-24 47-2 48 27 22 31-20 31z', '#8a7c6b') + P('M-44-8L-26-27 6-30 32-24 8-12-18-9z', '#a89a86') + S.L('M-22 6l10 9M14-2l-6 12 12 7', '#6b5f50', 4), -52, -34, 104, 68],
    sun: [star('#ffb52e') + C(0, 0, 24, '#ffd034') + E(-8, -9, 7, 4.5, '#ffe98f', -30) + C(-7, -1, 2.8, INK) + C(8, -1, 2.8, INK) + S.L('M-6 7q7 6 14 0', INK, 2.6), -38, -38, 76, 76],
    fire: [star('#e23b3f') + C(0, 0, 25, '#ff8a3c') + C(-7, -1, 3, INK) + C(8, -1, 3, INK) + S.L('M-6 7q7 6 14 0', INK, 2.6), -38, -38, 76, 76],
    wide: [bubble(white('M-20 0H20M-12-9L-21 0l9 9M12-9L21 0l-9 9')), -42, -42, 84, 84],
    three: [bubble(C(-13, 8, 8.5, '#ffd034') + C(13, 8, 8.5, '#ffd034') + C(0, -13, 8.5, '#ffd034')), -42, -42, 84, 84],
    slow: [bubble(S.G(-2, 17, 0.42, S.thing('snail'))), -42, -42, 84, 84],
    fire2: [bubble(P('M0-23Q20-4 14 10 8 22 0 22-8 22-14 10-16 0-8-8-6 0-2 0 6-8 0-23z', '#ffd034')), -42, -42, 84, 84],
    heart: [bubble(P('M0 19Q-23 1-19-11-10-22 0-9 10-22 19-11 23 1 0 19z', '#fff')), -42, -42, 84, 84],
    life: [S.thing('heart'), -80, -124, 160, 136],
  };

  let level = null;
  let state = null;
  let begun = false;
  let waiting = false;
  let spare = 0;
  let after = 0;
  let area = { x: 0, y: 0, w: 1, h: 1 };
  let u = 30;
  let sprites = {};
  const images = {};
  let view = null; // the landscape behind the clouds
  let total = 1;
  let bits = []; // drops and puffs { x, y, vx, vy, t, kind }
  let texts = [];
  let shake = 0;
  let [clock, last, frame] = [0, 0, 0];
  const held = {};

  const shell = window.createShell({
    store: 'cloud-breaker-v1',
    unit: ['point', 'points'],
    done: 'Sky clear with',
    higher: true,
    settings: { calm: false },
    onLevel: (number) => start(number),
  });
  const { settings } = shell.progress;

  function start(number) {
    level = L.createLevel(number);
    state = L.newGame(level);
    total = state.clouds.filter((c) => !c.rock).length;
    begun = false;
    waiting = false;
    spare = 0;
    after = 0;
    bits = [];
    texts = [];
    const img = new Image();
    const kind = ['day', 'evening', 'day', 'night'][(number - 1) % 4];
    img.src = S.url(S.landscape({ seed: number * 3 + 2, width: 660, height: 990, sky: kind }));
    img.onload = () => { if (view.img === img) { view.done = null; wake(); } };
    view = { img, done: null };
    shell.enter(number);
    shell.save({ level: number });
    shell.say(number === 1 ? 'Slide to move, let go to send the sun up' : level.clouds.some((c) => c.rock) && number < 9 ? 'New: rocks stay where they are' : 'Let go to send the sun up');
    refresh();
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
  function launch() {
    if (!L.launch(state)) return;
    begun = true;
    shell.say('');
    Sound.whoosh();
    refresh();
    wake();
  }

  const NOTES = [392, 440, 494, 523, 587, 659, 698, 784, 880, 988, 1047, 1175];
  let quiet = 0; // when the last wall sound was
  function happen(event) {
    if (event.type === 'wall' || event.type === 'paddle' || event.type === 'rock') { if (clock - quiet > 0.05) { quiet = clock; Sound.tick(); } if (event.type === 'paddle') shell.buzz(5); return; }
    if (event.type === 'hit' || event.type === 'break') {
      Sound.plink(NOTES[Math.min(NOTES.length - 1, state.row - 1)] || 392, 0.18);
      const n = event.type === 'break' ? 7 : 3;
      if (!reduced.matches && bits.length < 160) for (let i = 0; i < n; i++) bits.push({ x: event.x + (Math.random() - 0.5) * 0.8, y: event.y, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2, t: 0, drop: i % 3 > 0 });
      if (event.points > 10 && event.type === 'break') texts.push({ x: event.x, y: event.y, text: `+${event.points}`, t: 0 });
      const left = state.clouds.filter((c) => !c.rock).length;
      if (event.type === 'break' && left % 10 === 0) shell.announce(`${left} clouds left`);
    }
    if (event.type === 'gift') { Sound.merge(6); shell.buzz(14); texts.push({ x: event.x, y: L.PADDLE - 1, text: GIFTS[event.kind], t: 0, big: true }); shell.announce(GIFTS[event.kind]); }
    if (event.type === 'lost') { Sound.nope(); shell.buzz([40, 30, 40]); shake = 0.3; shell.say(`${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left. Let go to send the sun up`); }
    if (event.type === 'over') {
      const mine = state;
      if (event.won) {
        Sound.win();
        shell.buzz([20, 40, 60]);
        setTimeout(() => { if (state === mine) shell.finish(0, { say: `The sun is out, with ${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left.` }); }, 1700);
      } else { Sound.nope(); shake = 0.3; shell.say('No hearts left. Restart to try again'); }
    }
    refresh();
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame && state) { last = 0; frame = requestAnimationFrame(tick); } }
  function layout() {
    if (!level) return;
    const box = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    u = Math.min(box.width / L.W, box.height / L.H, 56);
    area = { w: L.W * u, h: L.H * u };
    area.x = box.left + (box.width - area.w) / 2;
    area.y = box.top + (box.height - area.h) / 2;
    sprites = {};
    view.done = null;
    wake();
  }
  const X = (x) => area.x + x * u;
  const Y = (y) => area.y + y * u;

  function stamp(key, x, y, size = 1, { turn = 0, sx = 1, sy = 1 } = {}) {
    const [svg, px, py, w, h] = PICTURES[key];
    if (!images[key]) {
      const img = new Image();
      img.src = S.url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${px} ${py} ${w} ${h}" width="${w * 3}" height="${h * 3}">${svg}</svg>`);
      img.onload = wake;
      images[key] = img;
    }
    const img = images[key];
    if (!img.complete || !img.naturalWidth) return;
    const k = (u / 100) * size;
    const name = `${key} ${size}`;
    if (!sprites[name]) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * k * canvas.dpr);
      c.height = Math.ceil(h * k * canvas.dpr);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      sprites[name] = c;
    }
    ctx.save();
    ctx.translate(X(x), Y(y));
    if (turn) ctx.rotate(turn);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(sprites[name], px * k, py * k, w * k, h * k);
    ctx.restore();
  }

  function write(text, x, y, size, fill) {
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.26;
    ctx.strokeStyle = INK;
    const half = ctx.measureText(text).width / 2 + 6;
    const at = Math.min(area.x + area.w - half, Math.max(area.x + half, x));
    ctx.strokeText(text, at, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, at, y);
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.save();
    if (shake > 0 && !reduced.matches) ctx.translate(Math.sin(clock * 70) * shake * 14, 0);
    ctx.beginPath();
    ctx.roundRect(area.x, area.y, area.w, area.h, 20);
    ctx.clip();
    if (!view.done && view.img.complete && view.img.naturalWidth) { // drawn once at the right size
      view.done = document.createElement('canvas');
      view.done.width = Math.ceil(area.w * dpr);
      view.done.height = Math.ceil(area.h * dpr);
      view.done.getContext('2d').drawImage(view.img, 0, 0, view.done.width, view.done.height);
    }
    ctx.fillStyle = '#8fb6c9';
    ctx.fillRect(area.x, area.y, area.w, area.h);
    if (view.done) ctx.drawImage(view.done, area.x, area.y, area.w, area.h);
    const gloom = state.clouds.filter((c) => !c.rock).length / total; // the sky brightens with every cloud
    ctx.fillStyle = `rgba(52,68,86,${0.18 + gloom * 0.42 - (state.won ? 0.18 : 0)})`;
    ctx.fillRect(area.x, area.y, area.w, area.h);
    if (!reduced.matches && gloom > 0.02) { // rain
      ctx.beginPath();
      const n = Math.round(40 * gloom);
      for (let i = 0; i < n; i++) { const f = (i * 0.377 + clock * (0.9 + (i % 5) * 0.09)) % 1; const x = area.x + ((i * 0.618) % 1) * area.w; const y = area.y + f * area.h; ctx.moveTo(x, y); ctx.lineTo(x - 2, y + u * 0.45); }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(230,242,248,.4)';
      ctx.stroke();
    }

    for (const c of state.clouds) {
      const t = c.touched === undefined ? 9 : state.t - c.touched;
      const hit = t < 0.18 && !reduced.matches ? Math.sin((t / 0.18) * Math.PI) * 0.16 : 0;
      stamp(c.rock ? 'rock' : `cloud${c.hits}`, c.x, c.y, 0.97, { sx: 1 + hit, sy: 1 - hit });
      if (c.gift) { ctx.beginPath(); ctx.arc(X(c.x + 0.36), Y(c.y - 0.2), u * 0.13, 0, TURN); ctx.fillStyle = '#d6336c'; ctx.fill(); ctx.lineWidth = u * 0.05; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    }
    for (const b of bits) {
      ctx.globalAlpha = Math.max(0, 1 - b.t / 0.8);
      ctx.beginPath();
      ctx.arc(X(b.x), Y(b.y), u * (b.drop ? 0.07 : 0.16 * (1 + b.t)), 0, TURN);
      ctx.fillStyle = b.drop ? '#7fc4f2' : '#ffffff';
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const g of state.gifts) stamp(g.kind === 'fire' ? 'fire2' : g.kind, g.x, g.y, 0.92, { turn: reduced.matches ? 0 : Math.sin(clock * 3 + g.x) * 0.15 });

    // The paddle is a rainbow.
    const top = Y(L.PADDLE);
    const [a, b] = [X(state.x - state.half), X(state.x + state.half)];
    const high = u * 0.46;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(a, top, b - a, high, high / 2);
    ctx.fillStyle = INK;
    ctx.shadowColor = 'rgba(10,30,40,.45)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(a + 2, top + 2, b - a - 4, high - 4, high / 2);
    ctx.clip();
    ['#e23b3f', '#ff9a3c', '#ffd034', '#4fb05a', '#3f8fe5', '#8f5fe0'].forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(a, top + 2 + ((high - 4) / 6) * i, b - a, (high - 4) / 6 + 1); });
    ctx.restore();
    if (state.suns.some((s) => s.held !== null) && !state.over) { // where it will fly
      const sun = state.suns[0];
      ctx.beginPath();
      for (let i = 1; i < 6; i++) { const x = X(sun.x + i * 0.42 * Math.sin(0.25)); const y = Y(sun.y - i * 0.42 * Math.cos(0.25) - 0.1); ctx.moveTo(x + u * 0.06, y); ctx.arc(x, y, u * 0.06, 0, TURN); }
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fill();
    }
    for (const s of state.suns) {
      ctx.beginPath();
      ctx.arc(X(s.x), Y(s.y), u * 0.55, 0, TURN);
      ctx.fillStyle = state.fire ? 'rgba(255,120,60,.3)' : 'rgba(255,226,120,.3)';
      ctx.fill();
      stamp(state.fire ? 'fire' : 'sun', s.x, s.y, 0.92, { turn: reduced.matches ? 0 : s.held === null ? clock * 1.5 : 0 });
    }
    for (const t of texts) { ctx.globalAlpha = Math.min(1, (1 - t.t) * 3); write(t.text, X(t.x), Y(t.y) - t.t * u, t.big ? Math.max(18, u * 0.62) : Math.max(14, u * 0.46), '#ffd034'); ctx.globalAlpha = 1; }
    const shown = Math.min(5, Math.max(L.HEARTS, state.hearts));
    for (let i = 0; i < shown; i++) { ctx.globalAlpha = i < state.hearts ? 1 : 0.25; stamp('life', L.W - 0.45 - i * 0.72, 0.84, 0.72); }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    const going = !waiting && !state.over && !document.hidden && !shell.dialogOpen();
    if (going) {
      state.aim += ((held.ArrowRight || held.d ? 1 : 0) - (held.ArrowLeft || held.a ? 1 : 0)) * 12 * dt;
      const events = [];
      for (spare += settings.calm ? dt * 0.68 : dt; spare >= L.STEP; spare -= L.STEP) L.step(level, state, events);
      events.forEach(happen);
    }
    if (state.over) after += dt;
    if (state.won && after < 1.6 && !reduced.matches && bits.length < 120) bits.push({ x: Math.random() * L.W, y: Math.random() * 6, vx: 0, vy: -1, t: 0, drop: false });
    shake = Math.max(0, shake - dt);
    for (const b of bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.drop) b.vy += 16 * dt; }
    bits = bits.filter((b) => b.t < 0.8);
    for (const t of texts) t.t += dt;
    texts = texts.filter((t) => t.t < 1);
    draw();
    const lively = bits.length || texts.length || shake || (state.over && after < 2);
    if ((going && (begun || !reduced.matches)) || lively) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  let finger = null;
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    finger = { id: e.pointerId, x: e.clientX, woke: waiting };
    if (waiting) wait(false);
    wake();
  });
  window.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id || waiting || state.over) return;
    state.aim += ((e.clientX - finger.x) / u) * 1.3;
    state.aim = Math.min(L.W, Math.max(0, state.aim));
    finger.x = e.clientX;
    wake();
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const { woke } = finger;
    finger = null;
    if (type === 'pointerup' && !woke && !state.over && !waiting) launch();
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || state.over) return;
    if (e.key === 'p' && !e.repeat) { wait(!waiting); return; }
    if ((e.key === ' ' || e.key === 'ArrowUp') && !(e.key === ' ' && e.target.closest('button, a'))) { e.preventDefault(); if (waiting) wait(false); else launch(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) return;
    e.preventDefault();
    held[e.key] = true;
    if (waiting) wait(false);
    wake();
  });
  document.addEventListener('keyup', (e) => { held[e.key] = false; });

  $('restart').addEventListener('click', () => { Sound.drop(); start(level.number); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && begun && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { rest(); wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); else wake(); });

  shell.applySettings();
  start(shell.saved ? shell.saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
