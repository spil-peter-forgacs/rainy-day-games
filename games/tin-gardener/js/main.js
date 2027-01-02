/* Writing the program and watching it run. Pictures are in render.js; menus and scores live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Draw;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const WORD = { F: 'Forward', L: 'Turn left', R: 'Turn right', '@': 'Again, this row from its start', A: 'Recipe A', B: 'Recipe B' };
  const WHEN = { '.': 'always', r: 'only on a red stone', b: 'only on a blue stone', w: 'only before a hedge', o: 'only when the way is open' };
  const ROWS = ['the plan', 'recipe A', 'recipe B'];
  const SPEEDS = [1, 2.5, 7];

  let level = null;
  let game = null; // { level, program, past, helped, speed }
  let chosen = [0, 0];
  let fresh = false; // the chosen slot was just filled, so the next command goes to the next one
  let run = null; // { s, timer }
  let angle = 0;
  let wrong = null;

  const shell = window.createShell({
    store: 'tin-gardener-v1',
    unit: ['command', 'commands'],
    done: 'All watered with',
    onLevel: (number) => start(number),
  });

  function start(number, saved) {
    stop();
    level = L.createLevel(number);
    const speed = game ? game.speed : 0;
    game = { level: number, program: empty(), past: [], helped: 0, speed, ...saved };
    wrong = null;
    chosen = firstFree() || [0, 0];
    fresh = false;
    $('board').setAttribute('viewBox', `0 0 ${level.wide * 100} ${level.high * 100}`);
    $('board').innerHTML = D.garden(level);
    build();
    shell.enter(number);
    home();
    show();
    shell.say(size() ? '' : level.say || '');
  }
  const empty = () => level.slots.map((n) => Array(n).fill(''));
  const size = () => L.size(game.program);
  const save = () => shell.save({ ...game, past: game.past.slice(-60) });
  function firstFree(from = 0) {
    for (let r = from; r < 3; r++) { const i = game.program[r].indexOf(''); if (i >= 0) return [r, i]; }
    return from ? firstFree() : null;
  }

  /* ---------- What is to be seen ---------- */

  function build() {
    $('rows').innerHTML = level.slots.map((n, r) => (n ? `<div class="row ${['P', 'A', 'B'][r]}" style="--n:${Math.max(n, 6)}"><b aria-hidden="true">${r ? 'AB'[r - 1] : '<svg viewBox="0 0 24 24"><path d="M7 21V4M7 5h11l-3 4 3 4H7"/></svg>'}</b>${Array.from({ length: n }, (_, i) => `<button type="button" class="slot" data-slot="${r},${i}"></button>`).join('')}</div>` : '')).join('');
    $('words').innerHTML = [...level.words].map((w) => `<button type="button" class="word ${w === 'A' || w === 'B' ? w : ''}" data-word="${w}" aria-label="${WORD[w]}">${'AB'.includes(w) ? w : D.command(w)}</button>`).join('');
    $('whens').hidden = !level.whens.length;
    $('whens').innerHTML = level.whens.length ? ['.'].concat(level.whens).map((w) => `<button type="button" class="when" data-when="${w}" aria-label="${WHEN[w]}" title="${WHEN[w]}">${D.SIGNS[w]}</button>`).join('') : '';
  }
  function show() {
    for (const b of document.querySelectorAll('.slot')) {
      const [r, i] = b.dataset.slot.split(',').map(Number);
      const c = game.program[r][i];
      const here = !run && chosen && chosen[0] === r && chosen[1] === i;
      b.className = `slot${c ? ` full ${c[1] === '.' ? '' : c[1]}` : ''}${here ? ' chosen' : ''}${wrong && wrong[0] === r && wrong[1] === i ? ' wrong' : ''}`;
      b.innerHTML = c ? D.command(c[0]) + (c[1] === '.' ? '' : D.SIGNS[c[1]].replace('class="pic"', 'class="pic mark"')) : '';
      b.setAttribute('aria-label', `Slot ${i + 1} of ${ROWS[r]}: ${c ? `${WORD[c[0]]}${c[1] === '.' ? '' : `, ${WHEN[c[1]]}`}` : 'empty'}${here ? ', chosen' : ''}`);
      b.disabled = false;
    }
    const mine = chosen && game.program[chosen[0]][chosen[1]];
    for (const b of document.querySelectorAll('.when')) { b.disabled = !!run || !mine; b.setAttribute('aria-pressed', String(!!mine && mine[1] === b.dataset.when)); }
    for (const b of document.querySelectorAll('.word')) b.disabled = !!run;
    shell.setMoves(size());
    $('undo').disabled = !!run || !game.past.length;
    $('restart').disabled = !!run || !size();
    $('hint').disabled = !!run;
    $('go').innerHTML = run ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>Stop' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500l12 7.500-12 7.500z"/></svg>Go';
    $('go').disabled = !run && !size();
    $('speed').textContent = ['1×', '2×', '5×'][game.speed];
    $('speed').setAttribute('aria-label', `Speed ${['normal', 'fast', 'very fast'][game.speed]}`);
  }
  function place(s, still) {
    const robot = $('robot');
    robot.classList.toggle('still', !!still);
    robot.style.transform = D.robotAt(s.x, s.y, angle);
  }
  /** The robot goes back to its start, and the flowers are dry again. */
  function home() {
    const s = L.begin(level);
    angle = s.d * 90;
    place(s, true);
    $('robot').classList.remove('bump', 'runs');
    for (const p of document.querySelectorAll('#board .plant')) p.classList.remove('wet');
  }

  /* ---------- Writing ---------- */

  function change(program, at, isFresh) {
    game.past.push(game.program);
    game.program = program;
    chosen = at;
    fresh = isFresh;
    wrong = null;
    if (run) stop();
    home();
    save();
    show();
    shell.say('');
  }
  const edit = ([r, i], c) => game.program.map((row, k) => (k === r ? row.map((old, n) => (n === i ? c : old)) : row));
  function write(what) {
    if (run) return;
    let at = chosen;
    if (!at || fresh) {
      const [r, i] = at || [0, -1];
      at = i + 1 < level.slots[r] && !game.program[r][i + 1] ? [r, i + 1] : firstFree(r);
      if (!at) { Sound.nope(); shell.say('All slots are full. Tap one to change it'); return; }
    }
    const old = game.program[at[0]][at[1]];
    Sound.tick();
    change(edit(at, what + (old ? old[1] : '.')), at, true);
    shell.announce(`${WORD[what]} in slot ${at[1] + 1} of ${ROWS[at[0]]}`);
  }
  function condition(when) {
    const c = chosen && game.program[chosen[0]][chosen[1]];
    if (run || !c || c[1] === when) return;
    Sound.tick();
    change(edit(chosen, c[0] + when), chosen, true);
    shell.say(`${WORD[c[0]].split(',')[0]}, ${WHEN[when]}`);
  }
  $('rows').addEventListener('click', (e) => {
    const b = e.target.closest('.slot');
    if (!b) return;
    if (run) stop();
    const at = b.dataset.slot.split(',').map(Number);
    const same = chosen && chosen[0] === at[0] && chosen[1] === at[1];
    if (same && game.program[at[0]][at[1]]) { Sound.drop(); change(edit(at, ''), at, false); return; }
    chosen = at;
    fresh = false;
    if (wrong) { wrong = null; home(); shell.say(''); }
    Sound.pick();
    show();
  });
  $('words').addEventListener('click', (e) => { const b = e.target.closest('.word'); if (b) write(b.dataset.word); });
  $('whens').addEventListener('click', (e) => { const b = e.target.closest('.when'); if (b) condition(b.dataset.when); });
  $('undo').addEventListener('click', () => {
    game.program = game.past.pop();
    wrong = null; fresh = false;
    chosen = firstFree() || [0, 0];
    Sound.drop(); home(); save(); show(); shell.say('');
  });
  $('restart').addEventListener('click', () => { Sound.drop(); change(empty(), [0, 0], false); });
  $('hint').addEventListener('click', () => {
    for (let r = 0; r < 3; r++) for (let i = 0; i < level.slots[r]; i++) {
      const c = level.program[r][i] || '';
      if (game.program[r][i] === c) continue;
      game.helped++;
      Sound.pick();
      change(edit([r, i], c), [r, i], !!c);
      shell.say(c ? `${WORD[c[0]].split(',')[0]}${c[1] === '.' ? '' : `, ${WHEN[c[1]]}`}` : 'This slot can stay empty');
      return;
    }
    shell.say('That’s it. Press Go!');
  });

  /* ---------- Running ---------- */

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  function stop() {
    if (!run) return;
    clearTimeout(run.timer);
    run = null;
    if ($('robot')) $('robot').classList.remove('runs');
  }
  function go() {
    if (run) { stop(); home(); show(); shell.say(''); return; }
    if (!size()) return;
    wrong = null;
    home();
    run = { s: L.begin(level), timer: 0 };
    $('robot').classList.add('runs');
    Sound.whistle();
    shell.say('');
    show();
    run.timer = setTimeout(tick, 260);
  }
  function tick() {
    if (!run) return;
    if (document.hidden || shell.dialogOpen()) { run.timer = setTimeout(tick, 200); return; }
    const { s } = run;
    const pace = 1 / SPEEDS[game.speed];
    const { d } = s;
    const e = L.step(level, game.program, s);
    for (const b of document.querySelectorAll('.slot.now, .slot.skip')) b.classList.remove('now', 'skip');
    if (e) {
      const b = document.querySelector(`[data-slot="${e.row},${e.slot}"]`);
      b.classList.add('now');
      if (!e.did) b.classList.add('skip');
      angle += ((s.d - d + 6) % 4 - 2) * 90;
      $('robot').style.setProperty('--pace', `${(0.3 * pace).toFixed(2)}s`);
      place(s, calm.matches);
      if (e.did === 'go' || e.did === 'water') Sound.tick();
      if (e.did === 'water') water(s);
    }
    if (s.over) { end(s, e); return; }
    const time = { go: 400, water: 480, turn: 330, jump: 190, '': 170 }[e ? e.did : ''];
    run.timer = setTimeout(tick, time * pace);
  }
  function water(s) {
    const i = level.flowers.indexOf(`${s.x},${s.y}`);
    setTimeout(() => {
      const p = document.querySelector(`#board [data-plant="${i}"]`);
      if (!p || (!run && s.over !== 'won')) return;
      p.classList.add('wet');
      Sound.plink(520 + (level.flowers.length - s.left.size) * 45, 0.2);
      if (calm.matches) return;
      const [x, y] = [s.x * 100 + 77, s.y * 100 + 23];
      $('splash').innerHTML = [0, 1, 2, 3, 4, 5, 6].map((k) => `<circle class="drop" cx="${x}" cy="${y}" r="6" fill="#bfe6fb" style="--x:${Math.round(Math.cos(k * 0.9) * 46)}px;--y:${Math.round(Math.sin(k * 0.9) * 46)}px"/>`).join('');
    }, 160 / SPEEDS[game.speed]);
  }
  function end(s, e) {
    const mine = run;
    $('robot').classList.remove('runs');
    if (s.over === 'won') {
      Sound.win();
      shell.buzz([20, 40, 60]);
      const { helped } = game;
      const n = size();
      run.timer = setTimeout(() => {
        if (run !== mine) return;
        run = null;
        show();
        shell.save({ level: level.level + 1 });
        shell.finish(level.target, { note: helped ? `${helped} ${helped === 1 ? 'hint' : 'hints'}` : '', say: n < level.target ? `The old gardener needed ${level.target}. Yours is shorter!` : n === level.target ? 'As short as the old gardener’s own.' : `The old gardener did it with ${level.target}.` });
      }, 900);
      return;
    }
    run = null;
    if (s.over === 'bump') {
      wrong = [e.row, e.slot];
      chosen = wrong; fresh = false;
      $('robot').classList.add('bump');
      // It wanted to go on, but there is a hedge.
      Sound.nope(); shell.buzz(40);
    } else Sound.drop();
    const dry = s.left.size;
    const rest = `${dry} ${dry === 1 ? 'flower is' : 'flowers are'} still dry`;
    show();
    shell.say(s.over === 'bump' ? 'Clonk! A hedge is in the way' : s.over === 'circles' ? `Round and round, and ${rest}` : `Done, but ${rest}`);
    shell.announce($('status').textContent);
  }
  $('go').addEventListener('click', go);
  $('speed').addEventListener('click', () => { game.speed = (game.speed + 1) % 3; Sound.tick(); save(); show(); });

  window.Gardener = { game: () => game, level: () => level, write, condition, fill(program) { change(level.slots.map((n, r) => Array.from({ length: n }, (_, i) => program[r][i] || '')), null, false); } };
  const saved = shell.saved;
  if (saved && saved.program) start(saved.level, saved); else start((saved && saved.level) || 1);
})();
