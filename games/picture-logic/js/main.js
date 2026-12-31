/* The grid, painting and input. Menus, scores, clock and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const { EMPTY, FULL, CROSS } = L;
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let level = null;
  let cells = [];
  let history = [];
  let hints = 0;
  let marking = false; // the pen makes crosses
  let hinted = null; // { line, cells } or { wrong: cells }
  let won = false;
  let reveal = 0; // 0 to 1 while the drawing appears
  let picture = null;
  let cursor = -1;
  let paint = null; // { from, to, last: cell, axis } while a finger is down
  let pops = new Map(); // cell -> seconds since it changed
  let unit = 20;
  let left = 0; // of the cells, without the numbers
  let top = 0;
  let gutter = [2, 2]; // room for numbers, in cells
  let theme = {};
  let last = 0;
  let frame = 0;

  const shell = window.createShell({
    store: 'picture-logic-v1',
    done: 'Found in',
    timed: true,
    settings: { fill: true },
    onLevel: (number) => startLevel(number),
  });
  const { settings } = shell.progress;
  const unpack = (text) => text.split('').map(Number);

  function startLevel(number, saved) {
    level = L.createLevel(number);
    cells = saved ? unpack(saved.cells) : new Array(level.w * level.h).fill(EMPTY);
    history = saved ? saved.history : [];
    hints = saved ? saved.hints : 0;
    won = false;
    reveal = 0;
    hinted = null;
    cursor = -1;
    paint = null;
    pops = new Map();
    picture = new Image();
    picture.src = window.Scenery.url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${level.box}" preserveAspectRatio="none" width="${level.w * 60}" height="${level.h * 60}">${window.Scenery.thing(level.thing)}</svg>`);
    const longest = (list) => Math.max(1, ...list.map((c) => c.length));
    gutter = [longest(level.clues.slice(0, level.h)) * 0.72 + 0.35, longest(level.clues.slice(level.h)) * 0.82 + 0.3];
    setMarking(false);
    shell.setMoves(saved ? saved.time : 0);
    shell.enter(number);
    layout();
    refresh();
    if (history.length) shell.say('');
    else shell.say(number === 1 ? 'Numbers tell how many to fill' : number === 2 ? 'Drag to fill several cells' : number === 4 ? 'Cross marks what stays empty' : '');
  }

  function refresh() {
    $('undo').disabled = !history.length;
    $('restart').disabled = !cells.some(Boolean);
    if (!won) shell.save({ level: level.number, cells: cells.join(''), history: history.slice(-50), hints, time: shell.time() });
    wake();
  }

  function setMarking(on) {
    marking = on;
    $('pen').setAttribute('aria-pressed', String(!on));
    $('cross').setAttribute('aria-pressed', String(on));
  }

  /* ---------- Playing ---------- */

  function remember() {
    history.push(cells.join(''));
    if (history.length > 300) history.shift();
  }

  function put(cell, d) {
    if (cells[cell] === d) return;
    cells[cell] = d;
    pops.set(cell, 0);
  }

  /** After a stroke: lines that are complete get their crosses, and perhaps the picture is ready. */
  function settle(changed) {
    if (settings.fill) {
      const { w, h } = level;
      const lines = new Set(changed.flatMap((c) => [Math.floor(c / w), h + (c % w)]));
      for (const l of lines) {
        const full = level.lines[l].filter((c) => cells[c] === FULL).length;
        if (full && L.lineDone(level, cells, l)) for (const c of level.lines[l]) if (cells[c] === EMPTY) put(c, CROSS);
      }
    }
    if (!level.goal.some((full, c) => full && cells[c] !== FULL) && L.isDone(level, cells)) { win(); return; }
    refresh();
  }

  const named = () => (level.thing === 'scissors' ? 'These are scissors' : `It is ${'aeiou'.includes(level.thing[0]) ? 'an' : 'a'} ${level.thing}`);

  function win() {
    won = true;
    shell.stopClock();
    shell.save({ level: level.number + 1 });
    refresh();
    shell.say('');
    shell.announce(`The picture is ready. ${named()}.`);
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    if (reduced.matches) reveal = 1;
    wake();
    setTimeout(() => {
      if (level === mine && won) shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '', say: `${named()}${hints ? '!' : ', and all by yourself!'}` });
    }, 2500);
  }

  /** What painting does is decided by the first cell and stays the same for the whole stroke. */
  function begin(cell) {
    forget();
    const d = cells[cell];
    const to = d === EMPTY ? (marking ? CROSS : FULL) : d === (marking ? CROSS : FULL) ? EMPTY : marking ? CROSS : FULL;
    remember();
    paint = { from: d, to, last: cell, first: cell, axis: -1, changed: [cell] };
    put(cell, to);
    Sound[to === FULL ? 'drop' : 'tick']();
    shell.buzz(7);
    shell.say('');
    wake();
  }

  function extend(cell) {
    if (!paint || cell === paint.last) return;
    const { w } = level;
    const [x0, y0] = [paint.first % w, Math.floor(paint.first / w)];
    let [x, y] = [cell % w, Math.floor(cell / w)];
    if (paint.axis < 0) paint.axis = Math.abs(x - x0) >= Math.abs(y - y0) ? 0 : 1;
    if (paint.axis === 0) y = y0; else x = x0; // strokes are straight
    let [px, py] = [paint.last % w, Math.floor(paint.last / w)];
    while (px !== x || py !== y) {
      px += Math.sign(x - px);
      py += Math.sign(y - py);
      const c = py * w + px;
      if (cells[c] !== paint.from) continue; // leave alone what was there already
      put(c, paint.to);
      paint.changed.push(c);
      Sound.tick();
      shell.buzz(4);
    }
    paint.last = y * w + x;
    wake();
  }

  function finish() {
    if (!paint) return;
    const { changed } = paint;
    paint = null;
    if (!won) settle(changed);
  }

  function undo() {
    if (won || !history.length) return;
    forget();
    const before = unpack(history.pop());
    before.forEach((d, c) => put(c, d));
    shell.say('');
    Sound.drop();
    refresh();
  }

  function restart() { // can be undone
    if (won || !cells.some(Boolean)) return;
    forget();
    remember();
    cells.forEach((d, c) => put(c, EMPTY));
    shell.say('');
    Sound.drop();
    refresh();
  }

  function forget() {
    if (!hinted) return;
    hinted = null;
    shell.say('');
    wake();
  }

  /** The first press shows a line where something is certain, or what is wrong; the second one fills it in. */
  function hint() {
    if (won) return;
    if (hinted) {
      const now = hinted;
      hinted = null;
      hints++;
      remember();
      if (now.wrong) now.wrong.forEach((c) => put(c, EMPTY)); else now.cells.forEach(([c, d]) => put(c, d));
      Sound.pick();
      shell.say('');
      settle(now.wrong || now.cells.map(([c]) => c));
      return;
    }
    const wrong = L.mistakes(level, cells);
    if (wrong.length) {
      hinted = { wrong };
      shell.say(`${wrong.length === 1 ? 'One cell is' : `${wrong.length} cells are`} wrong. Hint again clears ${wrong.length === 1 ? 'it' : 'them'}`);
    } else {
      hinted = L.hint(level, cells);
      if (!hinted) return;
      shell.say('Press Hint again to fill this in');
      const l = hinted.line;
      shell.announce(`Hint: ${l < level.h ? `row ${l + 1}` : `column ${l - level.h + 1}`}, ${level.clues[l].join(' ') || 'empty'}. Press Hint again to fill it in.`);
    }
    wake();
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }

  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    theme = { ink: v('--ink'), bg: v('--bg'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), accent: v('--accent'), full: v('--full') };
    wake();
  }

  function layout() {
    const area = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    const [w, h] = [level.w + gutter[0], level.h + gutter[1]];
    unit = Math.floor(Math.min(area.width / w, area.height / h, 44));
    left = Math.round(area.left + (area.width - unit * w) / 2 + unit * gutter[0]);
    top = Math.round(area.top + (area.height - unit * h) / 2 + unit * gutter[1]);
    wake();
  }

  function drawClues() {
    const { h, clues } = level;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    clues.forEach((clue, l) => {
      const done = L.lineDone(level, cells, l);
      const row = l < h;
      const here = hinted && hinted.line === l;
      if (here || l % 2 === 0) {
        ctx.fillStyle = here ? theme.accent : theme.panel;
        ctx.globalAlpha = here ? 1 : 0.75;
        ctx.beginPath();
        if (row) ctx.roundRect(left - unit * gutter[0], top + l * unit + 1, unit * gutter[0] - 3, unit - 2, 5);
        else ctx.roundRect(left + (l - h) * unit + 1, top - unit * gutter[1], unit - 2, unit * gutter[1] - 3, 5);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = here ? theme.bg : theme.ink;
      ctx.globalAlpha = done && !here ? 0.32 : 1;
      ctx.font = `700 ${Math.min(unit * 0.64, 21)}px "Bricolage Grotesque", sans-serif`;
      (clue.length ? clue : [0]).forEach((n, i, all) => {
        const back = all.length - 1 - i;
        if (row) ctx.fillText(n, left - 4 - unit * (0.42 + back * 0.72), top + (l + 0.54) * unit);
        else ctx.fillText(n, left + (l - h + 0.5) * unit, top - 4 - unit * (0.4 + back * 0.82));
      });
      ctx.globalAlpha = 1;
    });
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    const { w, h } = level;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.globalAlpha = 1 - reveal * 0.8;
    drawClues();
    ctx.globalAlpha = 1;
    ctx.fillStyle = theme.panel;
    ctx.beginPath();
    ctx.roundRect(left - 1, top - 1, w * unit + 2, h * unit + 2, 6);
    ctx.fill();
    if (hinted && hinted.line !== undefined) {
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha = 0.16;
      const l = hinted.line;
      if (l < h) ctx.fillRect(left, top + l * unit, w * unit, unit); else ctx.fillRect(left + (l - h) * unit, top, unit, h * unit);
      ctx.globalAlpha = 1;
    }
    const wrong = new Set(hinted && hinted.wrong ? hinted.wrong : []);
    cells.forEach((d, c) => {
      if (!d) return;
      const [x, y] = [left + (c % w) * unit, top + Math.floor(c / w) * unit];
      const t = pops.has(c) && !reduced.matches ? Math.min(1, pops.get(c) / 0.13) : 1;
      if (d === FULL) {
        const inset = 1.2 + (1 - t) * unit * 0.3;
        ctx.fillStyle = wrong.has(c) ? '#e23b3f' : theme.full;
        ctx.globalAlpha = 1 - reveal;
        ctx.beginPath();
        ctx.roundRect(x + inset, y + inset, unit - 2 * inset, unit - 2 * inset, unit * 0.16);
        ctx.fill();
      } else {
        const r = unit * 0.17 * t;
        ctx.globalAlpha = (1 - reveal) * (wrong.has(c) ? 1 : 0.55);
        ctx.strokeStyle = wrong.has(c) ? '#e23b3f' : theme.muted;
        ctx.lineWidth = Math.max(1.6, unit * 0.075);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + unit / 2 - r, y + unit / 2 - r);
        ctx.lineTo(x + unit / 2 + r, y + unit / 2 + r);
        ctx.moveTo(x + unit / 2 + r, y + unit / 2 - r);
        ctx.lineTo(x + unit / 2 - r, y + unit / 2 + r);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1 - reveal; // thin lines, and a thicker one after every five
    for (let i = 1; i < w; i++) { ctx.fillStyle = i % 5 ? theme.line : theme.muted; ctx.fillRect(left + i * unit - (i % 5 ? 0.5 : 1), top, i % 5 ? 1 : 2, h * unit); }
    for (let i = 1; i < h; i++) { ctx.fillStyle = i % 5 ? theme.line : theme.muted; ctx.fillRect(left, top + i * unit - (i % 5 ? 0.5 : 1), w * unit, i % 5 ? 1 : 2); }
    if (reveal > 0 && picture.complete && picture.naturalWidth) {
      ctx.globalAlpha = reveal;
      ctx.save();
      const grow = 1 + Math.sin(Math.min(1, reveal) * Math.PI) * 0.05;
      ctx.translate(left + (w * unit) / 2, top + (h * unit) / 2);
      ctx.scale(level.turned ? -grow : grow, grow);
      ctx.drawImage(picture, (-w * unit) / 2, (-h * unit) / 2, w * unit, h * unit);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (cursor >= 0 && !won) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(left + (cursor % w) * unit + 1, top + Math.floor(cursor / w) * unit + 1, unit - 2, unit - 2, 4);
      ctx.stroke();
    }
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    for (const [c, t] of pops) if (t > 0.2) pops.delete(c); else pops.set(c, t + dt);
    if (won && reveal < 1) reveal = Math.min(1, reveal + dt * 1.3);
    draw();
    if (pops.size || (won && reveal < 1)) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  function cellAt(e, clamp) {
    let [x, y] = [Math.floor((e.clientX - left) / unit), Math.floor((e.clientY - top) / unit)];
    if (clamp) { x = Math.max(0, Math.min(level.w - 1, x)); y = Math.max(0, Math.min(level.h - 1, y)); }
    return x < 0 || y < 0 || x >= level.w || y >= level.h ? -1 : y * level.w + x;
  }
  $('board').addEventListener('contextmenu', (e) => e.preventDefault());
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || won || e.button === 1) return;
    const cell = cellAt(e);
    if (cell < 0) return;
    cursor = -1;
    $('board').setPointerCapture(e.pointerId);
    const other = e.button === 2; // the right button uses the other pen
    if (other) marking = !marking;
    begin(cell);
    if (other) marking = !marking;
  });
  $('board').addEventListener('pointermove', (e) => { if (e.isPrimary && paint) extend(cellAt(e, true)); });
  $('board').addEventListener('pointerup', finish);
  $('board').addEventListener('pointercancel', finish);

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      const from = Math.max(0, cursor);
      const x = Math.max(0, Math.min(level.w - 1, (from % level.w) + (cursor < 0 ? 0 : way[0])));
      const y = Math.max(0, Math.min(level.h - 1, Math.floor(from / level.w) + (cursor < 0 ? 0 : way[1])));
      cursor = y * level.w + x;
      shell.announce(`Row ${y + 1}, column ${x + 1}, ${['open', 'filled', 'crossed'][cells[cursor]]}. Row ${level.clues[y].join(' ') || 0}, column ${level.clues[level.h + x].join(' ') || 0}.`);
      wake();
    } else if ((key === ' ' || key === 'enter') && cursor >= 0 && document.activeElement === $('board')) { e.preventDefault(); begin(cursor); finish(); }
    else if (key === 'x' && cursor >= 0) { marking = !marking; begin(cursor); marking = !marking; finish(); }
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('pen').addEventListener('click', () => { setMarking(false); Sound.tick(); });
  $('cross').addEventListener('click', () => { setMarking(true); Sound.tick(); });
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  window.addEventListener('pagehide', () => { if (level) refresh(); });

  readTheme();
  shell.applySettings();
  const { saved } = shell;
  if (saved && saved.cells) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
