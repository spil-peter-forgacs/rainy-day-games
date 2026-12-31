/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null;
  let game = null; // { level, tracks, history, moves }
  let route = null; // known way from here, used for hints
  let hinted = null;
  let picked = null; // { track, n }
  let cursor = null; // the same for the keyboard
  let won = false;

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'train-yard-v1',
    unit: ['move', 'moves'],
    done: 'Train ready in',
    onLevel: (number) => startLevel(number),
  });
  const cargo = (list) => list.map((k) => L.CARGO[k]).join(', ') || 'empty';
  const strength = () => `This engine pulls ${['', 'one wagon', 'two wagons', 'three wagons'][level.pull]} at a time`;
  const nameOf = (track) => (track ? `track ${track}` : 'the platform');

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, tracks: level.start, history: [], moves: 0 }, saved);
    route = null;
    won = false;
    cursor = null;
    shell.enter(number);
    view.setLevel(level);
    relayout();
    show();
    if (game.moves) return;
    if (number === 1) shell.say('Tap a wagon, then the track it should go to');
    else if (number === 2) shell.say('All wagons to its left come along');
    else shell.say(strength());
    shell.announce(`Wanted, from the inner end: ${cargo(level.goal)}. ${game.tracks.map((t, i) => `${nameOf(i)}: ${cargo(t)}`).join('. ')}`);
  }

  function show() {
    drop();
    view.setState(game.tracks);
    refresh();
  }
  function drop() { hinted = null; picked = null; view.setPicked(null); view.setHint(null); }
  function refresh() {
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game, history: game.history.slice(-60) });
  }

  /* ---------- Playing ---------- */

  function move(from, to, n) {
    const next = L.shunt(level, game.tracks, from, to, n);
    if (!next) { Sound.nope(); shell.say('No room there'); return; }
    route = route && route[0].join() === [from, to, n].join() ? route.slice(1) : null;
    game.history.push([game.tracks, game.moves]);
    if (game.history.length > 300) game.history.shift();
    const wait = view.busy() * 1000;
    view.go(game.tracks, next, [from, to, n]);
    game.tracks = next;
    game.moves++;
    hinted = null;
    picked = null;
    won = L.isDone(level, next);
    shell.say('');
    Sound.toot();
    shell.buzz(12);
    refresh();
    shell.announce(won ? 'The train is ready.' : `${n} moved to ${nameOf(to)}: ${cargo(next[to])}`);
    const mine = level;
    setTimeout(() => { if (level === mine) Sound.drop(); }, wait + 1100);
    if (!won) return;
    shell.save({ level: game.level + 1 });
    setTimeout(() => { if (level === mine && won) { view.celebrate(); Sound.whistle(); shell.buzz([20, 40, 60]); } }, wait + 1500);
    setTimeout(() => { if (level === mine && won) Sound.win(); }, wait + 2100);
    setTimeout(() => { if (level === mine && won) shell.finish(level.target, { exact: true }); }, wait + 3100);
  }

  function tap(spot) {
    if (won) return;
    if (hinted) { drop(); shell.say(''); }
    if (!spot) { drop(); return; }
    if (picked && picked.track !== spot.track) { move(picked.track, spot.track, picked.n); return; }
    if (spot.n > level.pull) { Sound.nope(); shell.say(strength()); spot = { ...spot, n: level.pull }; } else if (level.number > 2) shell.say('');
    if (!spot.n || (picked && picked.n === spot.n)) { picked = null; view.setPicked(null); return; }
    picked = spot;
    view.setPicked(spot);
    Sound.pick();
    shell.announce(`${cargo(game.tracks[spot.track].slice(-spot.n))} picked. Choose a track.`);
  }

  function back(tracks, moves) {
    Object.assign(game, { tracks, moves });
    route = null;
    shell.say('');
    Sound.drop();
    show();
  }
  function undo() { if (!won && game.history.length) back(...game.history.pop()); }
  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    game.history.push([game.tracks, game.moves]);
    back(level.start, 0);
  }

  /** The first press shows a move, the second one makes it. */
  function hint() {
    if (won) return;
    if (hinted) { move(...hinted); return; }
    drop();
    if (!route || !route.length) route = L.solve(level, game.tracks);
    if (!route) { shell.say('I need a better start for this. Try Undo'); return; }
    [hinted] = route;
    view.setHint(hinted);
    shell.say('Press Hint again to do this');
    shell.announce(`Hint: ${hinted[2]} from ${nameOf(hinted[0])} to ${nameOf(hinted[1])}. Press Hint again to do it.`);
  }

  /* ---------- Input ---------- */

  let down = null;
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button || won) return;
    down = view.at(e.clientX, e.clientY);
    $('board').setPointerCapture(e.pointerId);
    if (down && down.n && !picked && !hinted) view.setPicked({ ...down, n: Math.min(down.n, level.pull) });
  });
  $('board').addEventListener('pointerup', (e) => {
    if (!e.isPrimary || won) return;
    const spot = view.at(e.clientX, e.clientY);
    const from = down;
    down = null;
    if (from) from.n = Math.min(from.n, level.pull);
    // Dragging wagons to another track works as well.
    if (from && from.n && !picked && spot && spot.track !== from.track) { if (hinted) drop(); move(from.track, spot.track, from.n); return; }
    tap(spot);
  });
  $('board').addEventListener('pointercancel', () => { down = null; view.setPicked(picked); });

  // Keys: up and down choose a track, left and right how many wagons, Enter picks and puts them.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    if (key.startsWith('arrow')) {
      e.preventDefault();
      $('board').focus({ preventScroll: true });
      if (hinted) drop();
      cursor = cursor || { track: 0, n: 1 };
      const { length } = level.room;
      if (key === 'arrowdown') cursor = { track: (cursor.track + 1) % length, n: 1 };
      if (key === 'arrowup') cursor = { track: (cursor.track + length - 1) % length, n: 1 };
      const most = game.tracks[cursor.track].length;
      if (key === 'arrowright') cursor.n = Math.min(most, level.pull, cursor.n + 1);
      if (key === 'arrowleft') cursor.n = Math.max(1, cursor.n - 1);
      if (!picked) view.setPicked(most ? { ...cursor, n: Math.min(cursor.n, most, level.pull) } : null); else view.setHint([picked.track, cursor.track, picked.n]);
      shell.announce(`${nameOf(cursor.track)}: ${cargo(game.tracks[cursor.track])}${picked || !most ? '' : `, last ${cursor.n}`}`);
    } else if ((key === 'enter' || key === ' ') && cursor && document.activeElement === $('board')) {
      e.preventDefault();
      if (picked) { view.setHint(null); if (picked.track === cursor.track) drop(); else move(picked.track, cursor.track, picked.n); } else if (game.tracks[cursor.track].length) tap({ ...cursor });
    } else if (key === 'escape') drop();
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  const relayout = () => { if (level) view.layout($('stage').getBoundingClientRect()); };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  const { saved } = shell;
  if (saved && saved.tracks) startLevel(saved.level, { tracks: saved.tracks, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
