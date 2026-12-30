/* Game state and input. Menus, scores, clock and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null; // what createLevel() returned
  let land = null;
  let fixed = new Set(); // links that are there from the start
  let locked = new Set(); // cells that are given
  let links = new Set();
  let marks = []; // per cell: 1 track here, -1 no track, 0 nothing
  let history = [];
  let hints = 0;
  let number = 1;
  let won = false;
  let hinted = null;
  let cursor = -1; // keyboard position

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'rainy-rails-v1',
    done: 'Line opened in',
    timed: true,
    onLevel: (n) => startLevel(n),
  });

  function startLevel(n, saved) {
    level = L.createLevel(n);
    land = level.land;
    number = n;
    locked = new Set(level.given);
    const right = new Set(level.solution);
    fixed = new Set(level.given.flatMap((cell) => land.linksOf[cell]).filter((k) => right.has(k)));
    links = new Set(saved ? saved.links : fixed);
    marks = saved ? saved.marks : new Array(land.n).fill(0);
    history = saved ? saved.history : [];
    hints = saved ? saved.hints : 0;
    won = false;
    cursor = -1;
    view.setCursor(-1);
    view.setLevel(level);
    shell.setMoves(saved ? saved.time : 0);
    shell.enter(n);
    relayout();
    shell.say(n === 1 && !history.length ? 'Drag to lay track. The numbers count it.' : '');
    refresh(false);
  }

  const snapshot = () => ({ links: [...links], marks: marks.slice() });

  function refresh(animate) {
    view.setView({ links, marks, counts: L.lineCounts(land, links, marks) }, animate);
    $('undo').disabled = !history.length;
    $('restart').disabled = links.size === fixed.size && !marks.some(Boolean);
    save();
  }

  function save() {
    if (won) return;
    shell.save({ level: number, ...snapshot(), history, hints, time: shell.time() });
  }

  const relayout = () => { if (level) view.layout($('stage').getBoundingClientRect()); };

  /* ---------- Drawing track ---------- */

  const has = (cell) => land.linksOf[cell].some((k) => links.has(k));

  function change(work) {
    const before = snapshot();
    work();
    if (before.links.length === links.size && before.links.every((k) => links.has(k)) && before.marks.every((m, i) => m === marks[i])) return false;
    history.push(before);
    if (history.length > 120) history.shift();
    after();
    return true;
  }

  function after() {
    clearHint();
    refresh(true);
    if (L.isSolved(level, links)) win();
  }

  /** Lays one link. A cell has room for two, so the oldest one that may go makes place. */
  function addLink(k, keep) {
    if (links.has(k) || fixed.has(k)) return false;
    const cells = land.ends.get(k);
    if (cells.some((c) => locked.has(c))) return false;
    for (const c of cells) {
      const there = [...links].filter((other) => land.linksOf[c].includes(other));
      if (there.length < 2) continue;
      const spare = there.find((other) => !fixed.has(other) && other !== keep);
      if (spare === undefined) return false;
      links.delete(spare);
    }
    links.add(k);
    for (const c of cells) if (marks[c] < 0) marks[c] = 0;
    return true;
  }

  function win() {
    won = true;
    clearHint();
    shell.stopClock();
    shell.save({ level: number + 1 });
    view.setCursor(-1);
    view.startTrain();
    Sound.whistle();
    shell.buzz([20, 40, 60]);
    const mine = level;
    setTimeout(() => {
      if (level !== mine || !won) return;
      Sound.win();
      shell.finish(0, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '' });
    }, reducedMotion() ? 500 : 3200);
  }
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function undo() {
    if (won || !history.length) return;
    const last = history.pop();
    links = new Set(last.links);
    marks = last.marks;
    Sound.drop();
    clearHint();
    refresh(false);
  }

  /** Restarting can be undone, so it never needs a confirmation. The clock keeps running. */
  function restart() {
    if (won) return;
    change(() => { links = new Set(fixed); marks = new Array(land.n).fill(0); });
    Sound.drop();
  }

  /* ---------- Hints ---------- */

  function clearHint() {
    if (hinted) shell.say('');
    hinted = null;
    view.setHint(null);
  }

  /** The first press explains the next step, the second one does it. */
  function hint() {
    if (won) return;
    if (hinted) {
      const step = hinted;
      change(() => {
        if (step.link !== undefined) { if (step.value > 0) { links.add(step.link); for (const c of land.ends.get(step.link)) marks[c] = 0; } else links.delete(step.link); }
        else marks[step.cell] = step.value;
      });
      Sound.turn();
      return;
    }
    const step = L.nextStep(level, links, marks);
    if (!step) return;
    hints++;
    hinted = step;
    view.setHint({ cells: step.link !== undefined ? land.ends.get(step.link) : [step.cell], line: step.line });
    const what = step.wrong ? '' : step.link !== undefined ? 'Track goes here. ' : step.value > 0 ? 'Track here. ' : 'No track here. ';
    shell.say(`${what}${step.why}.`);
    shell.announce(`${what}${step.why}. Press Hint again to do it.`);
    save();
  }

  /* ---------- Input ---------- */

  let drag = null; // { at, start, moved, erase, before, last }

  function begin(e) {
    if (!e.isPrimary || e.button || won) return;
    cursor = -1;
    view.setCursor(-1);
    const spot = view.pick(e.clientX, e.clientY);
    if (!spot) return;
    $('board').setPointerCapture(e.pointerId);
    drag = spot.line !== undefined ? { line: spot.line } : { at: spot.cell, moved: false, erase: null, before: snapshot(), last: -1 };
  }

  function move(e) {
    if (!drag || !e.isPrimary || drag.line !== undefined) return;
    const spot = view.pick(e.clientX, e.clientY);
    if (!spot || spot.cell === undefined || spot.cell === drag.at) return;
    // Fast fingers skip cells, so walk there one step at a time.
    while (drag.at !== spot.cell) {
      const dx = (spot.cell % land.cols) - (drag.at % land.cols);
      const dy = Math.floor(spot.cell / land.cols) - Math.floor(drag.at / land.cols);
      const next = drag.at + (Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * land.cols);
      const k = L.linkBetween(land, drag.at, next);
      // Dragging along existing track takes it away, anywhere else it lays track.
      if (drag.erase === null) drag.erase = links.has(k) && !fixed.has(k);
      if (drag.erase) { if (!fixed.has(k) && links.delete(k)) Sound.drop(); }
      else if (addLink(k, drag.last)) { Sound.turn(); shell.buzz(6); }
      drag.last = k;
      drag.moved = true;
      drag.at = next;
    }
    view.setView({ links, marks, counts: L.lineCounts(land, links, marks) }, true);
  }

  function end(e) {
    if (!drag || !e.isPrimary) return;
    const was = drag;
    drag = null;
    if (was.line !== undefined) { fillLine(was.line); return; }
    if (was.moved) {
      // The whole drag is one step for Undo.
      const now = snapshot();
      links = new Set(was.before.links);
      marks = was.before.marks;
      change(() => { links = new Set(now.links); marks = now.marks; });
      return;
    }
    tapCell(was.at);
  }

  /** Tapping goes round: no track, track here, nothing. Tapping loose track removes it. */
  function tapCell(cell) {
    if (locked.has(cell)) { Sound.nope(); return; }
    if (has(cell)) {
      if (!change(() => { for (const k of land.linksOf[cell]) if (!fixed.has(k)) links.delete(k); })) Sound.nope(); else Sound.drop();
      return;
    }
    change(() => { marks[cell] = marks[cell] === 0 ? -1 : marks[cell] === -1 ? 1 : 0; });
    Sound.pick();
    shell.buzz(6);
  }

  /** Tapping a number crosses off the rest of a line that has all its track. */
  function fillLine(line) {
    const full = L.lineCounts(land, links, marks)[line] >= level.counts[line];
    if (!full) { Sound.nope(); shell.say(`${level.counts[line]} pieces of track belong here`); return; }
    if (change(() => { for (const c of land.lines[line]) if (!has(c) && !marks[c]) marks[c] = -1; })) Sound.pick();
  }

  $('board').addEventListener('pointerdown', begin);
  $('board').addEventListener('pointermove', move);
  $('board').addEventListener('pointerup', end);
  $('board').addEventListener('pointercancel', (e) => { if (drag && drag.moved) end(e); drag = null; });

  const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    if (STEPS[e.key]) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      if (cursor < 0) cursor = level.path[0];
      else {
        const x = (cursor % land.cols) + STEPS[e.key][0];
        const y = Math.floor(cursor / land.cols) + STEPS[e.key][1];
        if (x < 0 || y < 0 || x >= land.cols || y >= land.rows) return;
        const next = y * land.cols + x;
        if (e.shiftKey) { // lay or remove track while moving
          const k = L.linkBetween(land, cursor, next);
          change(() => { if (links.has(k)) { if (!fixed.has(k)) links.delete(k); } else addLink(k, -1); });
        }
        cursor = next;
      }
      view.setCursor(cursor);
      const what = has(cursor) ? 'track' : marks[cursor] < 0 ? 'crossed off' : marks[cursor] > 0 ? 'marked' : 'empty';
      shell.announce(`Row ${Math.floor(cursor / land.cols) + 1}, column ${(cursor % land.cols) + 1}: ${what}`);
    } else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      if (cursor >= 0) tapCell(cursor);
    } else if (e.key.toLowerCase() === 'u') undo();
    else if (e.key.toLowerCase() === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);

  view.readTheme();
  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.links) startLevel(saved.level, saved);
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
