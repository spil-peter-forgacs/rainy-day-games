/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null; // what createLevel() returned
  let game = { level: 1, state: null, history: [] };
  let chosen = 0; // place in the rack
  let tip = null; // what a hint advises
  let won = false;
  let cursor = -1;

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'stained-glass-v1',
    unit: ['pane', 'panes'],
    done: 'Window clear with',
    onLevel: (number) => startLevel(number),
    onSettings: (settings) => view.setMarks(settings.symbols),
  });
  const paneAt = (k) => L.paneAt(level, game.state.rack[k]);
  const nameOf = (pane) => (pane.sides
    ? `mosaic, ${['up', 'right', 'down', 'left'].map((side, i) => `${side} ${pane.sides[i] < 0 ? 'clear' : view.PALETTE[pane.sides[i]][0]}`).join(', ')}`
    : `${view.PALETTE[pane.c][0]} ${view.PICTURES[pane.s]}`);

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = saved || { level: number, state: L.newGame(level), history: [] };
    won = false;
    chosen = 0;
    cursor = -1;
    shell.enter(number);
    view.fresh();
    refresh();
    relayout();
    if (game.history.length) return;
    if (number === 1) shell.say('Tap a white dot to put the pane there');
    else if (number === 3) shell.say('A mosaic must match with the side that touches');
    else if (number === 9) shell.say('A line with a grey stone never disappears');
  }

  function refresh() {
    clearTip();
    view.set(level, game.state, chosen, won ? [] : L.places(level, game.state.cells, paneAt(chosen)));
    shell.setMoves(game.state.used);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.state.used;
    $('away').disabled = won;
    if (won) return;
    shell.save({ ...game });
    if (L.isStuck(level, game.state)) shell.say('None of the three fits. Put one away or undo');
  }

  const relayout = () => { view.layout($('stage').getBoundingClientRect()); };

  /* ---------- Playing ---------- */

  function choose(k) {
    if (won) return;
    chosen = k;
    Sound.pick();
    shell.say('');
    refresh();
    shell.announce(nameOf(paneAt(k)));
  }

  function put(k, at) {
    if (won) return false;
    const result = L.play(level, game.state, k, at);
    if (!result) { Sound.nope(); shell.buzz(20); return false; }
    const before = game.state;
    const pane = L.paneAt(level, before.rack[k]);
    const name = nameOf(pane);
    game.history.push(before);
    if (game.history.length > 100) game.history.shift();
    game.state = result.state;
    won = L.isDone(result.state.cells);
    chosen = 0;
    shell.say('');
    if (result.gone.length) {
      view.fall(result.gone.map((c) => ({ at: c, pane: c === at ? pane : before.cells[c] })), at);
      Sound.pop(result.gone.length);
      Sound.merge(6 + result.lines * 3);
      shell.buzz([15, 25, 20]);
    } else { Sound.drop(); shell.buzz(10); }
    view.land(at);
    refresh();
    const left = L.oldLeft(game.state.cells);
    shell.announce(`${name} placed. ${result.gone.length ? `${result.gone.length} panes gone. ` : ''}${left} cracked left.`);
    if (won) win();
    else if (result.gone.length) shell.say(left === 1 ? 'One cracked pane to go' : `${left} cracked panes to go`);
    return true;
  }

  function win() {
    shell.save({ level: game.level + 1 });
    view.celebrate();
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    setTimeout(() => { if (level === mine && won) shell.finish(level.queue.length); }, 1300);
  }

  /** Throws the chosen pane out. */
  function away() {
    if (won) return;
    game.history.push(game.state);
    game.state = L.drop(game.state, chosen);
    chosen = 0;
    Sound.nope();
    shell.say('');
    view.land(-1);
    refresh();
  }

  function restore(state) {
    game.state = state;
    chosen = 0;
    view.fresh();
    shell.say('');
    Sound.drop();
    refresh();
  }

  function undo() { if (!won && game.history.length) restore(game.history.pop()); }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.state.used) return;
    game.history.push(game.state);
    restore(L.newGame(level));
  }

  /* ---------- Hints ---------- */

  function clearTip() {
    if (tip) shell.say('');
    tip = null;
    view.setTip(null);
  }

  /** The first press shows a pane and its place, the second one puts it there. */
  function hint() {
    if (won) return;
    if (tip) {
      const { k, at } = tip;
      if (at < 0) { chosen = k; away(); } else put(k, at);
      return;
    }
    const advice = L.advise(level, game.state);
    chosen = advice.k;
    refresh();
    tip = advice;
    view.setTip(advice.at < 0 ? null : { at: advice.at });
    shell.say(advice.at < 0 ? 'Better put this one away. Hint again does it' : 'Press Hint again to put it there');
    shell.announce(advice.at < 0 ? 'Put this pane away.' : `${nameOf(paneAt(advice.k))} at ${where(advice.at)}. Press Hint again to do it.`);
  }

  /* ---------- Input ---------- */

  const where = (at) => `row ${Math.floor(at / level.cols) + 1}, column ${(at % level.cols) + 1}`;

  let drag = null; // { k, x, y, moved }
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || won) return;
    view.setCursor(-1);
    const k = view.rackAt(e.clientX, e.clientY);
    if (k === undefined) return;
    if (k !== chosen) choose(k); else clearTip();
    drag = { k, x: e.clientX, y: e.clientY, moved: false };
    $('board').setPointerCapture(e.pointerId);
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 10) return;
    drag.moved = true;
    const up = e.pointerType === 'mouse' ? 0 : 34; // stays visible above the finger
    const cell = view.cellAt(e.clientX, e.clientY - up);
    const [x, y] = view.toUnits(e.clientX, e.clientY - up);
    view.hold({ k: drag.k, x, y, cell, ok: cell >= 0 && L.fits(level, game.state.cells, cell, paneAt(drag.k)) });
    drag.cell = cell;
  });
  $('board').addEventListener('pointerup', (e) => {
    if (!e.isPrimary) return;
    const was = drag;
    drag = null;
    view.hold(null);
    if (was) { if (was.moved && was.cell >= 0) put(was.k, was.cell); return; }
    const at = view.cellAt(e.clientX, e.clientY);
    if (at < 0 || won) return;
    if (!put(chosen, at)) shell.say(game.state.cells[at] ? '' : 'It does not go with everything around it');
  });
  $('board').addEventListener('pointercancel', () => { drag = null; view.hold(null); });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (arrow) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      if (cursor < 0) cursor = Math.floor(level.rows / 2) * level.cols + Math.floor(level.cols / 2);
      else {
        const [dx, dy] = view.step(...arrow);
        const [x, y] = [(cursor % level.cols) + dx, Math.floor(cursor / level.cols) + dy];
        if (x >= 0 && y >= 0 && x < level.cols && y < level.rows) cursor = y * level.cols + x;
      }
      view.setCursor(cursor);
      const cell = game.state.cells[cursor];
      shell.announce(`${where(cursor)}: ${!cell ? (L.fits(level, game.state.cells, cursor, paneAt(chosen)) ? 'fits here' : 'open') : cell.wall ? 'stone' : `${cell.old ? 'cracked ' : ''}${nameOf(cell)}`}`);
    } else if (key >= '1' && key <= '3') choose(Number(key) - 1);
    else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) { e.preventDefault(); if (cursor >= 0) put(chosen, cursor); }
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('away').addEventListener('click', away);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(() => { if (level) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (level) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  const { saved } = shell;
  if (saved && saved.state) startLevel(saved.level, { level: saved.level, state: saved.state, history: saved.history });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  view.readTheme();
  shell.applySettings();
})();
