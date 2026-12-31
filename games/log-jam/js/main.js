/* The pond, its logs and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let level = null;
  let game = null; // { level, state, history, moves }
  let hinted = null;
  let won = false;
  let els = [];
  let cell = 50;

  const shell = window.createShell({ store: 'log-jam-v1', unit: ['move', 'moves'], done: 'Out in', onLevel: (number) => startLevel(number) });

  function startLevel(number, saved) {
    level = L.createLevel(number);
    game = Object.assign({ level: number, state: level.start, history: [], moves: 0 }, saved);
    won = false;
    hinted = null;
    shell.enter(number);
    build();
    relayout();
    show();
    if (number === 1 && !game.moves) shell.say('Push the logs away, let the duck out');
  }

  /* ---------- Showing ---------- */

  /** A log of so many cells, 100 long each, lying; the duck swims with a duckling behind it. */
  function drawing(piece, k) {
    const w = piece.long * 100;
    let o = '';
    if (!k) {
      o = S.E(62, 74, 36, 7, 'rgba(255,255,255,.45)') + S.E(146, 78, 50, 9, 'rgba(255,255,255,.45)') + S.G(44, 74, 0.46, S.thing('duck')) + S.G(138, 80, 0.74, S.thing('duck'));
    } else {
      const random = S.rng(k * 13 + level.number);
      const [bark, dark, wood] = [['#a9713f', '#7d4f2b', '#e3bd86'], ['#94643a', '#6b4425', '#d9b07a'], ['#b57f4e', '#87592f', '#ecca97'], ['#8f7048', '#66502f', '#dcc294']][k % 4];
      o = S.R(7, 13, w - 14, 74, dark, 30) + S.R(7, 13, w - 14, 66, bark, 30) + S.R(26, 21, w - 62, 9, 'rgba(255,255,255,.22)', 4);
      for (let i = 0; i < piece.long * 3; i++) { const x = 34 + random() * (w - 120); o += S.L(`M${x} ${36 + random() * 34}h${16 + random() * 26}`, dark, 4); }
      o += S.E(w - 29, 46, 22, 33, dark) + S.E(w - 29, 46, 18, 28, wood) + S.E(w - 29, 46, 11, 18, bark) + S.E(w - 29, 46, 8, 14, wood);
      if (random() < 0.55) { const x = 40 + random() * (w - 130); o += S.G(x, 24, 0.7, S.L('M0 0q4-14 0-24', '#4c9a4a', 5) + S.E(9, -22, 11, 6, '#6bb253', -20) + S.E(-8, -14, 9, 5, '#57ad55', 24)); }
      if (random() < 0.16) o += S.G(40 + random() * (w - 130), 26, 0.36, S.thing(random() < 0.5 ? 'frog' : 'snail'));
    }
    const lying = `<svg viewBox="0 0 ${w} 100" aria-hidden="true">${o}</svg>`;
    return piece.down ? `<svg viewBox="0 0 100 ${w}" aria-hidden="true"><g transform="translate(100 0) rotate(90)">${o}</g></svg>` : lying;
  }

  function build() {
    for (const el of [...$('pond').querySelectorAll('.piece, #ghost')]) el.remove();
    const random = S.rng(level.number + 40);
    let o = '';
    for (let i = 0; i < 9; i++) { const [x, y] = [random() * 540, 30 + random() * 540]; o += S.L(`M${x} ${y}q14-10 28 0t28 0`, 'rgba(255,255,255,.35)', 5); }
    for (let i = 0; i < 3; i++) o += S.G(60 + random() * 480, 60 + random() * 480, 1, S.E(0, 0, 32, 20, '#4f9a4a') + S.P('M0 0L30-9 32 5z', '#62b3d8') + (i ? '' : S.flowerHead(-6, -6, 10, '#ffd3e4')));
    $('water').innerHTML = o;
    els = level.pieces.map((piece, k) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'piece';
      el.innerHTML = drawing(piece, k);
      el.addEventListener('pointerdown', (e) => grab(e, k));
      el.addEventListener('keydown', (e) => {
        const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
        if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        if (['ArrowUp', 'ArrowDown'].includes(e.key) !== piece.down) return;
        const [low, high] = L.room(level.pieces, game.state, k);
        const to = game.state[k] + by;
        if (to < low || to > high) Sound.nope(); else change({ piece: k, to });
      });
      $('pond').append(el);
      return el;
    });
    $('gate').style.top = `calc(var(--cell) * ${level.pieces[0].line})`;
  }

  const spot = (k, at) => { const { down, line } = level.pieces[k]; return down ? [line * cell, at * cell] : [at * cell, line * cell]; };
  function put(k, at) { const [x, y] = spot(k, at); els[k].style.transform = `translate(${x}px, ${y}px)`; }

  function show() {
    els.forEach((el, k) => {
      const { long, down, line } = level.pieces[k];
      put(k, game.state[k]);
      el.classList.toggle('hint', !!hinted && hinted.piece === k);
      const [low, high] = L.room(level.pieces, game.state, k);
      const ways = [low < game.state[k] && (down ? 'up' : 'left'), high > game.state[k] && (down ? 'down' : 'right')].filter(Boolean);
      el.setAttribute('aria-label', `${k ? `Log of ${long}` : 'Duck'}, ${down ? 'column' : 'row'} ${line + 1}, from ${game.state[k] + 1}${ways.length ? `, can go ${ways.join(' and ')}` : ', stuck'}`);
    });
    const old = $('ghost');
    if (old) old.remove();
    if (hinted) {
      const ghost = document.createElement('div');
      ghost.id = 'ghost';
      const { long, down } = level.pieces[hinted.piece];
      const [x, y] = spot(hinted.piece, hinted.to);
      Object.assign(ghost.style, { width: `${(down ? 1 : long) * cell}px`, height: `${(down ? long : 1) * cell}px`, transform: `translate(${x}px, ${y}px)` });
      $('pond').append(ghost);
    }
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves;
    if (!won) shell.save({ ...game, history: game.history.slice(-100) });
  }

  function relayout() {
    const box = $('stage').getBoundingClientRect();
    cell = Math.floor(Math.min((box.width - 28) / 6.85, (box.height - 30) / 6, 96));
    $('pond').style.setProperty('--cell', `${cell}px`);
    els.forEach((el, k) => { const { long, down } = level.pieces[k]; el.style.width = `${(down ? 1 : long) * cell}px`; el.style.height = `${(down ? long : 1) * cell}px`; });
    if (game) show();
  }

  /* ---------- Playing ---------- */

  function change(move) {
    game.history.push({ state: game.state, moves: game.moves });
    if (game.history.length > 300) game.history.shift();
    game.state = L.slide(game.state, move);
    game.moves++;
    hinted = null;
    shell.say('');
    won = L.isDone(level.pieces, game.state);
    show();
    Sound.drop();
    shell.buzz(9);
    shell.announce(won ? 'The duck is out.' : `${move.piece ? 'Log' : 'Duck'} moved. ${els[move.piece].getAttribute('aria-label')}`);
    if (!won) return;
    shell.save({ level: game.level + 1 });
    const mine = level;
    setTimeout(() => { // it swims away
      if (level !== mine) return;
      els[0].classList.add('out');
      els[0].style.transform = `translate(${Math.min(innerWidth - $('pond').getBoundingClientRect().left + 20, 14 * cell)}px, ${level.pieces[0].line * cell}px)`;
      Sound.win();
      shell.buzz([20, 40, 60]);
    }, 180);
    setTimeout(() => { if (level === mine && won) shell.finish(level.target, { exact: true }); }, 1250);
  }

  let drag = null; // { id, k, x, y, low, high, at }
  function grab(e, k) {
    if (e.button || won || drag) return;
    const [low, high] = L.room(level.pieces, game.state, k);
    drag = { id: e.pointerId, k, x: e.clientX, y: e.clientY, low, high, at: game.state[k], moved: false };
    els[k].setPointerCapture(e.pointerId);
    if (low === high) { Sound.tick(); shell.buzz(5); }
  }
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { k } = drag;
    const by = (level.pieces[k].down ? e.clientY - drag.y : e.clientX - drag.x) / cell;
    if (!drag.moved && Math.abs(by) < 0.08) return;
    if (!drag.moved) { drag.moved = true; els[k].classList.add('held'); if (hinted) { hinted = null; shell.say(''); show(); } }
    drag.at = Math.min(drag.high, Math.max(drag.low, game.state[k] + by));
    put(k, drag.at);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { k, at, moved } = drag;
      drag = null;
      els[k].classList.remove('held');
      if (!moved) return;
      const to = type === 'pointerup' ? Math.round(at) : game.state[k];
      if (to !== game.state[k]) change({ piece: k, to }); else show();
    });
  }

  function undo() {
    if (won || !game.history.length) return;
    Object.assign(game, game.history.pop());
    hinted = null;
    shell.say('');
    Sound.drop();
    show();
  }
  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || !game.moves) return;
    game.history.push({ state: game.state, moves: game.moves });
    Object.assign(game, { state: level.start, moves: 0 });
    hinted = null;
    shell.say('');
    Sound.drop();
    show();
  }
  /** The first press shows what to do, the second one does it. */
  function hint() {
    if (won) return;
    if (hinted) { change(hinted); return; }
    [hinted] = L.solve(level.pieces, game.state);
    show();
    shell.say('Press Hint again to do this');
    const { down } = level.pieces[hinted.piece];
    shell.announce(`Hint: ${els[hinted.piece].getAttribute('aria-label')}: ${down ? (hinted.to > game.state[hinted.piece] ? 'down' : 'up') : (hinted.to > game.state[hinted.piece] ? 'right' : 'left')} to ${hinted.to + 1}. Press Hint again.`);
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    if (e.key === 'u') undo(); else if (e.key === 'h') hint();
  });
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  const { saved } = shell;
  if (saved && saved.state) startLevel(saved.level, { state: saved.state, history: saved.history, moves: saved.moves });
  else startLevel(saved ? saved.level : shell.progress.unlocked);
  shell.applySettings();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
