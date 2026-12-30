/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null; // what createLevel() returned
  let game = { level: 1, setting: [], history: [], moves: 0 };
  let rolling = false;
  let won = false;
  let hinted = -1;
  let cursor = -1;

  const view = window.createRenderer($('canvas'), done, stepped);
  const shell = window.createShell({
    store: 'marble-run-v1',
    unit: ['turn', 'turns'],
    done: 'All home with',
    onLevel: (number) => startLevel(number),
    onSettings: (settings) => view.setSymbols(settings.symbols),
  });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, setting: level.start, history: [], moves: 0 }, saved);
    won = false;
    rolling = false;
    hinted = -1;
    cursor = -1;
    shell.enter(number);
    view.setLevel(level, game.setting);
    relayout();
    refresh();
    if (game.history.length) return;
    if (number === 1) shell.say('Tap ramps to turn them, then press Roll');
    else if (number === 4) shell.say('A purple seesaw tips over after every marble');
  }

  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = rolling || !game.history.length;
    $('restart').disabled = rolling || !game.moves;
    $('go').disabled = won;
    $('go').lastChild.textContent = rolling ? 'Faster' : 'Roll';
    $('hint').disabled = rolling;
    if (!won) shell.save({ ...game });
  }

  const relayout = () => view.layout($('stage').getBoundingClientRect());

  /* ---------- Playing ---------- */

  function turn(at) {
    if (won) return;
    if (rolling) { view.hurry(); return; }
    clearHint();
    if (!level.turnable.includes(at)) { Sound.nope(); shell.say('This one is nailed to the board'); return; }
    game.history.push({ setting: game.setting, moves: game.moves });
    if (game.history.length > 200) game.history.shift();
    game.setting = game.setting.slice();
    game.setting[at] = -game.setting[at];
    game.moves++;
    view.set(game.setting);
    Sound.turn();
    shell.buzz(8);
    shell.say('');
    shell.announce(`Ramp at ${where(at)} now goes ${game.setting[at] < 0 ? 'left' : 'right'}`);
    refresh();
  }

  function roll() {
    if (won) return;
    if (rolling) { view.hurry(); return; }
    clearHint();
    rolling = true;
    shell.say('');
    Sound.whoosh();
    view.play(L.run(level, game.setting));
    refresh();
  }

  /** Called by the view for every ramp a marble passes, and for every landing. */
  function stepped(kind, right) {
    if (kind === 'cup') { if (right) Sound.merge(7); else Sound.drop(); shell.buzz(right ? 10 : 0); }
    else if (kind === L.SEESAW) Sound.flip();
    else Sound.tick();
  }

  function done(right) {
    const good = right.filter(Boolean).length;
    if (good === right.length) { win(); return; }
    const mine = game;
    shell.say(`${good} of ${right.length} in the right bucket`);
    shell.announce(`${good} of ${right.length} marbles in the right bucket.`);
    Sound.nope();
    setTimeout(() => {
      if (mine !== game || !rolling) return;
      rolling = false;
      view.reset();
      refresh();
    }, 1700);
  }

  function win() {
    won = true;
    shell.save({ level: game.level + 1 });
    refresh();
    view.celebrate();
    Sound.win();
    shell.buzz([20, 40, 60]);
    const mine = level;
    setTimeout(() => { if (level === mine && won) shell.finish(level.taps, { exact: game.moves === level.taps }); }, 1300);
  }

  function restore({ setting, moves }) {
    Object.assign(game, { setting, moves });
    clearHint();
    view.set(setting);
    shell.say('');
    Sound.drop();
    refresh();
  }

  function undo() { if (!won && !rolling && game.history.length) restore(game.history.pop()); }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || rolling || !game.moves) return;
    game.history.push({ setting: game.setting, moves: game.moves });
    restore({ setting: level.start, moves: 0 });
  }

  /* ---------- Hints ---------- */

  function clearHint() {
    if (hinted >= 0) shell.say('');
    hinted = -1;
    view.setMarked(-1);
  }

  /** The first press shows a ramp to turn, the second one turns it. */
  function hint() {
    if (won || rolling) return;
    if (hinted >= 0) { turn(hinted); return; }
    const goal = L.nearest(level, game.setting);
    const next = level.turnable.find((at) => goal[at] !== game.setting[at]);
    if (next === undefined) { shell.say('Everything is set. Press Roll!'); return; }
    hinted = next;
    view.setMarked(next);
    shell.say('Press Hint again to turn this one');
    shell.announce(`Turn the ramp at ${where(next)}. Press Hint again to do it.`);
  }

  /* ---------- Input ---------- */

  const where = (at) => `row ${Math.floor(at / L.COLS) + 1}, column ${(at % L.COLS) + 1}`;

  $('board').addEventListener('click', (e) => {
    if (!e.detail) return; // from the keyboard
    view.setCursor(-1);
    if (rolling) { view.hurry(); return; }
    const at = view.rampAt(e.clientX, e.clientY);
    if (at >= 0) turn(at);
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (step) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      const from = cursor < 0 ? level.turnable[0] : cursor;
      let best = cursor < 0 ? from : -1;
      let cost = Infinity;
      if (cursor >= 0) {
        for (const at of level.turnable) {
          const [dx, dy] = [(at % L.COLS) - (from % L.COLS), Math.floor(at / L.COLS) - Math.floor(from / L.COLS)];
          const along = dx * step[0] + dy * step[1];
          const off = Math.abs(dx * step[1]) + Math.abs(dy * step[0]);
          if (along > 0 && along + off * 1.5 < cost) { cost = along + off * 1.5; best = at; }
        }
      }
      if (best >= 0) { cursor = best; view.setCursor(cursor); shell.announce(`${level.kinds[cursor] === L.SEESAW ? 'Seesaw' : 'Ramp'} at ${where(cursor)}, goes ${game.setting[cursor] < 0 ? 'left' : 'right'}`); }
    } else if ((key === 'enter' || key === ' ') && document.activeElement === $('board')) {
      e.preventDefault();
      if (cursor >= 0) turn(cursor);
    } else if (key === 'r') roll();
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('go').addEventListener('click', roll);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(() => { if (level) relayout(); }).observe($('stage'));
  window.addEventListener('resize', () => { if (level) relayout(); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  const { saved } = shell;
  if (saved && saved.setting) startLevel(saved.level, { setting: saved.setting, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  view.readTheme();
  shell.applySettings();
})();
