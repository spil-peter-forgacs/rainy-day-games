/* The table with the pieces. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const PHOTO = 1001;
  const ctx = $('canvas').getContext('2d');
  const night = window.matchMedia('(prefers-color-scheme: dark)');

  let level = null;
  let state = null;
  let picture = null; // canvas with the whole picture
  let pieces = []; // a small canvas for each piece
  let box = { u: 60, x: 0, y: 0, w: 0, h: 0, dpr: 1 };
  let held = null; // { i, id, x, y }
  let peek = false;
  let hinted = -1;
  let helped = 0;
  let won = false;
  let glow = []; // joints that have just been made
  let frame = 0;
  let photo = null;
  let ready = 0; // counts up, so that a picture that comes too late is not used

  const shell = window.createShell({
    store: 'jigsaw-v1',
    unit: ['second', 'seconds'],
    done: 'Picture ready in',
    timed: true,
    extra: ['A photo of your own'],
    onLevel: (number) => (number === PHOTO ? $('file').click() : start(number)),
    picture: (n) => (n === PHOTO ? S.url(S.wrap(160, 120, `${S.R(0, 0, 160, 120, '#cfe6ee')}${S.R(28, 32, 104, 66, '#12323b', 12)}${S.R(60, 22, 40, 16, '#12323b', 5)}${S.C(80, 65, 24, '#fff')}${S.C(80, 65, 16, '#2b7fc0')}`)) : S.url(scene(n, 160, 120))),
  });
  const scene = (n, width, height) => S.landscape({ seed: n * 7 + 900, width, height });

  function load(number, done) {
    const mine = ++ready;
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 900;
    const img = new Image();
    img.addEventListener('load', () => {
      if (mine !== ready) return;
      const k = Math.max(c.width / img.width, c.height / img.height);
      c.getContext('2d').drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
      done(c);
    });
    img.src = number === PHOTO ? photo : S.url(scene(number, 1200, 900));
  }
  function start(number, saved = null) {
    if (number === PHOTO && !photo) number = 1;
    level = L.createLevel(number, number === PHOTO ? [8, 6] : null);
    won = false;
    held = null;
    hinted = -1;
    peek = false;
    glow = [];
    helped = saved ? saved.helped || 0 : 0;
    picture = null;
    shell.enter(number);
    shell.setMoves(saved ? saved.time || 0 : 0);
    state = null;
    load(number, (c) => {
      picture = c;
      layout();
      state = saved && saved.at ? { at: saved.at, group: saved.group, top: saved.top } : L.newGame(level, spots());
      cut();
      save();
      shell.say(number === 1 && !saved ? 'Drag the pieces together' : '');
      draw();
    });
  }
  function save() { if (state && !won) shell.save({ level: level.level, at: state.at.map((p) => p.map((v) => Math.round(v * 1000) / 1000)), group: state.group, top: state.top, helped, time: shell.time() }); }

  /* ---------- Sizes and shapes ---------- */

  function layout() {
    const area = $('stage').getBoundingClientRect();
    box.dpr = Math.min(window.devicePixelRatio || 1, 3);
    box.w = area.width;
    box.h = area.height;
    $('canvas').width = Math.round(box.w * box.dpr);
    $('canvas').height = Math.round(box.h * box.dpr);
    const wide = box.w > box.h * 1.05;
    // The frame takes about half of the table, loose pieces have the rest.
    const width = wide ? Math.min(box.w * 0.56, (box.h - 12) * (4 / 3)) : Math.min(box.w - 12, box.h * 0.56 * (4 / 3));
    box.u = width / level.cols;
    box.v = (width * 0.75) / level.rows;
    box.x = wide ? 6 : (box.w - width) / 2;
    box.y = wide ? (box.h - width * 0.75) / 2 : 6;
    box.wide = wide;
  }
  /** Places for loose pieces, in pieces from the corner of the frame. */
  function spots() {
    const { u, v, x, y, w, h, wide } = box;
    const n = level.count;
    const [x0, y0, x1, y1] = wide ? [x + u * level.cols + u * 0.25, u * 0.15, w - u * 1.15, h - v * 1.15] : [u * 0.15, y + v * level.rows + v * 0.3, w - u * 1.15, h - v * 1.15];
    const cols = Math.max(1, Math.round(Math.sqrt((n * Math.max(1, x1 - x0) * v) / (Math.max(1, y1 - y0) * u))));
    const rows = Math.ceil(n / cols);
    return Array.from({ length: n }, (_, i) => {
      const [a, b] = [i % cols, Math.floor(i / cols)];
      return [(x0 + ((x1 - x0) * (cols > 1 ? a / (cols - 1) : 0.5)) - x) / u + (Math.random() - 0.5) * 0.16, (y0 + ((y1 - y0) * (rows > 1 ? b / (rows - 1) : 0.5)) - y) / v + (Math.random() - 0.5) * 0.16];
    });
  }
  /** One side of a piece from a to b, with the knob to the left of the way if out is 1. */
  function side(path, [ax, ay], [bx, by], k, out) {
    if (!k) { path.lineTo(bx, by); return; }
    const [dx, dy] = [bx - ax, by - ay];
    const long = Math.hypot(dx, dy);
    const [tx, ty] = [dx / long, dy / long];
    const [nx, ny] = [ty * out, -tx * out];
    const s = Math.min(box.u, box.v);
    const at = k.flip ? 1 - k.at : k.at;
    const p = (along, off) => [ax + tx * (at * long + along * s) + nx * off * s, ay + ty * (at * long + along * s) + ny * off * s];
    const w = 0.105 * k.wide;
    const lean = k.flip ? -k.lean : k.lean;
    const c = (...points) => path.bezierCurveTo(...points.flat());
    path.lineTo(...p(-w * 1.5, 0));
    c(p(-w * 0.6, 0.005), p(-w * 0.55, 0.05), p(-w * 0.9, 0.1));
    c(p(-w * 2 + lean * 0.4, 0.17), p(-w * 1.2 + lean, 0.27), p(lean * 0.6, 0.265));
    c(p(w * 1.2 + lean, 0.26), p(w * 2 + lean * 0.4, 0.17), p(w * 0.9, 0.1));
    c(p(w * 0.55, 0.05), p(w * 0.6, 0.005), p(w * 1.5, 0));
    path.lineTo(bx, by);
  }
  function outline(i) {
    const { cols, rows } = level;
    const [x, y] = L.home(level, i);
    const { u, v } = box;
    const path = new Path2D();
    const up = y > 0 ? level.below[i - cols] : null;
    const down = y < rows - 1 ? level.below[i] : null;
    const left = x > 0 ? level.right[i - 1] : null;
    const right = x < cols - 1 ? level.right[i] : null;
    path.moveTo(0, 0);
    side(path, [0, 0], [u, 0], up, up ? -up.to : 0);
    side(path, [u, 0], [u, v], right, right ? right.to : 0);
    side(path, [u, v], [0, v], down && { ...down, flip: true }, down ? down.to : 0);
    side(path, [0, v], [0, 0], left && { ...left, flip: true }, left ? -left.to : 0);
    path.closePath();
    return path;
  }
  function cut() {
    const { u, v, dpr } = box;
    const m = Math.min(u, v) * 0.32; // room for the knobs
    pieces = Array.from({ length: level.count }, (_, i) => {
      const c = document.createElement('canvas');
      c.width = Math.ceil((u + m * 2) * dpr);
      c.height = Math.ceil((v + m * 2) * dpr);
      const g = c.getContext('2d');
      const [hx, hy] = L.home(level, i);
      const path = outline(i);
      g.setTransform(dpr, 0, 0, dpr, m * dpr, m * dpr);
      g.save();
      g.clip(path);
      g.drawImage(picture, -hx * u, -hy * v, u * level.cols, v * level.rows);
      // Light from the upper left makes them look like cardboard.
      g.lineWidth = Math.max(1.6, u * 0.045);
      g.translate(g.lineWidth * 0.35, g.lineWidth * 0.35);
      g.strokeStyle = 'rgba(255,255,255,.5)';
      g.stroke(path);
      g.translate(-g.lineWidth * 0.7, -g.lineWidth * 0.7);
      g.strokeStyle = 'rgba(0,10,20,.3)';
      g.globalCompositeOperation = 'multiply';
      g.stroke(path);
      g.restore();
      g.lineWidth = 0.7;
      g.strokeStyle = 'rgba(10,25,35,.55)';
      g.stroke(path);
      return { c, m, path };
    });
  }

  /* ---------- Drawing ---------- */

  const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function draw(now = performance.now()) {
    frame = 0;
    if (!picture || !state) return;
    const { u, v, x, y, dpr } = box;
    const dark = night.matches;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.w, box.h);
    ctx.fillStyle = dark ? '#142e35' : '#d3e0dd';
    ctx.beginPath(); ctx.roundRect(x - 5, y - 5, u * level.cols + 10, v * level.rows + 10, 9); ctx.fill();
    ctx.strokeStyle = dark ? '#34535a' : '#a9c0bc';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = peek ? 0.75 : 0.1;
    ctx.drawImage(picture, x, y, u * level.cols, v * level.rows);
    ctx.globalAlpha = 1;
    if (hinted >= 0 && !won) { const [hx, hy] = L.home(level, hinted); ctx.save(); ctx.translate(x + hx * u, y + hy * v); ctx.fillStyle = 'rgba(214,51,108,.35)'; ctx.strokeStyle = '#d6336c'; ctx.lineWidth = 3; ctx.fill(pieces[hinted].path); ctx.stroke(pieces[hinted].path); ctx.restore(); }
    const mine = held ? new Set(L.members(state, held.i)) : new Set();
    const one = (i, lifted) => {
      const { c, m, path } = pieces[i];
      const [px, py] = [x + state.at[i][0] * u, y + state.at[i][1] * v];
      if (!L.fixed(state, i) || lifted) { ctx.save(); ctx.translate(px + (lifted ? 5 : 1.5), py + (lifted ? 9 : 2.5)); ctx.fillStyle = lifted ? 'rgba(8,24,30,.28)' : 'rgba(8,24,30,.22)'; ctx.fill(path); ctx.restore(); }
      ctx.drawImage(c, px - m, py - m, c.width / dpr, c.height / dpr);
      if (hinted === i) { ctx.save(); ctx.translate(px, py); ctx.strokeStyle = '#d6336c'; ctx.lineWidth = 3; ctx.stroke(path); ctx.restore(); }
    };
    for (const i of state.top) if (L.fixed(state, i)) one(i, false);
    for (const i of state.top) if (!L.fixed(state, i) && !mine.has(i)) one(i, false);
    for (const i of state.top) if (mine.has(i)) one(i, true);
    glow = glow.filter((g) => now - g.t < 500);
    for (const g of glow) for (const i of g.list) { ctx.save(); ctx.translate(x + state.at[i][0] * u, y + state.at[i][1] * v); ctx.globalAlpha = 0.55 * (1 - (now - g.t) / 500); ctx.fillStyle = '#fff'; ctx.fill(pieces[i].path); ctx.restore(); }
    if (glow.length) wake();
  }

  /* ---------- Playing ---------- */

  function let_go(i) {
    const joints = L.drop(level, state, i);
    if (joints) {
      Sound.tick();
      Sound.plink(480 + Math.min(12, state.group.filter((g) => g === state.group[i]).length) * 45, 0.12);
      shell.buzz(14);
      glow.push({ list: L.members(state, i), t: performance.now() });
      const left = new Set(state.group).size - 1;
      shell.announce(left ? `It fits. ${left} parts left.` : 'The picture is ready.');
    } else Sound.drop();
    hinted = -1;
    save();
    wake();
    if (!L.done(state)) return;
    won = true;
    for (let k = 0; k < level.count; k++) { state.at[k] = L.home(level, k); state.group[k] = -1; }
    shell.stopClock();
    Sound.win();
    shell.buzz([20, 40, 60]);
    glow = [{ list: state.top.slice(), t: performance.now() }];
    wake();
    const mine = state;
    setTimeout(() => { if (state === mine) shell.finish(0, { note: helped ? `${helped} ${helped === 1 ? 'hint' : 'hints'}` : '', say: `${level.count} pieces.` }); }, 1500);
  }
  const point = (e) => { const r = $('canvas').getBoundingClientRect(); return [(e.clientX - r.left - box.x) / box.u, (e.clientY - r.top - box.y) / box.v, e.clientX - r.left, e.clientY - r.top]; };
  function pieceAt(px, py) {
    for (let k = state.top.length - 1; k >= 0; k--) {
      const i = state.top[k];
      if (L.fixed(state, i)) continue;
      if (ctx.isPointInPath(pieces[i].path, (px - box.x - state.at[i][0] * box.u) * 1, (py - box.y - state.at[i][1] * box.v) * 1)) return i;
    }
    // A little beside is good enough for a finger.
    let [best, most] = [-1, 0.62];
    for (const i of state.top) { if (L.fixed(state, i)) continue; const d = Math.hypot((px - box.x) / box.u - state.at[i][0] - 0.5, (py - box.y) / box.v - state.at[i][1] - 0.5); if (d < most) { most = d; best = i; } }
    return best;
  }
  $('canvas').addEventListener('pointerdown', (e) => {
    if (!state || won || held || e.button) return;
    e.preventDefault();
    const [x, y, px, py] = point(e);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const i = pieceAt(px, py);
    if (i < 0) return;
    held = { i, id: e.pointerId, x, y };
    L.lift(state, i);
    Sound.pick();
    try { $('canvas').setPointerCapture(e.pointerId); } catch (err) { /* gone already */ }
    wake();
  });
  $('canvas').addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const [x, y] = point(e);
    L.move(state, held.i, x - held.x, y - held.y);
    held.x = x;
    held.y = y;
    wake();
  });
  const up = (e) => {
    if (!held || e.pointerId !== held.id) return;
    const { i } = held;
    held = null;
    // Nothing gets lost beside the table.
    const m = L.members(state, i);
    const [x0, x1] = [(-box.x) / box.u - 0.4, (box.w - box.x) / box.u - 0.6];
    const [y0, y1] = [(-box.y) / box.v - 0.4, (box.h - box.y) / box.v - 0.6];
    const [ax, ay] = [Math.max(...m.map((k) => state.at[k][0])), Math.max(...m.map((k) => state.at[k][1]))];
    const [bx, by] = [Math.min(...m.map((k) => state.at[k][0])), Math.min(...m.map((k) => state.at[k][1]))];
    L.move(state, i, ax < x0 ? x0 - ax : bx > x1 ? x1 - bx : 0, ay < y0 ? y0 - ay : by > y1 ? y1 - by : 0);
    let_go(i);
  };
  $('canvas').addEventListener('pointerup', up);
  $('canvas').addEventListener('pointercancel', up);

  /** Lays single pieces out again; pressed once more, those from the edge come first. */
  let tidied = 0;
  function tidy() {
    if (!state || won) return;
    const loose = state.top.filter((i) => !L.fixed(state, i) && L.members(state, i).length === 1);
    if (!loose.length) return;
    tidied++;
    const places = spots();
    const list = tidied % 2 ? loose.sort((a, b) => L.isEdge(level, b) - L.isEdge(level, a)) : loose.sort(() => Math.random() - 0.5);
    list.forEach((i, k) => { state.at[i] = places[Math.floor((k * places.length) / list.length)]; });
    Sound.whoosh();
    shell.say(tidied % 2 ? 'Pieces from the edge come first' : '');
    save();
    wake();
  }
  function hint() {
    if (!state || won) return;
    if (hinted >= 0) {
      const i = hinted;
      helped++;
      const [hx, hy] = L.home(level, i);
      L.lift(state, i);
      L.move(state, i, hx - state.at[i][0], hy - state.at[i][1]);
      let_go(i);
      return;
    }
    const loose = state.top.filter((i) => !L.fixed(state, i));
    const beside = (i) => { const [x, y] = L.home(level, i); return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < level.cols && b < level.rows && L.fixed(state, b * level.cols + a)).length; };
    hinted = loose.sort((a, b) => beside(b) - beside(a) || L.isEdge(level, b) - L.isEdge(level, a))[0];
    L.lift(state, hinted);
    shell.say('It goes there. Press Hint again to put it down');
    wake();
  }
  function show(on) { peek = on; $('peek').setAttribute('aria-pressed', String(on)); wake(); }
  $('tidy').addEventListener('click', tidy);
  $('peek').addEventListener('click', () => show(!peek));
  $('hint').addEventListener('click', hint);
  $('restart').addEventListener('click', () => { Sound.drop(); start(level.level); });
  $('file').addEventListener('change', () => {
    const [file] = $('file').files;
    $('file').value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.addEventListener('load', () => {
      const c = document.createElement('canvas');
      c.width = 1200;
      c.height = 900;
      const k = Math.max(1200 / img.width, 900 / img.height);
      c.getContext('2d').drawImage(img, (1200 - img.width * k) / 2, (900 - img.height * k) / 2, img.width * k, img.height * k);
      photo = c.toDataURL('image/jpeg', 0.82);
      try { localStorage.setItem('jigsaw-photo', photo); } catch (e) { /* too large to keep: it stays until the page is closed */ }
      URL.revokeObjectURL(url);
      start(PHOTO);
    });
    img.addEventListener('error', () => shell.say('This is not a picture I can read'));
    img.src = url;
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key === 'h') hint(); else if (key === 't') tidy(); else if (key === 'p') show(!peek);
  });
  night.addEventListener('change', wake);
  new ResizeObserver(() => {
    if (!level || !picture || !state) return;
    // Loose pieces keep their place on the table, whatever its size.
    const old = { ...box };
    layout();
    const k = [box.w / old.w, box.h / old.h];
    const seen = new Set();
    state.at.forEach((p, i) => {
      const g = state.group[i];
      if (g === -1 || seen.has(g)) return;
      seen.add(g);
      const [nx, ny] = [((old.x + p[0] * old.u) * k[0] - box.x) / box.u, ((old.y + p[1] * old.v) * k[1] - box.y) / box.v];
      const [dx, dy] = [nx - p[0], ny - p[1]];
      for (const m of L.members(state, i)) { state.at[m][0] += dx; state.at[m][1] += dy; }
    });
    cut();
    wake();
  }).observe($('stage'));
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const { saved } = shell;
  try { photo = localStorage.getItem('jigsaw-photo'); } catch (e) { photo = null; }
  shell.applySettings();
  start(saved ? saved.level : 1, saved && saved.at ? saved : null);
  window.Game = { start, state: () => state, level: () => level, solve(n) { for (let i = 0; i < n; i++) { const p = L.home(level, i); state.at[i] = p; L.drop(level, state, i); } wake(); } };
})();
