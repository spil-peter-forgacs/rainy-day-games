/* The web, the spider and input. Menus, times and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TURN = Math.PI * 2;
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const NOTES = [392, 440, 494, 587, 659, 784, 880, 988, 1175, 1319];

  let level = null;
  let way = [];
  let history = []; // what undo brings back after a restart
  let hints = 0;
  let hinted = -1;
  let won = false;
  let cursor = -1; // for the keyboard
  let spots = []; // the points on the screen
  let box = { x: 0, y: 0, w: 1, h: 1 };
  let reach = 30;
  let walk = null; // { from, to, t }: the spider on its way
  let party = 0;
  let [clock, last, frame] = [0, 0, 0];
  let turned = 0; // where the spider looks

  const shell = window.createShell({ store: 'one-thread-v1', unit: ['second', 'seconds'], done: 'Web ready in', timed: true, onLevel: (number) => startLevel(number) });
  window.onpagehide = () => save();
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    way = saved ? saved.way : [];
    history = [];
    hints = saved ? saved.hints : 0;
    hinted = -1;
    won = false;
    cursor = -1;
    walk = null;
    party = 0;
    shell.enter(number);
    shell.setMoves(saved ? saved.time : 0);
    layout();
    refresh();
    if (way.length) return;
    if (number === 1) shell.say('Go along every line, but only once');
    else if (number === 7) shell.say('It matters where you begin');
  }
  function save() { if (level && !won) shell.save({ level: level.number, way, hints, time: shell.time() }); }
  function refresh() {
    $('undo').disabled = !way.length && !history.length;
    $('restart').disabled = !way.length;
    save();
    wake();
  }

  /* ---------- Playing ---------- */

  function go(p) {
    if (won || !L.canGo(level, way, p)) return false;
    if (way.length) { walk = { from: way[way.length - 1], to: p, t: 0 }; Sound.plink(NOTES[(way.length - 1) % 10], 0.25); } else Sound.pick();
    way.push(p);
    history = [];
    hinted = -1;
    shell.buzz(7);
    shell.say('');
    const left = level.lines.length - way.length + 1;
    won = L.isDone(level, way);
    refresh();
    if (won) { finish(); return true; }
    if (L.isStuck(level, way)) { shell.say(`Stuck, ${left} ${left === 1 ? 'line' : 'lines'} missing. Go back a bit`); Sound.nope(); }
    shell.announce(`Point ${p + 1}. ${left} ${left === 1 ? 'line' : 'lines'} to go.${L.isStuck(level, way) ? ' No way on from here.' : ''}`);
    return true;
  }

  function finish() {
    shell.stopClock();
    shell.save({ level: level.number + 1, way: [], hints: 0, time: 0 });
    const mine = level;
    setTimeout(() => { if (level === mine) { party = 0.01; Sound.win(); shell.buzz([20, 40, 60]); wake(); } }, 250);
    setTimeout(() => { if (level === mine && won) shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '' }); }, 2000);
  }

  function undo() {
    if (won) return;
    if (!way.length) { if (!history.length) return; way = history; history = []; } else way.pop();
    walk = null;
    hinted = -1;
    shell.say('');
    Sound.drop();
    refresh();
  }
  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !way.length) return;
    history = way;
    way = [];
    walk = null;
    hinted = -1;
    shell.say('');
    Sound.drop();
    refresh();
  }
  /** The first press shows the next point, the second one goes there. */
  function hint() {
    if (won) return;
    if (hinted >= 0) { hints++; go(hinted); return; }
    if (!L.isAlive(level, way)) {
      hints++;
      while (!L.isAlive(level, way)) way.pop();
      walk = null;
      Sound.drop();
      refresh();
      shell.say('That way led nowhere, so we went back');
      return;
    }
    hinted = L.best(level, way);
    shell.say(way.length ? 'Press Hint again to go there' : 'Begin here. Press Hint again to do it');
    shell.announce(`Hint: point ${hinted + 1}. Press Hint again.`);
    wake();
  }

  /* ---------- Drawing ---------- */

  function layout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    const xs = level.points.map((p) => p.x);
    const ys = level.points.map((p) => p.y);
    const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    box = { x: area.left, y: area.top, w: Math.min(area.width, 620), h: Math.min(area.height, 700) };
    box.x += (area.width - box.w) / 2;
    box.y += (area.height - box.h) / 2;
    const edge = Math.min(54, box.w * 0.13);
    const k = Math.min((box.w - 2 * edge) / (x1 - x0 || 1), (box.h - 2 * edge) / (y1 - y0 || 1));
    box.h = Math.min(box.h, (y1 - y0) * k + 2 * edge + 30);
    box.y = area.top + (area.height - box.h) / 2;
    spots = level.points.map((p) => [box.x + box.w / 2 + (p.x - (x0 + x1) / 2) * k, box.y + box.h / 2 + (p.y - (y0 + y1) / 2) * k]);
    let near = Infinity;
    for (const [a, b] of level.lines) near = Math.min(near, Math.hypot(spots[a][0] - spots[b][0], spots[a][1] - spots[b][1]));
    reach = Math.min(46, near * 0.48);
    wake();
  }

  function wake() { if (!frame && level) { last = 0; frame = requestAnimationFrame(tick); } }
  const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
  function stroke(points, color, width, dash = []) {
    ctx.beginPath();
    points.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawSpider(x, y, size, moving) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turned);
    ctx.scale(size, size);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const wiggle = moving ? Math.sin(clock * 26 + i * 1.7 + s) * 0.14 : 0;
      const a = -1.05 + i * 0.62 + wiggle;
      const [kx, ky] = [s * Math.cos(a) * 0.85, Math.sin(a) * 0.85 - 0.12];
      stroke([[s * 0.2, -0.1 + i * 0.1], [kx, ky], [s * Math.cos(a * 0.9) * 1.25, Math.sin(a) * 1.25 + 0.12]], '#f0b93a', 0.13);
    }
    disc(0, 0.28, 0.56, '#a03a72');
    disc(0, 0.28, 0.48, '#d6538f');
    for (const [a, b] of [[-0.18, 0.14], [0.18, 0.2], [0, 0.5]]) disc(a, b, 0.09, '#ffd9ec');
    disc(0, -0.34, 0.4, '#a03a72');
    disc(0, -0.34, 0.34, '#ee77a8');
    for (const s of [-1, 1]) { disc(s * 0.15, -0.42, 0.13, '#fff'); disc(s * 0.15, -0.45, 0.07, '#12323b'); }
    ctx.restore();
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 24);
    ctx.clip();
    const sky = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
    sky.addColorStop(0, '#1d2f5e');
    sky.addColorStop(1, '#3b5a8c');
    ctx.fillStyle = sky;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    for (let i = 0; i < 34; i++) disc(box.x + ((i * 0.618) % 1) * box.w, box.y + ((i * 0.377 + 0.1) % 1) * box.h, i % 5 ? 1 : 1.8, 'rgba(255,255,255,.35)');
    for (const [cx, cy, flip] of [[box.x, box.y, 1], [box.x + box.w, box.y + box.h, -1]]) { // twigs in two corners
      stroke([[cx - flip * 10, cy + flip * box.h * 0.2], [cx + flip * box.w * 0.1, cy + flip * 26], [cx + flip * box.w * 0.34, cy - flip * 8]], '#5d4630', 11);
      for (let i = 0; i < 5; i++) { ctx.save(); ctx.translate(cx + flip * (12 + i * box.w * 0.06), cy + flip * (box.h * 0.13 - i * box.h * 0.03)); ctx.rotate((i % 2 ? 0.6 : 2.2) + (flip < 0 ? Math.PI : 0)); ctx.beginPath(); ctx.ellipse(13, 0, 14, 7, 0, 0, TURN); ctx.fillStyle = i % 2 ? '#4f9a4a' : '#6bb253'; ctx.fill(); ctx.restore(); }
    }
    const done = new Set(L.drawn(level, way));
    level.lines.forEach(([a, b], i) => { if (!done.has(i)) stroke([spots[a], spots[b]], 'rgba(200,220,255,.5)', 4, [1, 10]); });
    level.points.forEach((_, p) => disc(...spots[p], 7, '#8fa9d6'));

    const at = way[way.length - 1];
    const k = walk ? Math.min(1, walk.t / 0.16) : 1;
    const spider = way.length ? (walk ? [0, 1].map((i) => spots[walk.from][i] + (spots[walk.to][i] - spots[walk.from][i]) * k) : spots[at]) : null;
    const line = way.map((p) => spots[p]);
    if (walk) line[line.length - 1] = spider;
    const glow = party && !reduced.matches ? 0.5 + Math.sin(party * 9) * 0.3 : 0.32;
    if (line.length > 1) { stroke(line, `rgba(150,200,255,${glow})`, 13); stroke(line, '#fff', 4.5); }
    // Where one can go on from here.
    if (!won && !walk) level.points.forEach((_, p) => {
      if (!L.canGo(level, way, p)) return;
      if (way.length) disc(...spots[p], 11, '#ffd034');
      disc(...spots[p], way.length ? 6.5 : 8, way.length ? '#fff3c4' : '#c9d9f5');
    });
    if (party) for (const [a, b] of level.lines) for (const f of [0.3, 0.7]) { // dew
      const g = Math.min(1, party * 2);
      disc(spots[a][0] + (spots[b][0] - spots[a][0]) * f, spots[a][1] + (spots[b][1] - spots[a][1]) * f, 5 * g, '#bfe6ff');
      disc(spots[a][0] + (spots[b][0] - spots[a][0]) * f - 1.5 * g, spots[a][1] + (spots[b][1] - spots[a][1]) * f - 1.5 * g, 1.8 * g, '#fff');
    }
    if (hinted >= 0) { ctx.beginPath(); ctx.arc(...spots[hinted], 22 + (reduced.matches ? 0 : Math.sin(clock * 6) * 3), 0, TURN); ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 4.5; ctx.strokeStyle = '#d6336c'; ctx.stroke(); }
    if (cursor >= 0) { ctx.beginPath(); ctx.arc(...spots[cursor], 17, 0, TURN); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    if (spider) {
      if (walk) { const want = Math.atan2(spots[walk.to][1] - spots[walk.from][1], spots[walk.to][0] - spots[walk.from][0]) + Math.PI / 2; turned = want; }
      drawSpider(...spider, Math.min(21, reach * 0.62) * (party ? 1 + Math.sin(Math.min(party, 1) * Math.PI) * 0.35 : 1), !!walk && !reduced.matches);
    }
    ctx.restore();
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    if (walk) { walk.t += dt; if (walk.t >= 0.16 || reduced.matches) walk = null; }
    if (party) party += dt;
    draw();
    if (walk || (party && party < 3) || (hinted >= 0 && !reduced.matches)) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  function pointAt(x, y, far) {
    let best = -1;
    let near = far;
    spots.forEach(([a, b], p) => { const d = Math.hypot(a - x, b - y); if (d < near) { near = d; best = p; } });
    return best;
  }
  let finger = null;
  $('stage').addEventListener('pointerdown', (e) => {
    if (e.button || won) return;
    finger = e.pointerId;
    cursor = -1;
    const p = pointAt(e.clientX, e.clientY, Math.max(30, reach));
    if (p < 0) { wake(); return; }
    if (way[way.length - 1] === p) return;
    if (!go(p)) { Sound.tick(); wake(); }
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger || won) return;
    const p = pointAt(e.clientX, e.clientY, reach * 0.8);
    if (p < 0 || p === way[way.length - 1]) return;
    if (p === way[way.length - 2] && !L.canGo(level, way, p)) undo(); // the finger goes back
    else go(p);
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (e.pointerId === finger) finger = null; });

  // Arrows choose the next point in that direction, Enter goes there.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault();
      const from = cursor >= 0 ? cursor : way.length ? way[way.length - 1] : 0;
      let best = Infinity;
      spots.forEach(([x, y], p) => {
        const [dx, dy] = [x - spots[from][0], y - spots[from][1]];
        const along = dx * dir[0] + dy * dir[1];
        const aside = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
        if (p !== from && along > 4 && along + aside * 2 < best) { best = along + aside * 2; cursor = p; }
      });
      if (cursor < 0) cursor = from;
      shell.announce(`Point ${cursor + 1}${L.canGo(level, way, cursor) ? ', possible' : ''}`);
      wake();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0 && !e.target.closest('button, a')) { e.preventDefault(); if (!go(cursor)) Sound.nope(); } else if (e.key === 'u') undo();
    else if (e.key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  const { saved } = shell;
  if (saved && saved.way) startLevel(saved.level, saved); else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
