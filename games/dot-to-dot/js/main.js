/* The sheet with its points and input. Menus, times and saving live in shared/shell.js. */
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
  const NOTES = [392, 440, 494, 523, 587, 659, 698, 784, 880, 988, 1047];
  const COLOURS = ['#ff8a3c', '#4a8fe8', '#e8558f', '#3aa76d', '#8f5fe0', '#ffd034'];
  const INK = '#2f4a6b';

  let level = null;
  let done = 0; // points connected so far
  let hints = 0;
  let hinted = false;
  let won = false;
  let cursor = -1; // for the keyboard
  let spots = []; // { x, y, lx, ly, text } on the screen
  let frames = []; // where each drawing lies: { x, y, k }
  let sheet = { x: 0, y: 0, w: 1, h: 1 };
  let fontSize = 15;
  let pen = 1; // how much of the newest line is drawn
  let shown = []; // seconds since a drawing was finished
  let shake = null; // { k, t }
  let party = 0;
  let [clock, last, frame] = [0, 0, 0];

  const shell = window.createShell({ store: 'dot-to-dot-v1', unit: ['second', 'seconds'], done: 'Drawn in', timed: true, onLevel: (number) => startLevel(number) });
  window.onpagehide = () => save();
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    done = saved ? Math.min(saved.done, level.total - 1) : 0;
    hints = saved ? saved.hints : 0;
    hinted = false;
    won = false;
    cursor = -1;
    pen = 1;
    party = 0;
    shake = null;
    const at = L.where(level, done);
    shown = level.things.map((_, i) => (i < at.thing ? 9 : -1));
    shell.enter(number);
    shell.setMoves(saved ? saved.time : 0);
    layout();
    save();
    if (done) return;
    const { step, down } = level;
    const first = labelOf(0);
    if (number === 1) shell.say('Slide from 1 to 2, then on and on');
    else if (step > 1 || down) shell.say(`Begin at ${first} and count ${down ? 'down' : 'on'}${step > 1 ? ` in steps of ${step}` : ''}`);
    else if (level.things.length > 1 && number < 20) shell.say('Now there is more than one picture');
  }
  function save() { if (level && !won) shell.save({ level: level.number, done, hints, time: shell.time() }); }
  const labelOf = (k) => { const { thing, point } = L.where(level, k); return level.things[thing].labels[point]; };

  /* ---------- Playing ---------- */

  function connect() {
    const { thing, point } = L.where(level, done);
    const { points, name } = level.things[thing];
    done++;
    hinted = false;
    pen = point ? 0 : 1;
    Sound.plink(NOTES[(done - 1) % NOTES.length], 0.22);
    shell.buzz(7);
    if (done > 1) shell.say('');
    won = done === level.total;
    if (point === points.length - 1) {
      shown[thing] = 0;
      setTimeout(() => { Sound.merge(6); }, 220);
      shell.announce(`It is ${L.nameOf(name)}!`);
    } else shell.announce(`${labelOf(done - 1)} connected.`);
    if (won) finish(); else save();
    wake();
  }

  function finish() {
    shell.stopClock();
    shell.save({ level: level.number + 1, done: 0, hints: 0, time: 0 });
    const mine = level;
    const names = level.things.map((thing) => L.nameOf(thing.name));
    const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
    shell.say(`It’s ${all}!`);
    setTimeout(() => { if (level === mine) { party = 0.001; Sound.win(); shell.buzz([20, 40, 60]); wake(); } }, 700);
    setTimeout(() => { if (level === mine && won) shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '', say: `It’s ${all}!` }); }, reduced.matches ? 1600 : 3400);
  }

  /** The first press marks the next point, the second one goes there. */
  function hint() {
    if (won) return;
    if (hinted) { connect(); return; }
    hinted = true;
    hints++;
    shell.say(`${labelOf(done)} is here`);
    shell.announce(`Hint: ${labelOf(done)} is marked. Press Hint again to connect it.`);
    save();
    wake();
  }

  /* ---------- Where everything lies ---------- */

  function layout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    const n = level.things.length;
    const wide = area.width > area.height;
    const [cols, rows] = n === 1 ? [1, 1] : n === 2 ? (wide ? [2, 1] : [1, 2]) : [2, 2];
    const [aw, ah] = [Math.min(area.width, 1000), area.height];
    const [cw, ch] = [aw / cols, ah / rows];
    const edge = Math.min(34, cw * 0.09);
    frames = level.things.map((thing, i) => {
      const xs = thing.line.map((p) => p[0]);
      const ys = thing.line.map((p) => p[1]);
      const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      return { box: [x0, y0, x1, y1], k: Math.min((cw - 2 * edge) / (x1 - x0), (ch - 2 * edge) / (y1 - y0), 5.2), col: i % cols, row: Math.floor(i / cols) };
    });
    const high = Array.from({ length: rows }, (_, r) => Math.max(...frames.filter((f) => f.row === r).map((f) => (f.box[3] - f.box[1]) * f.k)) + 2 * edge);
    const tall = high.reduce((a, b) => a + b, 0);
    const wideOf = Array.from({ length: cols }, (_, c) => Math.max(...frames.filter((f) => f.col === c).map((f) => (f.box[2] - f.box[0]) * f.k)) + 2 * edge);
    const across = wideOf.reduce((a, b) => a + b, 0);
    sheet = { w: Math.max(across, Math.min(aw, 330)), h: tall };
    sheet.x = area.left + (area.width - sheet.w) / 2;
    sheet.y = area.top + (area.height - tall) / 2;
    for (const f of frames) {
      const top = high.slice(0, f.row).reduce((a, b) => a + b, 0);
      const x = sheet.x + (sheet.w - across) / 2 + wideOf.slice(0, f.col).reduce((a, b) => a + b, 0) + wideOf[f.col] / 2;
      f.x = x - ((f.box[0] + f.box[2]) / 2) * f.k;
      f.y = sheet.y + top + high[f.row] / 2 - ((f.box[1] + f.box[3]) / 2) * f.k;
    }
    spots = level.things.flatMap((thing, i) => thing.points.map((p, j) => ({ x: frames[i].x + thing.line[p][0] * frames[i].k, y: frames[i].y + thing.line[p][1] * frames[i].k, text: String(thing.labels[j]), thing: i })));
    let near = 99;
    spots.forEach((a, i) => { for (const b of spots.slice(0, i)) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); });
    fontSize = Math.max(12.5, Math.min(18, near * 0.62));
    // Each number goes where it covers no point, no other number and not much of the outline.
    const curves = level.things.map((thing, i) => thing.line.filter((_, k) => k % 3 === 0).map(([x, y]) => [frames[i].x + x * frames[i].k, frames[i].y + y * frames[i].k]));
    const placed = [];
    for (const s of spots) {
      const [w, h] = [s.text.length * fontSize * 0.6, fontSize * 0.9];
      let best = Infinity;
      for (let a = 0; a < 16; a++) for (const away of [0, 5]) {
        const [cos, sin] = [Math.cos((a * TURN) / 16), Math.sin((a * TURN) / 16)];
        const x = s.x + cos * (w / 2 + 7 + away);
        const y = s.y + sin * (h / 2 + 7 + away);
        const touch = (px, py, r) => Math.abs(px - x) < w / 2 + r && Math.abs(py - y) < h / 2 + r;
        let cost = away * 0.3;
        for (const o of spots) if (o !== s && touch(o.x, o.y, 5)) cost += 30;
        for (const o of placed) if (Math.abs(o.x - x) < (o.w + w) / 2 + 2 && Math.abs(o.y - y) < (o.h + h) / 2 + 1) cost += 40;
        for (const [px, py] of curves[s.thing]) if (touch(px, py, 1)) cost += 1.5;
        if (x - w / 2 < sheet.x + 3 || x + w / 2 > sheet.x + sheet.w - 3 || y - h / 2 < sheet.y + 3 || y + h / 2 > sheet.y + sheet.h - 3) cost += 60;
        if (cost < best) { best = cost; s.lx = x; s.ly = y; }
      }
      placed.push({ x: s.lx, y: s.ly, w, h });
    }
    wake();
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame && level) { last = 0; frame = requestAnimationFrame(tick); } }

  function drawLine(i, count) { // the outline of a thing through its first `count` points
    const { line, points } = level.things[i];
    if (count < 2) return;
    const f = frames[i];
    const whole = count === points.length;
    const newest = L.where(level, done - 1).thing === i;
    let to = whole ? line.length : points[count - 1];
    if (newest && pen < 1) { const from = points[count - 2]; to = from + (to - from) * pen; }
    ctx.beginPath();
    for (let k = 0; k <= to; k++) { const [x, y] = line[k % line.length]; if (k) ctx.lineTo(f.x + x * f.k, f.y + y * f.k); else ctx.moveTo(f.x + x * f.k, f.y + y * f.k); }
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(sheet.x, sheet.y, sheet.w, sheet.h, 20);
    ctx.fillStyle = '#fffdf4';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = '#dbe8f3'; // squared paper
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = sheet.x + 24; x < sheet.x + sheet.w; x += 24) { ctx.moveTo(x, sheet.y); ctx.lineTo(x, sheet.y + sheet.h); }
    for (let y = sheet.y + 24; y < sheet.y + sheet.h; y += 24) { ctx.moveTo(sheet.x, y); ctx.lineTo(sheet.x + sheet.w, y); }
    ctx.stroke();

    const now = done ? L.where(level, done - 1) : { thing: -1, point: -1 };
    level.things.forEach((thing, i) => {
      const f = frames[i];
      const t = shown[i];
      if (i < now.thing || (i === now.thing && t < 0.45)) { ctx.globalAlpha = t < 0 ? 1 : Math.max(0, 1 - Math.max(0, t - 0.2) * 4); drawLine(i, i < now.thing ? thing.points.length : now.point + 1); ctx.globalAlpha = 1; }
      if (t > 0.15) {
        const k = reduced.matches ? 1 : Math.min(1, (t - 0.15) / 0.35);
        const pop = 1 + Math.sin(k * Math.PI) * 0.09;
        const beat = party && !reduced.matches && party < 4.2 ? party * 2.2 + i * 0.5 : 0;
        const [mx, my] = [f.x + ((f.box[0] + f.box[2]) / 2) * f.k, f.y + f.box[3] * f.k];
        ctx.globalAlpha = k;
        ctx.save();
        ctx.translate(mx, my - (beat ? Math.abs(Math.sin(beat * Math.PI)) * 13 : 0));
        if (beat) ctx.rotate(Math.sin(beat * Math.PI) * 0.06);
        ctx.scale(pop, pop);
        S.draw(ctx, thing.name, f.x + 80 * f.k - mx, f.y + 124 * f.k - my, 100 * f.k);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    });
    ctx.font = `700 ${fontSize}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    spots.forEach((s, k) => {
      if (shown[s.thing] >= 0) return;
      const over = k < done;
      let x = 0;
      if (shake && shake.k === k) x = Math.sin(shake.t * 45) * 4 * (1 - shake.t / 0.4);
      const guide = k === done && level.number < 3; // shows where to go on the first sheets
      if (guide && !reduced.matches) { ctx.beginPath(); ctx.arc(s.x, s.y, 11 + Math.sin(clock * 5) * 2.5, 0, TURN); ctx.fillStyle = 'rgba(255,138,60,.3)'; ctx.fill(); }
      ctx.beginPath();
      ctx.arc(s.x + x, s.y, over ? 4.5 : guide ? 6 : 5, 0, TURN);
      ctx.fillStyle = over ? INK : guide ? '#ff8a3c' : '#d6336c';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,253,244,.9)';
      ctx.strokeText(s.text, s.lx + x, s.ly + 1);
      ctx.fillStyle = over ? '#a9b8c6' : '#12323b';
      ctx.fillText(s.text, s.lx + x, s.ly + 1);
    });
    const ring = (s, color) => {
      ctx.beginPath();
      ctx.arc(s.x, s.y, 18 + (reduced.matches ? 0 : Math.sin(clock * 6) * 2.5), 0, TURN);
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    if (hinted && !won) ring(spots[done], '#d6336c');
    if (cursor >= 0 && !won) ring(spots[cursor], INK);
    if (party && !reduced.matches) for (let i = 0; i < 54; i++) { // confetti
      const t = party * 0.42 - (i % 12) * 0.05;
      if (t < 0 || t > 1.1) continue;
      ctx.save();
      ctx.translate(sheet.x + ((i * 0.618) % 1) * sheet.w + Math.sin(party * 3 + i) * 12, sheet.y - 20 + t * (sheet.h + 40));
      ctx.rotate(party * 4 + i);
      ctx.fillStyle = COLOURS[i % COLOURS.length];
      ctx.fillRect(-5, -3.5, 10, 7);
      ctx.restore();
    }
    ctx.restore();
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    if (pen < 1) pen = reduced.matches ? 1 : Math.min(1, pen + dt / 0.16);
    shown = shown.map((t) => (t < 0 ? t : t + dt));
    if (shake) { shake.t += dt; if (shake.t > 0.4 || reduced.matches) shake = null; }
    if (party) party += dt;
    draw();
    const lively = shown.some((t) => t >= 0 && t < 0.6) || (!reduced.matches && ((party && party < 5) || hinted || level.number < 3));
    if (pen < 1 || shake || lively) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  function nearest(x, y) {
    let best = -1;
    let far = Infinity;
    spots.forEach((s, k) => { const d = Math.hypot(s.x - x, s.y - y); if (shown[s.thing] < 0 && d < far) { far = d; best = k; } });
    return [best, far];
  }
  let finger = null;
  $('stage').addEventListener('pointerdown', (e) => {
    if (e.button || won) return;
    finger = e.pointerId;
    if (cursor >= 0) cursor = -1;
    const [k, far] = nearest(e.clientX, e.clientY);
    const s = spots[done];
    const mine = Math.min(Math.hypot(s.x - e.clientX, s.y - e.clientY), Math.hypot(s.lx - e.clientX, s.ly - e.clientY)); // on the number counts too
    if (mine < 13 || (k === done && far < 38)) connect();
    else if (far < 30 && k > done) { shake = { k, t: 0 }; Sound.nope(); shell.say(`Look for ${s.text}`); wake(); }
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger || won) return;
    for (const p of e.getCoalescedEvents ? e.getCoalescedEvents().concat(e) : [e]) {
      if (won) return;
      const s = spots[done];
      const [k, far] = nearest(p.clientX, p.clientY);
      if (Math.hypot(s.x - p.clientX, s.y - p.clientY) < 12 || (k === done && far < 17)) connect();
    }
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (e.pointerId === finger) finger = null; });

  // Arrows go to the next point in that direction, Enter connects it.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault();
      const from = cursor >= 0 ? cursor : Math.max(0, done - 1);
      let best = Infinity;
      spots.forEach((s, k) => {
        const [dx, dy] = [s.x - spots[from].x, s.y - spots[from].y];
        const along = dx * dir[0] + dy * dir[1];
        const aside = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
        if (k !== from && along > 3 && along + aside * 2 < best) { best = along + aside * 2; cursor = k; }
      });
      if (cursor < 0) cursor = from;
      shell.announce(spots[cursor].text);
      wake();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0 && !e.target.closest('button, a')) { e.preventDefault(); if (cursor === done) connect(); else { Sound.nope(); shell.announce(`Look for ${spots[done].text}`); } } else if (e.key === 'h') hint();
  });
  $('hint').addEventListener('click', hint);

  for (const name of Object.keys(window.OUTLINES)) S.image(name).addEventListener('load', () => { if (level.things.some((t) => t.name === name)) wake(); });
  const { saved } = shell;
  if (saved && saved.done !== undefined) startLevel(saved.level, saved); else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
