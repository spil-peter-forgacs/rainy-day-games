/* Game state and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let garden = null; // what createLevel() returned
  let game = { level: 1, ducks: [], history: [], moves: 0 };
  let won = false;
  let hinted = -1;
  let queue = -1; // a step asked for while the last one is still going on
  let busy = 0;

  const view = window.createRenderer($('canvas'));
  const shell = window.createShell({
    store: 'duckling-march-v1',
    unit: ['step', 'steps'],
    done: 'Home in',
    renewed: { mark: 'crowds', levels: L.isCrowd },
    onLevel: (number) => startLevel(number),
  });

  function startLevel(number, saved) {
    garden = L.createLevel(number);
    game = Object.assign({ level: number, ducks: garden.ducks, history: [], moves: 0 }, saved);
    won = false;
    queue = -1;
    shell.enter(number);
    show();
    if (!game.moves && !game.history.length) shell.say(tip(number));
  }

  function tip(number) {
    if (L.isCrowd(number)) return number === 10 ? 'A crowd! You may lose a few' : '';
    if (number === 1) return 'Swipe: they all step together';
    const has = (k, kind) => !L.isCrowd(k) && L.createLevel(k).cells.includes(kind);
    const first = (test) => { for (let k = 1; k < number; k++) if (test(k)) return false; return test(number); };
    if (number > 30) return '';
    if (first((k) => has(k, L.DRAIN))) return 'Mind the drains';
    if (first((k) => has(k, L.MUD))) return 'Mud holds a duckling for one step';
    if (first((k) => L.shapeOf(k).grumpy)) return 'The grumpy one goes the other way';
    return '';
  }

  function show() {
    view.setGarden(garden, game.ducks);
    relayout();
    clearHint();
    refresh();
  }

  /** Counts a crowd: how many are home, and how many may still get lost. */
  function tally() {
    $('tally').hidden = !garden.need;
    if (!garden.need) return;
    const lost = L.count(game.ducks, L.LOST);
    $('safe').textContent = `${L.count(game.ducks, L.HOME)}/${garden.need}`;
    $('gone').textContent = `${lost}/${game.ducks.length - garden.need}`;
    $('tally').classList.toggle('over', L.isOver(garden, game.ducks));
    $('tally').setAttribute('aria-label', `${L.count(game.ducks, L.HOME)} home, ${garden.need} needed. ${lost} lost, ${game.ducks.length - garden.need} allowed.`);
  }

  function refresh() {
    tally();
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (L.isOver(garden, game.ducks)) shell.say(garden.need ? 'Too many lost. Undo a few steps.' : 'Plop! Undo to fish it out.');
    if (!won) shell.save({ ...game });
  }

  function clearHint() {
    if (hinted >= 0) shell.say('');
    hinted = -1;
    view.setHint(-1);
    for (const el of $('pad').children) el.classList.remove('hinted');
  }

  /* ---------- Playing ---------- */

  function go(dir) {
    if (won) return;
    if (L.isOver(garden, game.ducks)) { Sound.nope(); return; }
    if (performance.now() < busy) { queue = dir; return; }
    const next = L.step(garden, game.ducks, dir);
    if (!next) {
      view.march(game.ducks, game.ducks, dir);
      Sound.nope();
      return;
    }
    const before = game.ducks;
    game.history.push(before);
    game.ducks = next;
    game.moves++;
    won = L.isWon(garden, next);
    clearHint();
    shell.say('');
    view.march(before, next, dir);
    busy = performance.now() + view.HOP * 1000;
    const mine = game;
    setTimeout(() => {
      if (mine !== game || game.ducks !== next) return;
      const splash = next.filter((d, i) => d === L.HOME && before[i] !== L.HOME).length;
      if (L.count(next, L.LOST) > L.count(before, L.LOST)) { Sound.pour(0.5, 1, 0); shell.buzz(60); } else if (splash) { Sound.pop(3 + splash); shell.buzz(15); }
      if (queue >= 0 && !won) { const wanted = queue; queue = -1; go(wanted); }
    }, view.HOP * 1000 + 5);
    Sound.drop();
    const home = next.filter((d) => d === L.HOME).length;
    shell.announce(L.isOver(garden, next) ? 'A duckling fell into a drain. Undo.' : `${L.DIRS[dir]}. ${places()} ${home ? `${home} home.` : ''}`);
    if (won) { tally(); shell.setMoves(game.moves); shell.save({ level: game.level + 1 }); win(); } else refresh();
  }

  /** Where the ducklings are, for screen readers. */
  function places() {
    const n = garden.size ** 2;
    return game.ducks.map((d, i) => (d < 0 ? '' : `${garden.grumpy && i === game.ducks.length - 1 ? 'Grumpy one' : 'Duckling'} row ${Math.floor((d % n) / garden.size) + 1}, column ${(d % garden.size) + 1}${d >= n ? ', in mud' : ''}.`)).filter(Boolean).join(' ');
  }

  function win() {
    const mine = garden;
    setTimeout(() => { if (garden === mine && won) { view.celebrate(); Sound.win(); shell.buzz([20, 40, 60]); } }, view.HOP * 1000 + 150);
    setTimeout(() => { if (garden === mine && won) shell.finish(garden.way.length, garden.need ? { say: `${L.count(game.ducks, L.HOME)} of ${game.ducks.length} ducklings are swimming.` } : { exact: game.moves === garden.way.length }); }, 1700);
  }

  function undo() {
    if (won || !game.history.length) return;
    queue = -1;
    const last = game.history.pop();
    if (last.start) Object.assign(game, { ducks: last.ducks, moves: last.moves });
    else { game.ducks = last; game.moves--; }
    shell.say('');
    Sound.drop();
    show();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    queue = -1;
    game.history.push({ start: true, ducks: game.ducks, moves: game.moves });
    Object.assign(game, { ducks: garden.ducks, moves: 0 });
    shell.say('');
    Sound.drop();
    show();
  }

  /** The first press shows a step, the second one takes it. */
  function hint() {
    if (won || performance.now() < busy) return;
    if (hinted >= 0) { go(hinted); return; }
    const way = L.solve(garden, game.ducks, 400000);
    if (!way) { if (!L.isOver(garden, game.ducks)) shell.say('No way home from here. Undo a few steps.'); return; }
    [hinted] = way;
    view.setHint(hinted);
    $('pad').querySelector(`[data-dir="${hinted}"]`).classList.add('hinted');
    shell.say(way.length === 1 ? 'One step to go. Press Hint again' : `Press Hint again to step ${L.DIRS[hinted]}`);
    shell.announce(`${L.DIRS[hinted]}. ${way.length} steps to go. Press Hint again to do it.`);
  }

  /* ---------- Input ---------- */

  function relayout() {
    if (!garden) return;
    const area = $('stage').getBoundingClientRect();
    const more = garden.need ? 54 : 0;
    const tall = Math.min(area.width, area.height - 78 - more);
    const wide = Math.min(area.width - 226, area.height - more);
    $('stage').classList.toggle('wide', wide > tall);
    $('stage').style.setProperty('--side', `${Math.floor(Math.min(Math.max(tall, wide), garden.size * 84))}px`);
    view.layout($('board').getBoundingClientRect());
  }

  // A swipe counts as soon as it is long enough, without waiting for the finger to lift.
  let swipe = null;
  $('app').addEventListener('pointerdown', (e) => {
    if (e.isPrimary && !e.target.closest('button, a')) swipe = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!swipe || !e.isPrimary) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    swipe = null;
    go(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 3 : 1) : (dy < 0 ? 0 : 2));
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { swipe = null; });
  for (const el of $('pad').children) el.addEventListener('click', () => go(Number(el.dataset.dir)));

  const KEYS = { arrowup: 0, arrowright: 1, arrowdown: 2, arrowleft: 3, w: 0, d: 1, s: 2, a: 3 };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    if (key in KEYS) { e.preventDefault(); go(KEYS[key]); }
    else if (key === 'u') undo();
    else if (key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', view.readTheme);

  view.readTheme();
  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.ducks) startLevel(saved.level, { ducks: saved.ducks, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
