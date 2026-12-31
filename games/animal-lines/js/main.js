/* The grid, the list, the dance at the end and input. Menus, times and saving live in shared/shell.js. */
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
  const COLOURS = ['#ff8a3c', '#4a8fe8', '#e8558f', '#3aa76d', '#8f5fe0', '#d99a00', '#1fa5b5', '#e2504a', '#7d8f2a'];
  const DANCE = 3.6; // seconds

  let level = null;
  let found = []; // numbers of lines
  let hints = 0;
  let hinted = -1;
  let won = false;
  let pick = null; // { from, cells }: what the finger is on
  let wrong = null; // { cells, t }
  let hops = []; // { cells, t }: animals that jump because they were found
  let party = 0;
  let dancers = [];
  let cursor = -1; // for the keyboard
  let flip = false; // in a wide window the grid lies on its side
  let cell = 40;
  let box = { x: 0, y: 0, w: 1, h: 1 };
  let sprites = {};
  let theme = {};
  let [clock, last, frame] = [0, 0, 0];

  const shell = window.createShell({ store: 'animal-lines-v1', unit: ['second', 'seconds'], done: 'All lines found in', timed: true, onLevel: (number) => startLevel(number) });
  window.onpagehide = () => save();
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    found = saved ? saved.found.filter((i) => i < level.lines.length) : [];
    hints = saved ? saved.hints : 0;
    hinted = -1;
    won = false;
    pick = null;
    wrong = null;
    hops = [];
    party = 0;
    cursor = -1;
    shell.enter(number);
    shell.setMoves(saved ? saved.time : 0);
    $('list').className = '';
    $('list').replaceChildren(...level.lines.map((line) => {
      const li = document.createElement('li');
      for (const a of line.animals) { const img = new Image(); img.src = S.url(S.wrap(120, 120, S.G(60, 110, 1, S.thing(L.ANIMALS[a])), ' width="180" height="180"')); img.alt = ''; li.append(img); }
      return li;
    }));
    layout();
    showList();
    save();
    if (found.length) return;
    if (number === 1) shell.say('Find these lines and slide along them');
    else if (number === 4) shell.say('Now lines can slant too');
    else if (number === 12) shell.say('Now lines can run backwards too');
  }
  function save() { if (level && !won) shell.save({ level: level.number, found, hints, time: shell.time() }); }

  const nameOf = (i) => level.lines[i].animals.map((a) => L.ANIMALS[a]).join(', ');
  function showList() {
    [...$('list').children].forEach((li, i) => {
      const at = found.indexOf(i);
      li.classList.toggle('found', at >= 0);
      li.classList.toggle('hint', i === hinted);
      li.style.setProperty('--line', COLOURS[at % COLOURS.length]);
      li.setAttribute('aria-label', `${nameOf(i)}${at >= 0 ? ', found' : ''}`);
    });
  }

  /* ---------- Playing ---------- */

  function find(i) {
    found.push(i);
    hinted = -1;
    pick = null;
    const left = level.lines.length - found.length;
    won = !left;
    level.lines[i].cells.forEach((_, k) => setTimeout(() => Sound.plink([523, 587, 659, 784, 880, 1047, 1175][k % 7], 0.2), k * 70));
    shell.buzz(14);
    shell.say('');
    hops.push({ cells: level.lines[i].cells, t: 0 });
    showList();
    shell.announce(`Found: ${nameOf(i)}. ${left ? `${left} to go.` : 'All lines found.'}`);
    save();
    if (won) finish();
    wake();
  }

  function finish() {
    shell.stopClock();
    shell.save({ level: level.number + 1, found: [], hints: 0, time: 0 });
    const mine = level;
    setTimeout(() => {
      if (level !== mine) return;
      Sound.win();
      shell.buzz([20, 40, 60]);
      startDance();
    }, 750);
    setTimeout(() => { if (level === mine && won) shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '' }); }, 750 + (reduced.matches ? 900 : DANCE * 1000));
  }

  /** Everybody from the lines takes a place in rows and dances. */
  function startDance() {
    const cells = [...new Set(level.lines.flatMap((line) => line.cells))];
    const across = Math.max(3, Math.ceil(Math.sqrt((cells.length * box.w) / box.h)));
    const rows = Math.ceil(cells.length / across);
    const size = Math.min(box.w / across, box.h / rows, 92);
    dancers = cells.map((c, i) => {
      const row = Math.floor(i / across);
      const inRow = row === rows - 1 ? cells.length - row * across : across;
      return { c, x: box.x + box.w / 2 + ((i % across) - (inRow - 1) / 2) * size, y: box.y + box.h / 2 + (row - (rows - 1) / 2) * size, size, row, i };
    });
    $('list').classList.add('over');
    party = 0.001;
    cursor = -1;
    wake();
  }

  /** The first press shows where a line begins, the second one finds it. */
  function hint() {
    if (won) return;
    if (hinted >= 0) { hints++; find(hinted); return; }
    hinted = level.lines.findIndex((_, i) => !found.includes(i));
    hints++;
    showList();
    shell.say('The marked line begins here');
    const c = level.lines[hinted].cells[0];
    shell.announce(`Hint: ${nameOf(hinted)} begins at ${placeName(c)}. Press Hint again to find it.`);
    save();
    wake();
  }

  function choose(cells) {
    if (cells.length < 2) return false;
    const i = L.match(level, cells);
    if (i >= 0 && !found.includes(i)) { find(i); return true; }
    if (i < 0) { wrong = { cells, t: 0 }; Sound.tick(); }
    wake();
    return false;
  }

  /* ---------- Drawing ---------- */

  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    theme = { panel: css.getPropertyValue('--panel').trim(), grass: dark ? ['#2c4a3a', '#294536'] : ['#d3ebb9', '#c9e4ab'], glow: dark ? 0.75 : 0.62 };
    wake();
  }

  function layout() {
    if (!level) return;
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    flip = area.width > area.height;
    $('stage').classList.toggle('beside', flip);
    const [w, h] = flip ? [level.h, level.w] : [level.w, level.h];
    let list;
    for (let icon = 34; ; icon -= 2) { // the list gets smaller until all fits
      $('list').style.setProperty('--icon', `${icon}px`);
      $('list').style.width = flip ? 'auto' : `${Math.min(area.width, 640)}px`;
      list = $('list').getBoundingClientRect();
      if (icon <= 20 || (flip ? list.height <= area.height && list.width < area.width * 0.4 : list.height < area.height * 0.3)) break;
    }
    cell = Math.floor(Math.min((area.width - (flip ? list.width + 22 : 0) - 4) / w, (area.height - (flip ? 0 : list.height + 14) - 4) / h, 84));
    Object.assign($('grid').style, { width: `${w * cell}px`, height: `${h * cell}px` });
    const at = $('grid').getBoundingClientRect();
    box = { x: at.left, y: at.top, w: at.width, h: at.height };
    sprites = {};
    wake();
  }

  const spot = (c) => { const [x, y] = [c % level.w, Math.floor(c / level.w)]; return flip ? [box.x + (y + 0.5) * cell, box.y + (x + 0.5) * cell] : [box.x + (x + 0.5) * cell, box.y + (y + 0.5) * cell]; };
  const placeName = (c) => { const [x, y] = [c % level.w, Math.floor(c / level.w)]; return flip ? `row ${x + 1}, column ${y + 1}` : `row ${y + 1}, column ${x + 1}`; };

  /** An animal with its middle at x, y; drawn from a small picture of just the right size. */
  function animal(a, x, y, size, turn = 0) {
    const key = `${a} ${Math.round(size)}`;
    const k = size / 128; // the widest are 122 wide
    if (!sprites[key]) {
      const img = S.image(L.ANIMALS[a]);
      if (!img.complete || !img.naturalWidth) return;
      const c = document.createElement('canvas');
      c.width = Math.ceil(160 * k * canvas.dpr);
      c.height = Math.ceil(136 * k * canvas.dpr);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      sprites[key] = c;
    }
    ctx.save();
    ctx.translate(x, y + 46 * k);
    if (turn) ctx.rotate(turn);
    ctx.drawImage(sprites[key], -80 * k, -124 * k, 160 * k, 136 * k);
    ctx.restore();
  }

  function capsule(cells, color, alpha, width = 0.86) {
    const [a, b] = [spot(cells[0]), spot(cells[cells.length - 1])];
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(b[0] + 0.01, b[1]);
    ctx.lineCap = 'round';
    ctx.lineWidth = cell * width;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  function ring(c, color) {
    ctx.beginPath();
    ctx.arc(...spot(c), cell * 0.46 + (reduced.matches ? 0 : Math.sin(clock * 6) * 2), 0, TURN);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const [w, h] = flip ? [level.h, level.w] : [level.w, level.h];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 18);
    ctx.clip();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { ctx.fillStyle = theme.grass[(x + y) % 2]; ctx.fillRect(box.x + x * cell, box.y + y * cell, cell + 1, cell + 1); }
    const gone = party ? Math.min(1, party * 2) : 0;
    found.forEach((i, k) => capsule(level.lines[i].cells, COLOURS[k % COLOURS.length], theme.glow * (1 - gone)));
    if (pick) capsule(pick.cells, '#fff', 0.85);
    if (wrong) capsule(wrong.cells, '#8a9a9c', 0.6 * (1 - wrong.t / 0.4));
    ctx.restore();

    const dancing = new Set(party ? dancers.map((d) => d.c) : []);
    level.grid.forEach((a, c) => {
      if (dancing.has(c)) return;
      if (gone === 1) return;
      let [x, y] = spot(c);
      let turn = 0;
      for (const hop of hops) {
        const at = hop.cells.indexOf(c);
        if (at < 0) continue;
        const t = (hop.t - at * 0.07) / 0.45;
        if (t > 0 && t < 1) { y -= Math.sin(t * Math.PI) * cell * 0.55; turn = Math.sin(t * TURN) * 0.25; }
      }
      ctx.globalAlpha = 1 - gone;
      animal(a, x, y, cell * 0.95, turn);
      ctx.globalAlpha = 1;
    });
    if (party) drawDance();
    if (hinted >= 0) ring(level.lines[hinted].cells[0], '#d6336c');
    if (cursor >= 0 && !party) ring(cursor, '#12323b');
  }

  function drawDance() {
    const still = reduced.matches;
    if (!still) for (let i = 0; i < 60; i++) { // confetti
      const t = party * 0.42 - (i % 12) * 0.05;
      if (t < 0 || t > 1.1) continue;
      ctx.save();
      ctx.translate(box.x + ((i * 0.618) % 1) * box.w + Math.sin(party * 3 + i) * 12, box.y - 20 + t * (box.h + 40));
      ctx.rotate(party * 4 + i);
      ctx.fillStyle = COLOURS[i % COLOURS.length];
      ctx.fillRect(-5, -3.5, 10, 7);
      ctx.restore();
    }
    for (const d of dancers) {
      const k = still ? 1 : Math.min(1, party / 0.7);
      const go = k * k * (3 - 2 * k);
      const [x, y] = spot(d.c);
      const beat = still || k < 1 ? 0 : (party - 0.7) * 2.4;
      const step = beat ? Math.abs(Math.sin(beat * Math.PI + (d.i % 2) * Math.PI * 0.5)) : 0; // one after the other
      const sway = beat ? Math.sin(beat * Math.PI) * (d.row % 2 ? -1 : 1) : 0;
      const spin = beat > 5 && beat < 6 ? (beat - 5) * TURN : sway * 0.22;
      const size = (k < 1 ? d.size : cell + (d.size - cell) * go) * 0.95; // one size on the way, so that no new pictures are needed
      animal(level.grid[d.c], x + (d.x - x) * go + sway * d.size * 0.1, y + (d.y - y) * go - Math.sin(k * Math.PI) * cell * 0.8 - step * d.size * 0.2, size, spin);
    }
  }

  function wake() { if (!frame && level) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    for (const hop of hops) hop.t += dt;
    hops = hops.filter((hop) => hop.t < 1.1 && !reduced.matches);
    if (wrong) { wrong.t += dt; if (wrong.t > 0.4) wrong = null; }
    if (party) party += dt;
    draw();
    if (hops.length || wrong || (party && party < DANCE + 4 && !reduced.matches) || (hinted >= 0 && !reduced.matches)) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  /** Where a finger is, in cells; the middle of a cell is a whole number. */
  function under(e) {
    const [a, b] = [(e.clientX - box.x) / cell - 0.5, (e.clientY - box.y) / cell - 0.5];
    return flip ? [b, a] : [a, b];
  }
  const cellAt = ([x, y]) => { const [a, b] = [Math.round(x), Math.round(y)]; return a >= 0 && b >= 0 && a < level.w && b < level.h ? b * level.w + a : -1; };
  let finger = null;
  $('grid').addEventListener('pointerdown', (e) => {
    if (e.button || won || finger !== null) return;
    const c = cellAt(under(e));
    if (c < 0) return;
    cursor = -1;
    finger = e.pointerId;
    if (pick && pick.from !== c) { // tapped the other end
      const cells = L.between(level.w, level.h, pick.from, c % level.w, Math.floor(c / level.w));
      if (cells[cells.length - 1] === c) { pick = null; finger = null; choose(cells); return; }
    }
    pick = { from: c, cells: [c], fresh: !pick };
    Sound.pick();
    wake();
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger || !pick) return;
    const cells = L.between(level.w, level.h, pick.from, ...under(e));
    if (cells.length === pick.cells.length && cells[cells.length - 1] === pick.cells[pick.cells.length - 1]) return;
    pick.cells = cells;
    Sound.tick();
    shell.buzz(4);
    wake();
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => {
    if (e.pointerId !== finger) return;
    finger = null;
    if (!pick) return;
    if (pick.cells.length === 1) { if (!pick.fresh || type === 'pointercancel') pick = null; wake(); return; } // one end is marked, the other may follow
    const { cells } = pick;
    pick = null;
    if (type === 'pointerup') choose(cells); else wake();
  });

  // Arrows move the ring, Enter marks one end and then the other.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      if (cursor < 0) cursor = 0;
      else {
        const [dx, dy] = flip ? [way[1], way[0]] : way;
        cursor = ((Math.floor(cursor / level.w) + dy + level.h) % level.h) * level.w + (((cursor % level.w) + dx + level.w) % level.w);
      }
      if (pick) pick.cells = L.between(level.w, level.h, pick.from, cursor % level.w, Math.floor(cursor / level.w));
      shell.announce(`${L.ANIMALS[level.grid[cursor]]}, ${placeName(cursor)}`);
      wake();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0 && !e.target.closest('button, a')) {
      e.preventDefault();
      if (pick) { const { cells } = pick; pick = null; if (!choose(cells)) shell.announce('Not a line from the list.'); } else { pick = { from: cursor, cells: [cursor] }; shell.announce('One end marked.'); wake(); }
    } else if (e.key === 'Escape') { pick = null; wake(); } else if (e.key === 'h') hint();
  });
  $('hint').addEventListener('click', hint);

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  for (const name of L.ANIMALS) S.image(name).addEventListener('load', wake);
  readTheme();
  const { saved } = shell;
  if (saved && saved.found) startLevel(saved.level, saved); else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
