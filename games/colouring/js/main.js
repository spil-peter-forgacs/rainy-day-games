/* Colouring, the palette, the album and input. The areas come from regions.js; menus and saving from shared/shell.js. */
(function () {
  'use strict';

  const { W, H, PAGES } = window.PAGES;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const COLOURS = [['#ffffff', 'white'], ['#e23b3f', 'red'], ['#ff8a3c', 'orange'], ['#ffd034', 'yellow'], ['#fff0a8', 'light yellow'], ['#a6d957', 'light green'], ['#4faa4a', 'green'], ['#1f7a4d', 'dark green'], ['#2fc4b2', 'turquoise'], ['#8fd6f2', 'light blue'], ['#3f8fe5', 'blue'],
    ['#2c4fa8', 'dark blue'], ['#8f5fe0', 'purple'], ['#c9a6f2', 'lilac'], ['#ff86bf', 'pink'], ['#ffc7dd', 'light pink'], ['#f6d3ae', 'skin'], ['#c98d55', 'light brown'], ['#80502c', 'brown'], ['#a9b4ba', 'grey'], ['#4a545c', 'dark grey']];
  const PATTERNS = ['plain', 'dots', 'stripes', 'checks'];
  const SIGNS = ['<rect x="4" y="4" width="16" height="16" rx="4"/>', '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.1M15 9h.1M9 15h.1M15 15h.1M12 12h.1"/>', '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M5 13l8-8M7 19L19 7M13 19l6-6"/>', '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 4v16M4 12h16M8 4v16M16 4v16M4 8h16M4 16h16" stroke-width="1.2"/>'];
  const MOST = 4; // zoom

  let number = 1;
  let map = null; // the areas of the page
  let paint = null; // canvas with the colours
  let fills = []; // for every area { c, p } or undefined
  let history = [];
  let color = 1;
  let pattern = 0;
  let cursor = -1; // for the keyboard
  let size = { w: 1, h: 1 };
  let zoom = { k: 1, x: 0, y: 0 };
  let waves = []; // areas that are just being filled
  let frame = 0;
  let round = 0; // counts the pages that were opened, so late answers are ignored

  // Pages of an album from before the easy pages came first move to their new numbers.
  try {
    for (const end of ['', '-test']) {
      const all = JSON.parse(localStorage.getItem(`colouring-v1${end}`));
      if (!all || !all.current || all.current.order === 2) continue;
      const now = (n) => PAGES.findIndex((p) => p.old === +n) + 1;
      const move = (list) => Object.fromEntries(Object.entries(list || {}).map(([n, v]) => [now(n), v]));
      const small = JSON.parse(localStorage.getItem('colouring-thumbs-v1'));
      if (small && !end) localStorage.setItem('colouring-thumbs-v1', JSON.stringify(move(small)));
      const begun = Object.keys(all.current.pages || {}).length;
      all.current = { level: begun ? now(all.current.level) : 1, pages: move(all.current.pages), order: 2 };
      localStorage.setItem(`colouring-v1${end}`, JSON.stringify(all));
    }
  } catch (e) { /* private mode */ }

  const THUMBS = 'colouring-thumbs-v1';
  let thumbs = {};
  try { thumbs = JSON.parse(localStorage.getItem(THUMBS)) || {}; } catch (e) { /* private mode */ }

  const shell = window.createShell({
    store: 'colouring-v1',
    unit: ['area', 'areas'],
    done: 'Finished with',
    names: PAGES.map((p) => p.name),
    picture: (n) => thumbs[n] || sketch(n),
    onLevel: (n) => open(n),
  });
  const album = (shell.saved && shell.saved.pages) || {}; // page -> [x, y, colour, pattern, ...]

  const sketches = {};
  /** An uncoloured page for the album. */
  function sketch(n) {
    if (!sketches[n]) {
      const svg = PAGES[n - 1].build().join('').replace(/<\w+[^>]*(rgba\(|opacity)[^>]*\/>/g, '').replace(/stroke="#[0-9a-f]+"/gi, 'stroke="#12323b"').replace(/fill="#(?!12323b)[0-9a-f]+"/gi, 'fill="#fff" stroke="#12323b" stroke-width="2.5"');
      sketches[n] = S.url(S.wrap(W, H, svg));
    }
    return sketches[n];
  }

  /* ---------- Pages ---------- */

  function open(n) {
    number = n;
    const mine = ++round;
    map = null;
    fills = [];
    history = [];
    waves = [];
    cursor = -1;
    zoom = { k: 1, x: 0, y: 0 };
    shell.enter(n);
    shell.say('');
    $('wait').hidden = false;
    $('onward').hidden = true;
    layout();
    for (const id of ['paint', 'lines', 'marks']) { const c = $(id); c.getContext('2d').clearRect(0, 0, c.width, c.height); }
    const pixels = Math.round(Math.min(1200, Math.max(840, size.w * Math.min(window.devicePixelRatio || 1, 3) * 1.15)));
    setTimeout(() => window.findRegions(PAGES[n - 1], pixels, (found) => {
      if (mine !== round) return;
      map = found;
      for (const id of ['paint', 'lines', 'marks']) { $(id).width = map.w; $(id).height = map.h; }
      paint = $('paint').getContext('2d');
      $('lines').getContext('2d').drawImage(map.lines, 0, 0);
      map.regions.forEach((region, r) => { if (!region.ink && !region.fill) paint.drawImage(layer(r, { c: region.color, p: 0 }), region.box[0], region.box[1]); }); // too small for a finger: coloured already
      const list = album[n] || [];
      for (let i = 0; i < list.length; i += 4) { const r = regionAt(list[i], list[i + 1]); if (r >= 0) { fills[r] = { c: list[i + 2], p: list[i + 3] }; colour(r); } }
      $('wait').hidden = true;
      refresh();
      $('onward').hidden = coloured() < total();
      if (n < 3 && !list.length) shell.say(n === 1 ? 'Choose a colour and tap an area' : 'You can also slide over the areas');
    }), 30);
  }

  const total = () => map.regions.filter((r) => r.fill).length;
  const coloured = () => fills.filter(Boolean).length;
  function refresh() {
    $('undo').disabled = !history.length;
    $('hint').disabled = !map || coloured() === total();
    if (map) shell.setMoves(coloured());
    keep();
  }
  function keep() {
    if (map) {
      const list = fills.flatMap((f, r) => (f ? [Math.round(map.regions[r].x), Math.round(map.regions[r].y), f.c, f.p] : []));
      if (list.length) album[number] = list; else delete album[number];
    }
    shell.save({ level: number, pages: album, order: 2 });
  }
  /** The small picture for the album, made when one leaves the page or opens the album. */
  function keepThumb() {
    if (!map) return;
    if (!coloured()) delete thumbs[number];
    else {
      const c = document.createElement('canvas');
      c.width = 150;
      c.height = 195;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 150, 195);
      g.imageSmoothingQuality = 'high';
      g.drawImage($('paint'), 0, 0, 150, 195);
      g.drawImage($('lines'), 0, 0, 150, 195);
      thumbs[number] = c.toDataURL('image/jpeg', 0.82);
    }
    try { localStorage.setItem(THUMBS, JSON.stringify(thumbs)); } catch (e) { /* full: the album shows the empty page */ }
  }

  /* ---------- Colours ---------- */

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const parts = new Map(); // small pictures of single areas

  /** A canvas with one area in its colour. */
  function layer(r, { c, p }) {
    const [x0, y0, x1, y1] = map.regions[r].box;
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
    const base = rgb(typeof c === 'string' ? c : COLOURS[c][0]);
    const dark = base[0] + base[1] + base[2] > 660;
    const second = base.map((v) => (dark ? v * 0.86 : v + (255 - v) * 0.42)); // the lighter tone of a pattern
    const out = new ImageData(w, h);
    const step = 15 * map.unit;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (map.labels[(y + y0) * map.w + x + x0] !== r) continue;
      const [px, py] = [x + x0, y + y0];
      let light = false;
      if (p === 1) { const row = Math.floor(py / step); const [dx, dy] = [((px + (row % 2) * step * 0.5) % step) - step / 2, (py % step) - step / 2]; light = dx * dx + dy * dy < step * step * 0.075; } else if (p === 2) light = (px + py) % step < step * 0.42; else if (p === 3) light = (Math.floor(px / step) + Math.floor(py / step)) % 2 === 0;
      const tone = light ? second : base;
      const i = (y * w + x) * 4;
      out.data[i] = tone[0];
      out.data[i + 1] = tone[1];
      out.data[i + 2] = tone[2];
      out.data[i + 3] = 255;
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').putImageData(out, 0, 0);
    return canvas;
  }
  function colour(r) { const [x, y] = map.regions[r].box; paint.drawImage(layer(r, fills[r] || { c: 0, p: 0 }), x, y); }

  function regionAt(x, y) { // in units of the page
    const [a, b] = [Math.round(x * map.unit), Math.round(y * map.unit)];
    if (a < 0 || b < 0 || a >= map.w || b >= map.h) return -1;
    const r = map.labels[b * map.w + a];
    return map.regions[r].fill ? r : -1;
  }
  /** The area under a finger, or the nearest one within reach. */
  function near(x, y, reach) {
    for (let d = 0; d <= reach; d += 1.5) for (let k = 0; k < (d ? 12 : 1); k++) { const r = regionAt(x + Math.cos(k * 0.524) * d, y + Math.sin(k * 0.524) * d); if (r >= 0) return r; }
    return -1;
  }

  function fill(r, next, x = map.regions[r].x, y = map.regions[r].y) {
    const old = fills[r];
    if (old && next && old.c === next.c && old.p === next.p) return;
    history.push({ r, old });
    if (history.length > 300) history.shift();
    const was = coloured();
    fills[r] = next;
    spread(r, x, y);
    refresh();
    shell.say('');
    $('onward').hidden = coloured() < total();
    if (was < total() && coloured() === total()) celebrate();
  }

  /** The colour runs through the area from where it was tapped. */
  function spread(r, x, y) {
    waves = waves.filter((w) => { if (w.r === r) colour(r); return w.r !== r; });
    if (reduced.matches) { colour(r); return; }
    const [x0, y0, x1, y1] = map.regions[r].box;
    const [a, b] = [x * map.unit, y * map.unit];
    const far = Math.max(...[[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([u, v]) => Math.hypot(u - a, v - b))) + 2;
    waves.push({ r, x: a, y: b, far, t: 0, img: layer(r, fills[r] || { c: 0, p: 0 }) });
    if (!frame) frame = requestAnimationFrame(tick);
  }
  let last = 0;
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    for (const wave of waves) {
      wave.t = Math.min(1, wave.t + dt / 0.38);
      const [x, y] = map.regions[wave.r].box;
      paint.save();
      paint.beginPath();
      paint.arc(wave.x, wave.y, wave.far * wave.t * (2 - wave.t), 0, 7);
      if (wave.t < 1) paint.clip();
      paint.drawImage(wave.img, x, y);
      paint.restore();
    }
    waves = waves.filter((wave) => wave.t < 1);
    if (waves.length) frame = requestAnimationFrame(tick); else { frame = 0; last = 0; }
  }

  function celebrate() {
    keepThumb();
    const mine = round;
    zoom = { k: 1, x: 0, y: 0 };
    place(true);
    shell.say('Finished! It’s in your album now');
    shell.announce('Finished! The picture is in your album now.');
    setTimeout(() => {
      if (mine !== round) return;
      Sound.win();
      shell.buzz([20, 40, 60]);
      if (reduced.matches) return;
      const g = $('marks').getContext('2d');
      const from = performance.now();
      (function party(now) { // small stars rise from the picture
        const t = (now - from) / 1000;
        if (mine !== round) return;
        g.clearRect(0, 0, map.w, map.h);
        if (t > 2.8) return;
        for (let i = 0; i < 46; i++) {
          const k = t * 0.55 - (i % 9) * 0.06;
          if (k < 0 || k > 1) continue;
          g.globalAlpha = Math.min(1, (1 - k) * 2.5);
          S.draw(g, i % 3 ? 'star' : 'heart', ((i * 0.618) % 1) * map.w + Math.sin(k * 6 + i) * 20, map.h * (1.05 - k * 1.05), (34 + (i % 4) * 12) * map.unit, Math.sin(k * 7 + i) * 0.4);
        }
        g.globalAlpha = 1;
        requestAnimationFrame(party);
      })(from);
    }, 450);
  }

  function undo() {
    if (!history.length || !map) return;
    const { r, old } = history.pop();
    fills[r] = old;
    Sound.drop();
    spread(r, map.regions[r].x, map.regions[r].y);
    shell.say('');
    refresh();
  }
  /** Colours one area the way the picture was meant. */
  function magic() {
    if (!map) return;
    let best = -1;
    map.regions.forEach((region, r) => { if (region.fill && !fills[r] && (best < 0 || region.size > map.regions[best].size)) best = r; });
    if (best < 0) return;
    Sound.merge(3 + (coloured() % 6));
    fill(best, { c: map.regions[best].color, p: 0 });
  }

  /* ---------- Showing ---------- */

  const swatches = COLOURS.map(([hex, name], i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.style.setProperty('--c', hex);
    el.setAttribute('aria-label', name);
    el.addEventListener('click', () => { color = i; Sound.pick(); showPalette(); });
    return el;
  });
  const patternButton = document.createElement('button');
  patternButton.type = 'button';
  patternButton.id = 'pattern';
  patternButton.addEventListener('click', () => { pattern = (pattern + 1) % PATTERNS.length; Sound.pick(); showPalette(); shell.announce(PATTERNS[pattern]); });
  $('palette').append(...swatches, patternButton);
  function showPalette() {
    swatches.forEach((el, i) => el.setAttribute('aria-pressed', String(i === color)));
    patternButton.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${SIGNS[pattern]}</svg>`;
    patternButton.setAttribute('aria-label', `Pattern: ${PATTERNS[pattern]}`);
  }

  function layout() {
    const box = $('stage').getBoundingClientRect();
    const beside = box.width > box.height;
    $('stage').classList.toggle('beside', beside);
    const list = $('palette').getBoundingClientRect();
    const k = Math.min((box.width - (beside ? list.width + 18 : 0)) / W, (box.height - (beside ? 0 : list.height + 10)) / H, 1.5);
    size = { w: Math.floor(W * k), h: Math.floor(H * k) };
    Object.assign($('view').style, { width: `${size.w}px`, height: `${size.h}px` });
    place();
  }
  function place(smooth = false) {
    zoom.k = Math.min(MOST, Math.max(1, zoom.k));
    zoom.x = Math.min(0, Math.max(size.w * (1 - zoom.k), zoom.x));
    zoom.y = Math.min(0, Math.max(size.h * (1 - zoom.k), zoom.y));
    $('scene').classList.toggle('smooth', smooth && !reduced.matches);
    $('scene').style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.k})`;
    $('zoom').setAttribute('aria-pressed', String(zoom.k > 1.02));
  }
  /** Zooms so that the point x, y of the view stays where it is. */
  function zoomTo(k, x, y, smooth) {
    const to = Math.min(MOST, Math.max(1, k));
    zoom = { k: to, x: x - ((x - zoom.x) / zoom.k) * to, y: y - ((y - zoom.y) / zoom.k) * to };
    place(smooth);
  }

  /* ---------- Input ---------- */

  const fingers = new Map();
  let moved = 0;
  const inView = (e) => { const box = $('view').getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };
  const spreadOf = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  $('view').addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('#onward')) return;
    if (!fingers.size) moved = 0; else moved = 99; // two fingers never colour
    fingers.set(e.pointerId, inView(e));
    $('view').setPointerCapture(e.pointerId);
    if (cursor >= 0) { cursor = -1; mark(); }
  });
  $('view').addEventListener('pointermove', (e) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const now = inView(e);
    if (fingers.size === 2) {
      const old = spreadOf();
      fingers.set(e.pointerId, now);
      const next = spreadOf();
      zoom.x += next.x - old.x;
      zoom.y += next.y - old.y;
      zoomTo(zoom.k * (next.d / Math.max(1, old.d)), next.x, next.y);
      return;
    }
    fingers.set(e.pointerId, now);
    const way = Math.hypot(now[0] - before[0], now[1] - before[1]);
    moved += way;
    if (moved > 14 && zoom.k <= 1.02 && map) { // sliding colours everything on the way that is still white
      const k = W / size.w;
      for (let d = 0; d <= way; d += 4) {
        const [x, y] = [0, 1].map((i) => (before[i] + ((now[i] - before[i]) * d) / (way || 1)) * k);
        const r = regionAt(x, y);
        if (r >= 0 && !fills[r]) tap(x, y, 0);
      }
    }
    if (moved > 9 && zoom.k > 1) { zoom.x += now[0] - before[0]; zoom.y += now[1] - before[1]; place(); }
  });
  $('view').addEventListener('pointerup', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.delete(e.pointerId);
    if (moved > 9 || fingers.size || !map) return;
    const [x, y] = inView(e);
    const k = W / size.w / zoom.k;
    tap((x - zoom.x) * k, (y - zoom.y) * k, 13 * k);
  });
  $('view').addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
  $('view').addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = inView(e); zoomTo(zoom.k * Math.exp(-e.deltaY / 400), x, y); }, { passive: false });

  function tap(x, y, reach) {
    const r = near(x, y, reach);
    if (r < 0) { Sound.tick(); return; }
    Sound.plink([392, 440, 494, 587, 659, 784, 880][coloured() % 7], 0.2);
    shell.buzz(8);
    fill(r, { c: color, p: pattern }, x, y);
  }

  /** A ring on the area the keyboard is at. */
  function mark() {
    const g = $('marks').getContext('2d');
    g.clearRect(0, 0, map.w, map.h);
    if (cursor < 0) return;
    const { x, y } = map.regions[cursor];
    for (const [c, w] of [['#fff', 9], ['#d6336c', 5]]) { g.beginPath(); g.arc(x * map.unit, y * map.unit, 13 * map.unit, 0, 7); g.lineWidth = w * map.unit; g.strokeStyle = c; g.stroke(); }
  }
  // Arrows go to the next area in that direction, Enter colours it.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || !map) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault();
      const from = cursor >= 0 ? map.regions[cursor] : { x: 0, y: 0 };
      let best = Infinity;
      let to = cursor;
      map.regions.forEach((region, r) => {
        if (!region.fill || r === cursor) return;
        const [dx, dy] = [region.x - from.x, region.y - from.y];
        const along = dx * dir[0] + dy * dir[1];
        const aside = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
        if (along > 2 && along + aside * 2 < best) { best = along + aside * 2; to = r; }
      });
      if (to < 0) to = map.regions.findIndex((region) => region.fill);
      cursor = to;
      const f = fills[cursor];
      shell.announce(f ? (typeof f.c === 'string' ? 'coloured by magic' : COLOURS[f.c][1]) : 'not coloured');
      mark();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0 && !e.target.closest('button, a')) { e.preventDefault(); tap(map.regions[cursor].x, map.regions[cursor].y, 0); shell.announce(COLOURS[color][1]); } else if (e.key === 'u') undo();
    else if (e.key === 'h') magic();
    else if (e.key === 'z') $('zoom').click();
  });

  $('undo').addEventListener('click', undo);
  $('hint').addEventListener('click', magic);
  $('onward').addEventListener('click', () => { keepThumb(); open((number % PAGES.length) + 1); });
  $('zoom').addEventListener('click', () => { if (zoom.k > 1.02) zoomTo(1, 0, 0, true); else zoomTo(2.2, size.w / 2, size.h / 2, true); });
  $('level').addEventListener('click', keepThumb, true); // before the album opens
  window.addEventListener('pagehide', keepThumb);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepThumb(); });

  for (const name of ['star', 'heart']) S.image(name);
  showPalette();
  shell.applySettings();
  open(shell.saved ? Math.min(shell.saved.level, PAGES.length) : 1);
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
