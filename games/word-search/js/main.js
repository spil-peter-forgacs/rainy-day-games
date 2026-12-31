/* The square of letters. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const MARKS = ['#ff9dbb', '#ffd166', '#8fdca0', '#8cc9f5', '#c9a5f5', '#ffb27d', '#7fe0d5', '#e3d36b', '#f59ad8', '#a9c76d', '#b7bdf7'];

  let level = null;
  let game = null; // { level, found: [word numbers], helped }
  let from = -1;
  let way = [];
  let tapped = -1; // the first letter, when one taps instead of dragging
  let hinted = -1;
  let cursor = 0;
  let won = false;
  let cells = [];

  const shell = window.createShell({
    store: 'word-search-v1',
    unit: ['second', 'seconds'],
    done: 'All words in',
    timed: true,
    onLevel: (n) => start(n),
  });

  function start(number, saved) {
    level = L.createLevel(number);
    game = saved || { level: number, found: [], helped: 0, time: 0 };
    from = tapped = hinted = -1;
    way = [];
    won = false;
    cursor = 0;
    shell.enter(number);
    shell.setMoves(game.time || 0);
    $('theme').textContent = level.theme;
    $('letters').style.setProperty('--n', level.size);
    cells = level.letters.map((l) => { const el = document.createElement('span'); el.textContent = l; return el; });
    $('letters').replaceChildren(...cells);
    $('words').replaceChildren(...level.words.map((w) => { const el = document.createElement('li'); el.textContent = w.word.toLowerCase(); return el; }));
    layout();
    show();
    shell.say(number === 1 && !game.found.length ? 'Drag over a word from the list' : '');
  }
  const save = () => { if (!won) shell.save({ ...game, time: shell.time() }); };
  const stroke = (list, color, k = 1) => { const p = (c) => [(c % level.size) + 0.5, Math.floor(c / level.size) + 0.5]; const [a, b] = [p(list[0]), p(list[list.length - 1])]; return `<path d="M${a.join(' ')}L${b.join(' ')}${list.length === 1 ? 'h.001' : ''}" stroke="${color}" stroke-width="${0.78 * k}"/>`; };
  function show() {
    $('marks').setAttribute('viewBox', `0 0 ${level.size} ${level.size}`);
    $('marks').innerHTML = game.found.map((i) => stroke(L.cellsOf(level, level.words[i]), MARKS[i % MARKS.length])).join('') + (hinted >= 0 ? stroke([L.cellsOf(level, level.words[hinted])[0]], '#d6336c') : '') + (way.length ? stroke(way, '#ffc93c', 1.05) : tapped >= 0 ? stroke([tapped], '#ffc93c', 1.05) : '');
    [...$('words').children].forEach((el, i) => { el.classList.toggle('found', game.found.includes(i)); el.classList.toggle('hint', hinted === i); el.style.setProperty('--mark', MARKS[i % MARKS.length]); });
    $('restart').disabled = !game.found.length;
  }
  function layout() {
    const box = $('stage').getBoundingClientRect();
    const wide = box.width > box.height * 1.05;
    $('stage').classList.toggle('wide', wide);
    const size = wide ? Math.min(box.height, box.width * 0.62) : Math.min(box.width, box.height * 0.74, 620);
    $('square').style.width = $('square').style.height = `${Math.floor(size)}px`;
    $('square').style.fontSize = `${((size / level.size) * 0.56).toFixed(1)}px`;
  }

  function check(list) {
    const i = L.match(level, list);
    if (i < 0) { if (list.length > 1) Sound.drop(); return false; }
    if (game.found.includes(i)) return true;
    game.found.push(i);
    if (hinted === i) hinted = -1;
    Sound.merge(3 + game.found.length);
    shell.buzz(16);
    list.forEach((c, k) => { cells[c].style.setProperty('--k', k); cells[c].classList.remove('hop'); cells[c].getBoundingClientRect(); cells[c].classList.add('hop'); });
    shell.say('');
    shell.announce(`${level.words[i].word.toLowerCase()}. ${level.words.length - game.found.length} left.`);
    if (game.found.length === level.words.length) {
      won = true;
      shell.stopClock();
      Sound.win();
      shell.buzz([20, 40, 60]);
      shell.save({ level: level.level + 1 });
      const mine = game;
      setTimeout(() => { if (game === mine) shell.finish(0, { note: game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : '', say: `${level.words.length} words.` }); }, 1000);
    } else save();
    return true;
  }
  const cellAt = (e) => { const r = $('letters').getBoundingClientRect(); const [x, y] = [Math.floor(((e.clientX - r.left) / r.width) * level.size), Math.floor(((e.clientY - r.top) / r.height) * level.size)]; return Math.max(0, Math.min(level.size - 1, y)) * level.size + Math.max(0, Math.min(level.size - 1, x)); };
  $('square').addEventListener('pointerdown', (e) => {
    if (won || e.button || !e.isPrimary) return;
    e.preventDefault();
    from = cellAt(e);
    way = [from];
    try { $('square').setPointerCapture(e.pointerId); } catch (err) { /* gone already */ }
    Sound.tick();
    show();
  });
  $('square').addEventListener('pointermove', (e) => {
    if (from < 0 || !e.isPrimary) return;
    const next = L.line(level.size, from, cellAt(e));
    if (next.length === way.length && next[next.length - 1] === way[way.length - 1]) return;
    if (next.length > way.length) Sound.tick();
    way = next;
    show();
  });
  $('square').addEventListener('pointerup', (e) => {
    if (from < 0 || !e.isPrimary) return;
    const list = way;
    from = -1;
    way = [];
    if (list.length === 1) { if (tapped >= 0 && tapped !== list[0]) { const long = L.line(level.size, tapped, list[0]); tapped = -1; check(long); } else tapped = tapped === list[0] ? -1 : list[0]; } else { tapped = -1; check(list); }
    show();
  });
  $('square').addEventListener('pointercancel', () => { from = -1; way = []; show(); });

  /** First the first letter of a word is shown, then the whole word. */
  function hint() {
    if (won) return;
    if (hinted >= 0) { const i = hinted; game.helped++; check(L.cellsOf(level, level.words[i])); show(); return; }
    hinted = level.words.findIndex((_, i) => !game.found.includes(i));
    shell.say(`${level.words[hinted].word.toLowerCase()} begins there. Press Hint again to see it`);
    show();
  }
  $('hint').addEventListener('click', hint);
  $('restart').addEventListener('click', () => { Sound.drop(); start(level.level); save(); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || won) return;
    const key = e.key.toLowerCase();
    const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (step) {
      e.preventDefault();
      const [x, y] = [(cursor % level.size) + step[0], Math.floor(cursor / level.size) + step[1]];
      if (x < 0 || y < 0 || x >= level.size || y >= level.size) return;
      cells[cursor].classList.remove('cursor');
      cursor = y * level.size + x;
      cells[cursor].classList.add('cursor');
      if (tapped >= 0) way = L.line(level.size, tapped, cursor);
      shell.announce(level.letters[cursor]);
      show();
    } else if ((key === 'enter' || key === ' ') && document.activeElement === document.body) {
      e.preventDefault();
      if (tapped < 0) tapped = cursor; else { const list = way; tapped = -1; way = []; check(list); }
      show();
    } else if (key === 'escape') { tapped = -1; way = []; show(); } else if (key === 'h') hint();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  new ResizeObserver(() => { if (level) layout(); }).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1, saved && saved.found ? saved : null);
  window.Game = { load: (n, found) => { start(n, { level: n, found, helped: 0, time: 0 }); shell.say(''); } };
})();
