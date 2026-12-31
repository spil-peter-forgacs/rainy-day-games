/* The picture, what to find, zooming and input. Menus, times and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const MOST = 3; // zoom

  let level = null;
  let view = null; // the picture upright or lying
  let found = [];
  let hints = 0;
  let hinted = null; // { name, x, y }
  let cursor = null; // for the keyboard, in the picture
  let won = false;
  let size = { w: 1, h: 1, k: 1 }; // of the picture on the screen
  let zoom = { k: 1, x: 0, y: 0 };

  const shell = window.createShell({ store: 'hidden-things-v1', unit: ['second', 'seconds'], done: 'All found in', timed: true, onLevel: (number) => startLevel(number) });
  window.onpagehide = () => save();
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    found = saved ? saved.found.filter((name) => level.wanted.includes(name)) : [];
    hints = saved ? saved.hints : 0;
    hinted = null;
    cursor = null;
    won = false;
    view = null;
    zoom = { k: 1, x: 0, y: 0 };
    shell.enter(number);
    shell.setMoves(saved ? saved.time : 0);
    $('list').className = level.mode;
    $('list').replaceChildren(...level.wanted.map((name) => {
      const li = document.createElement('li');
      if (level.mode === 'words') li.textContent = L.nameOf(name);
      else { const img = new Image(); img.src = S.url(S.wrap(150, 130, S.G(75, 118, 1, S.thing(name)), ' width="300" height="260"')); img.alt = L.nameOf(name); li.append(img); }
      return li;
    }));
    layout();
    save();
    if (number === 1) shell.say('Find these things in the picture');
    else if (level.mode === 'words') shell.say('Now only the words are given');
    else if (level.mode === 'shadows') shell.say('Now only the shadows are given');
  }
  function save() { if (level && !won) shell.save({ level: level.number, found, hints, time: shell.time() }); }

  /* ---------- Showing ---------- */

  function layout() {
    if (!level) return;
    const box = $('stage').getBoundingClientRect();
    const n = level.wanted.length;
    const words = level.mode === 'words';
    const letters = level.wanted.reduce((sum, name) => sum + L.nameOf(name).length * 9.5 + 38, 0);
    // The list lies below the picture or beside it, whatever leaves more of the picture.
    const options = level.views.flatMap((v) => [false, true].map((beside) => {
      const cell = beside ? 58 : Math.min(74, Math.max(50, box.width / Math.min(n, 6) - 7));
      const across = beside ? (words ? 1 : Math.ceil((n * 64) / box.height)) : 0;
      const list = beside ? (words ? 150 : across * 64) : (words ? Math.ceil(letters / Math.min(box.width, 640)) * 47 : Math.ceil(n / Math.floor((Math.min(box.width, 640) + 6) / (cell + 6))) * (cell + 6));
      const k = Math.min((box.width - (beside ? list + 12 : 0)) / v.width, (box.height - (beside ? 0 : list + 6)) / v.height, 1.15);
      return { v, beside, cell, list, k };
    }));
    const best = options.reduce((a, b) => (b.k * b.v.width * b.k * b.v.height > a.k * a.v.width * a.k * a.v.height ? b : a));
    $('stage').classList.toggle('beside', best.beside);
    $('list').style.setProperty('--cell', `${best.cell}px`);
    $('list').style.setProperty('--list', `${best.list}px`);
    size = { w: best.v.width * best.k, h: best.v.height * best.k, k: best.k };
    Object.assign($('view').style, { width: `${size.w}px`, height: `${size.h}px` });
    if (view !== best.v) {
      view = best.v;
      hinted = null;
      cursor = null;
      zoom = { k: 1, x: 0, y: 0 };
      $('picture').src = S.url(view.svg);
    }
    show();
  }

  function mark(kind, x, y, r) {
    const el = document.createElement('i');
    el.className = kind;
    el.style.left = `${(x / view.width) * 100}%`;
    el.style.top = `${(y / view.height) * 100}%`;
    if (r) el.style.width = el.style.height = `${2 * r * size.k}px`;
    return el;
  }

  function show(fresh) {
    [...$('list').children].forEach((li, i) => {
      const done = found.includes(level.wanted[i]);
      li.classList.toggle('found', done);
      li.setAttribute('aria-label', `${L.nameOf(level.wanted[i])}${done ? ', found' : ''}`);
    });
    const marks = found.map((name) => { const item = L.find(view, name); const el = mark('found', item.cx, item.cy, Math.max(20, Math.max(item.rx, item.ry) * 0.92)); if (name === fresh) el.classList.add('fresh'); return el; });
    if (hinted) marks.push(mark('hint', hinted.x, hinted.y, 105));
    if (cursor) marks.push(mark('cursor', cursor.x, cursor.y));
    $('marks').replaceChildren(...marks);
    place();
  }

  function place(smooth = false) {
    zoom.k = Math.min(MOST, Math.max(1, zoom.k));
    zoom.x = Math.min(0, Math.max(size.w * (1 - zoom.k), zoom.x));
    zoom.y = Math.min(0, Math.max(size.h * (1 - zoom.k), zoom.y));
    $('scene').classList.toggle('smooth', smooth);
    $('scene').style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.k})`;
    $('zoom').setAttribute('aria-pressed', String(zoom.k > 1.02));
  }
  /** Zooms so that the point x, y of the view stays where it is. */
  function zoomTo(k, x, y, smooth) {
    const to = Math.min(MOST, Math.max(1, k));
    zoom = { k: to, x: x - ((x - zoom.x) / zoom.k) * to, y: y - ((y - zoom.y) / zoom.k) * to };
    place(smooth);
  }

  /* ---------- Playing ---------- */

  function find(name) {
    found.push(name);
    hinted = null;
    const left = level.wanted.length - found.length;
    won = !left;
    if (won) shell.stopClock();
    Sound.merge(3 + found.length);
    shell.buzz(14);
    shell.say('');
    show(name);
    shell.announce(`${L.nameOf(name)} found. ${left ? `${left} to go.` : ''}`);
    save();
    if (!won) return;
    shell.save({ level: level.number + 1, found: [], hints: 0, time: 0 });
    const mine = level;
    zoom = { k: 1, x: 0, y: 0 };
    place(true);
    setTimeout(() => { if (level !== mine) return; Sound.win(); shell.buzz([20, 40, 60]); }, 350);
    setTimeout(() => { if (level === mine && won) shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '' }); }, 1300);
  }

  function tap(x, y) { // in the picture
    if (won) return;
    const item = L.at(view, level.wanted.filter((name) => !found.includes(name)), x, y, 9 / (size.k * zoom.k));
    if (item) { find(item.name); return; }
    Sound.tick();
    const el = mark('miss', x, y);
    $('marks').append(el);
    setTimeout(() => el.remove(), 520);
  }

  /** The first press shows about where something is, the second one finds it. */
  function hint() {
    if (won) return;
    if (hinted) { hints++; find(hinted.name); return; }
    const name = level.wanted.find((n) => !found.includes(n));
    const item = L.find(view, name);
    const [a, far] = [Math.random() * 6.28, 20 + Math.random() * 40];
    hinted = { name, x: Math.min(view.width - 60, Math.max(60, item.cx + Math.cos(a) * far)), y: Math.min(view.height - 60, Math.max(60, item.cy + Math.sin(a) * far)) };
    zoom = { k: 1, x: 0, y: 0 };
    show();
    place(true);
    hints++;
    shell.say(`Look for the ${L.nameOf(name)} here`);
    shell.announce(`The ${L.nameOf(name)} is in the marked circle. Press Hint again to find it.`);
    save();
  }

  /* ---------- Input ---------- */

  const fingers = new Map();
  let moved = 0;
  const inView = (e) => { const box = $('view').getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
  const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };

  $('view').addEventListener('pointerdown', (e) => {
    if (e.button) return;
    if (!fingers.size) moved = 0; else moved = 99; // two fingers never tap
    fingers.set(e.pointerId, inView(e));
    $('view').setPointerCapture(e.pointerId);
    if (cursor) { cursor = null; show(); }
  });
  $('view').addEventListener('pointermove', (e) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const now = inView(e);
    if (fingers.size === 2) {
      const old = spread();
      fingers.set(e.pointerId, now);
      const next = spread();
      zoom.x += next.x - old.x;
      zoom.y += next.y - old.y;
      zoomTo(zoom.k * (next.d / Math.max(1, old.d)), next.x, next.y);
      return;
    }
    fingers.set(e.pointerId, now);
    moved += Math.hypot(now[0] - before[0], now[1] - before[1]);
    if (moved > 9 && zoom.k > 1) { zoom.x += now[0] - before[0]; zoom.y += now[1] - before[1]; place(); }
  });
  $('view').addEventListener('pointerup', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.delete(e.pointerId);
    if (moved > 9 || fingers.size) return;
    const [x, y] = inView(e);
    tap((x - zoom.x) / zoom.k / size.k, (y - zoom.y) / zoom.k / size.k);
  });
  $('view').addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
  $('view').addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = inView(e); zoomTo(zoom.k * Math.exp(-e.deltaY / 400), x, y); }, { passive: false });
  $('zoom').addEventListener('click', () => { if (zoom.k > 1.02) zoomTo(1, 0, 0, true); else zoomTo(2, size.w / 2, size.h / 2, true); });
  $('hint').addEventListener('click', hint);

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      const at = cursor || { x: view.width / 2, y: view.height / 2 };
      cursor = { x: Math.min(view.width - 10, Math.max(10, at.x + way[0] * 24)), y: Math.min(view.height - 10, Math.max(10, at.y + way[1] * 24)) };
      const [x, y] = [cursor.x * size.k * zoom.k + zoom.x, cursor.y * size.k * zoom.k + zoom.y]; // keep it in sight
      if (x < 40) zoom.x += 40 - x;
      if (x > size.w - 40) zoom.x -= x - size.w + 40;
      if (y < 40) zoom.y += 40 - y;
      if (y > size.h - 40) zoom.y -= y - size.h + 40;
      show();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor && !e.target.closest('button, a')) { e.preventDefault(); tap(cursor.x, cursor.y); } else if (e.key === 'h') hint();
    else if (e.key === 'z') $('zoom').click();
  });

  const { saved } = shell;
  if (saved && saved.found) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
