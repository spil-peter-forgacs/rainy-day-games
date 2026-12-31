/* Input and game flow. The drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const view = window.createView($('canvas'));

  let level = null;
  let game = null; // { level, state, way, history, moves }
  let hinted = null;
  let won = false;
  let cursor = null;

  const shell = window.createShell({
    store: 'caterpillar-twist-v1',
    unit: ['move', 'moves'],
    done: 'Whole again in',
    onLevel: (number) => startLevel(number),
    onSettings: () => view.setNumbers(shell.progress.settings.symbols),
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, way: level.way, history: [], moves: 0 }, saved);
    won = false;
    hinted = null;
    cursor = null;
    shell.enter(number);
    view.setLevel(level);
    refresh();
    if (game.moves) return;
    if (number === 1) shell.say('Push a row or a column with your finger');
    else if (number === 2) shell.say('What leaves on one side comes back on the other');
  }

  function refresh() {
    view.setState(game.state);
    view.setHint(hinted);
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game, history: game.history.slice(-80) });
  }

  const lineName = (line) => (line < level.h ? `row ${line + 1}` : `column ${line - level.h + 1}`);
  const wayName = ({ line, by }) => `${lineName(line)} ${Math.abs(by)} ${line < level.h ? (by > 0 ? 'right' : 'left') : (by > 0 ? 'down' : 'up')}`;

  function change(m) {
    game.history.push({ state: game.state, way: game.way, moves: game.moves });
    if (game.history.length > 200) game.history.shift();
    game.state = L.move(game.state, level.w, level.h, m);
    game.way = L.before(game.way, L.back(m), level.w, level.h);
    game.moves++;
    hinted = null;
    shell.say('');
    won = L.isDone(game.state);
    refresh();
    const right = game.state.filter((t, i) => t === i).length;
    shell.announce(won ? 'The caterpillar is whole.' : `${wayName(m)}. ${right} of ${game.state.length} tiles right.`);
    if (!won) { Sound.drop(); shell.buzz(9); return; }
    shell.save({ level: game.level + 1 });
    Sound.win();
    shell.buzz([20, 40, 60]);
    view.celebrate();
    const mine = level;
    setTimeout(() => { if (level === mine && won) shell.finish(level.target, { exact: level.exact }); }, 1900);
  }

  /** Slides a line by so many tiles and counts it as one move. */
  function slideTo(line, by) {
    const n = L.longOf(level.w, level.h, line);
    view.release(line, by, () => { if (by % n) change({ line, by: ((((by % n) + n + Math.floor((n - 1) / 2)) % n) - Math.floor((n - 1) / 2)) }); else refresh(); });
  }

  function undo() {
    if (won || view.busy || !game.history.length) return;
    Object.assign(game, game.history.pop());
    hinted = null;
    shell.say('');
    Sound.drop();
    refresh();
  }
  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || view.busy || !game.moves) return;
    game.history.push({ state: game.state, way: game.way, moves: game.moves });
    Object.assign(game, { state: level.start, way: level.way, moves: 0 });
    hinted = null;
    shell.say('');
    Sound.drop();
    refresh();
  }
  /** The first press shows what to do, the second one does it. */
  function hint() {
    if (won || view.busy) return;
    if (hinted) { const m = hinted; view.setHint(null); Sound.flip(); slideTo(m.line, m.by); return; }
    [hinted] = game.way;
    view.setHint(hinted);
    shell.say('Press Hint again to do this');
    shell.announce(`Hint: ${wayName(hinted)}. Press Hint again to do it.`);
  }

  /* ---------- Input ---------- */

  let drag = null; // { id, x, y, place, line, by, ticks }
  $('stage').addEventListener('pointerdown', (e) => {
    if (e.button || won || view.busy || drag) return;
    const place = view.placeAt(e.clientX, e.clientY);
    if (place === null) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, place, line: null, by: 0, ticks: 0 };
    if (cursor !== null) { cursor = null; view.setCursor(null); }
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (drag.line === null) {
      if (Math.hypot(dx, dy) < 7) return;
      drag.line = Math.abs(dx) > Math.abs(dy) ? Math.floor(drag.place / level.w) : level.h + (drag.place % level.w);
      hinted = null;
      view.setHint(null);
      shell.say('');
    }
    drag.by = (drag.line < level.h ? dx : dy) / view.cell;
    if (Math.round(drag.by) !== drag.ticks) { drag.ticks = Math.round(drag.by); Sound.tick(); shell.buzz(5); }
    view.hold(drag.line, drag.by);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { line, by } = drag;
      drag = null;
      if (line === null) return;
      slideTo(line, type === 'pointerup' ? Math.round(by) || (Math.abs(by) > 0.3 ? Math.sign(by) : 0) : 0);
    });
  }

  // Arrows move the frame, with Shift they push the line.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won || view.busy) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      const { w, h } = level;
      if (cursor === null) cursor = 0;
      const [x, y] = [cursor % w, Math.floor(cursor / w)];
      if (e.shiftKey) { hinted = null; slideTo(way[0] ? y : h + x, way[0] || way[1]); view.setCursor(cursor); view.setHint(null); return; }
      cursor = ((y + way[1] + h) % h) * w + ((x + way[0] + w) % w);
      view.setCursor(cursor);
      const tile = game.state[cursor];
      shell.announce(`Row ${Math.floor(cursor / w) + 1}, column ${(cursor % w) + 1}: belongs to row ${Math.floor(tile / w) + 1}, column ${(tile % w) + 1}`);
    } else if (e.key === 'u') undo();
    else if (e.key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    view.setTheme({ panel: css.getPropertyValue('--panel').trim(), accent: '#d6336c' });
  }
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readTheme);
  readTheme();
  view.setNumbers(shell.progress.settings.symbols);
  const { saved } = shell;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, way: saved.way, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(view.resize).observe($('stage'));
  window.addEventListener('resize', view.resize);
})();
