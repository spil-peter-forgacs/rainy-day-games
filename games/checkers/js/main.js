/* The board, the game and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TWO = L.RIVALS.length + 1; // number of the two player game

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  // A sun for the one who begins, a rain drop for the other: they differ in shape too.
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const picture = (inner) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="200" height="200">${inner}</svg>`)}`;
  const STONES = {
    1: picture(`<circle r="49" fill="#e79a00"/><circle r="45" fill="#ffc021"/>${range(8).map((i) => `<path d="M-6-29L0-42 6-29z" fill="#fff3c4" transform="rotate(${i * 45})"/>`).join('')}<circle r="25" fill="#fff3c4"/><circle cx="-8" cy="-4" r="3.6" fill="#7a4a00"/><circle cx="8" cy="-4" r="3.6" fill="#7a4a00"/><path d="M-9 7q9 9 18 0" fill="none" stroke="#7a4a00" stroke-width="3.6" stroke-linecap="round"/>`),
    '-1': picture('<circle r="49" fill="#3b3fae"/><circle r="45" fill="#5a62e0"/><path d="M0-37C7-22 26-4 26 11A26 24 0 0 1-26 11C-26-4-7-22 0-37z" fill="#d5e4ff"/><circle cx="-8" cy="8" r="3.6" fill="#23256e"/><circle cx="8" cy="8" r="3.6" fill="#23256e"/><path d="M-7 18q7 7 14 0" fill="none" stroke="#23256e" stroke-width="3.6" stroke-linecap="round"/>'),
  };

  let game = null; // { level, you: 1 or -1, far, moves: [paths], hints, before }
  let board = [];
  let turn = 1;
  let end = '';
  let list = []; // the moves that are possible now
  let picked = []; // the places tapped so far, the first is the stone
  let moving = 0; // counts the moves that are shown, 0 when all stand still
  let hinted = null; // a move
  let asking = 0;

  const shell = window.createShell({
    store: 'checkers-v1',
    unit: ['move', 'moves'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Won in',
    settings: { second: false, dots: true, far: false },
    onLevel: (number) => begin(fresh(number)),
    onSettings: () => { if (!game) return; if (!game.moves.length && (game.you !== side(game.level) || game.far !== settings.far)) begin(fresh(game.level)); else show(); },
  });
  const { settings } = shell.progress;

  const side = (level) => (settings.second && level !== TWO ? -1 : 1);
  const fresh = (level, before = null) => ({ level, you: side(level), far: settings.far, moves: [], hints: 0, before });
  const two = () => game.level === TWO;
  const mine = () => !end && !moving && (two() || turn === game.you);
  const rival = () => L.RIVALS[game.level - 1];
  const nameOf = (who) => (two() ? (who > 0 ? 'Sun' : 'Rain') : who === game.you ? 'You' : rival().name);

  /* ---------- The computer thinks beside the page, so nothing stalls ---------- */

  let worker = null;
  const answers = new Map();
  let questions = 0;
  try {
    const text = `const L=(${window.LogicText})();onmessage=(e)=>{const{id,board,turn,options}=e.data;postMessage({id,result:L.think(board,turn,options)})}`;
    worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
    worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.result); };
    worker.onerror = () => { worker = null; for (const [id, done] of answers) { answers.delete(id); done(null); } };
  } catch (e) { worker = null; }

  function ask(options, done) {
    const id = ++questions;
    asking = id;
    const answer = (result) => {
      if (asking !== id) return;
      if (result) { asking = 0; done(result); return; }
      setTimeout(() => { if (asking === id) { asking = 0; done(L.think(board, turn, options)); } }, 60);
    };
    if (worker) { answers.set(id, answer); worker.postMessage({ id, board, turn, options }); } else answer(null);
  }

  /* ---------- The game ---------- */

  function begin(next) {
    game = next;
    moving = 0;
    $('stones').replaceChildren();
    shell.enter(game.level);
    after();
  }

  function after() {
    ({ board, turn, end } = L.replay(game.moves, game.far));
    list = end ? [] : L.moves(board, turn, game.far);
    hinted = null;
    picked = [];
    show();
    shell.save({ ...game });
    tell();
    if (!mine() && !end) reply();
  }

  function reply() {
    const played = game;
    const from = performance.now();
    const { name, ms = 700, ...how } = rival();
    ask({ ...how, ms, far: game.far }, (result) => {
      const id = ++questions;
      asking = id; // still busy until the stone goes
      setTimeout(() => { if (game === played && asking === id) { asking = 0; drop(result.move); } }, Math.max(0, 700 - (performance.now() - from)));
    });
  }

  const placeName = (p) => `${'abcdefgh'[p % 8]}${8 - (p >> 3)}`;
  const moveName = (m) => `${m.path.map(placeName).join(' to ')}${m.taken.length ? `, ${m.taken.length} taken` : ''}`;

  /** Shows a move step by step, then the game goes on. */
  function drop(move) {
    const played = game;
    const who = turn;
    const stone = stoneAt(move.path[0]);
    const king = Math.abs(board[move.path[0]]) === 2;
    const id = ++questions;
    moving = id;
    asking = 0;
    picked = [];
    hinted = null;
    mark();
    let i = 0;
    (function step() {
      if (moving !== id || game !== played) return;
      i++;
      const [from, to] = [move.path[i - 1], move.path[i]];
      put(stone, to);
      stone.style.zIndex = 1;
      Sound.drop();
      shell.buzz(9);
      const [dx, dy] = [Math.sign((to % 8) - (from % 8)), Math.sign((to >> 3) - (from >> 3))];
      for (let p = from + dx + dy * 8; p !== to; p += dx + dy * 8) if (move.taken.includes(p)) { stoneAt(p).classList.add('gone'); Sound.pop(2 + i); }
      setTimeout(i < move.path.length - 1 ? step : () => {
        if (moving !== id || game !== played) return;
        moving = 0;
        game.moves.push(move.path);
        after();
        if (!king && Math.abs(board[to]) === 2) Sound.merge(5);
        shell.announce(`${nameOf(who)}: ${moveName(move)}. ${$('status').textContent}`);
        if (end) finish();
      }, reduced.matches ? 0 : 260);
    })();
  }

  /** A stone first, then where it goes: the last place is enough when there is only one way to it. */
  function tap(p) {
    if (!mine() || asking) return;
    const open = list.filter((m) => picked.every((q, i) => m.path[i] === q));
    const n = picked.length;
    if (n) {
      const there = open.filter((m) => m.path[m.path.length - 1] === p);
      const next = open.filter((m) => m.path[n] === p);
      if (there.length === 1 && (next.length <= 1)) { drop(there[0]); return; }
      if (next.length) { picked.push(p); Sound.tick(); if (next.length === 1 && next[0].path.length === n + 1) drop(next[0]); else mark(); return; }
    }
    if (Math.sign(board[p]) === turn) {
      if (picked[0] === p) { picked = []; mark(); return; }
      if (list.some((m) => m.path[0] === p)) { picked = [p]; hinted = null; Sound.pick(); tell(); mark(); return; }
      Sound.nope();
      tell(list[0].taken.length ? 'You have to take a stone' : 'This one can’t move');
    }
    picked = [];
    mark();
  }

  function tell(text = '') {
    if (text) shell.say(text);
    else if (end === 'draw') shell.say('Nobody gets ahead: a draw');
    else if (end) shell.say(two() ? `${nameOf(-turn)} wins!` : -turn === game.you ? 'You win!' : `The ${rival().name.toLowerCase()} wins. Undo or restart to try again`);
    else if (!two() && turn !== game.you) shell.say(`The ${rival().name.toLowerCase()} is thinking…`);
    else if (list[0].taken.length) shell.say(two() ? `${nameOf(turn)} has to take` : 'You have to take');
    else if (two()) shell.say(`${nameOf(turn)} to move`);
    else shell.say(game.moves.length > 1 ? 'Your move' : 'Tap a stone, then where it goes');
  }

  function finish() {
    const played = game;
    if (end === 'draw') { Sound.drop(); return; }
    if (!two() && -turn !== game.you) { Sound.nope(); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (two()) return;
    shell.setMoves(movesOf(game.you));
    const { name } = rival();
    const note = game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '';
    setTimeout(() => { if (game === played && end) shell.finish(0, { note, say: `You beat the ${name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }); }, 1500);
  }
  const movesOf = (who) => game.moves.filter((_, i) => (i % 2 ? -1 : 1) === who).length;

  function undo() {
    if (!game.moves.length) {
      if (!game.before) return;
      begin(game.before);
      Sound.flip();
      return;
    }
    asking = 0;
    if (moving) { moving = 0; $('stones').replaceChildren(); } else game.moves.pop();
    if (!two()) while (game.moves.length && (game.moves.length % 2 ? -1 : 1) !== game.you) game.moves.pop();
    Sound.flip();
    after();
  }
  /** The game that was going on can be brought back with undo. */
  function restart() {
    if (!game.moves.length) return;
    asking = 0;
    Sound.flip();
    begin(fresh(game.level, { ...game, before: null }));
  }
  /** The first press shows a good move, the second one plays it. */
  function hint() {
    if (!mine() || asking) return;
    if (hinted) { game.hints++; drop(hinted); return; }
    tell('Thinking…');
    ask({ depth: 40, ms: 900, far: game.far }, ({ move }) => {
      hinted = move;
      picked = [];
      mark();
      tell('Press Hint again to play this');
      shell.announce(`Hint: ${moveName(move)}. Press Hint again to play it.`);
    });
  }

  /* ---------- Showing ---------- */

  const CROWN = '<svg viewBox="0 0 50 34" aria-hidden="true"><path d="M4 30L1 7l12 9L25 1l12 15 12-9-3 23z" fill="#e23b3f" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/></svg>';
  let cursor = 40;
  const places = range(64).map((p) => {
    if ((p + (p >> 3)) % 2 === 0) { $('board').insertBefore(document.createElement('i'), $('stones')); return null; }
    const el = document.createElement('button');
    el.type = 'button';
    el.addEventListener('click', () => { cursor = p; tap(p); });
    $('board').insertBefore(el, $('stones'));
    return el;
  });
  const put = (stone, p) => { stone.dataset.at = p; stone.style.transform = `translate(${(p % 8) * 100}%, ${(p >> 3) * 100}%)`; };
  const stoneAt = (p) => [...$('stones').children].find((el) => +el.dataset.at === p && !el.classList.contains('gone'));

  function show() {
    $('board').classList.toggle('round', !two() && game.you < 0);
    // Stones that are where they should be stay, all others are made anew.
    const old = new Map([...$('stones').children].filter((el) => !el.classList.contains('gone')).map((el) => [+el.dataset.at, el]));
    $('stones').replaceChildren(...board.flatMap((d, p) => {
      if (!d) return [];
      let el = old.get(p);
      if (!el || +el.dataset.d !== d) {
        el = document.createElement('div');
        el.className = 'stone';
        el.dataset.d = d;
        el.innerHTML = `<img src="${STONES[Math.sign(d)]}" alt="">${Math.abs(d) === 2 ? CROWN : ''}`;
        put(el, p);
      }
      el.style.zIndex = '';
      return [el];
    }));
    $('who').replaceChildren(...[1, -1].map((who) => {
      const el = document.createElement('span');
      const img = new Image();
      const many = document.createElement('b');
      img.src = STONES[who];
      img.alt = '';
      many.textContent = board.filter((d) => Math.sign(d) === who).length;
      el.append(img, nameOf(who), many);
      el.classList.toggle('busy', end === 'won' ? -turn === who : !end && turn === who);
      return el;
    }));
    $('undo').disabled = !game.moves.length && !game.before;
    $('restart').disabled = !game.moves.length;
    shell.setMoves(two() ? Math.ceil(game.moves.length / 2) : movesOf(game.you));
    mark();
  }

  /** What can be tapped now. */
  function mark() {
    const now = mine() ? list : [];
    const open = now.filter((m) => picked.length && picked.every((q, i) => m.path[i] === q));
    const last = game.moves[game.moves.length - 1] || [];
    places.forEach((el, p) => {
      if (!el) return;
      const d = board[p];
      const can = now.some((m) => m.path[0] === p);
      const to = open.some((m) => m.path[picked.length] === p || m.path[m.path.length - 1] === p);
      el.classList.toggle('can', settings.dots && can && !picked.length && !hinted);
      el.classList.toggle('to', to);
      el.classList.toggle('picked', picked.includes(p));
      el.classList.toggle('last', !picked.length && !moving && (p === last[0] || p === last[last.length - 1]));
      el.classList.toggle('hint', !!hinted && hinted.path.includes(p));
      el.tabIndex = p === cursor ? 0 : -1;
      el.setAttribute('aria-label', `${placeName(p)}${d ? `, ${d > 0 ? 'sun' : 'rain'}${Math.abs(d) === 2 ? ' king' : ''}` : ''}${picked.includes(p) ? ', chosen' : to ? ', possible' : can ? ', can move' : ''}`);
    });
    $('hint').disabled = !mine();
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      const s = $('board').classList.contains('round') ? -1 : 1;
      let [x, y] = [cursor % 8, cursor >> 3];
      if (way[0]) x += 2 * way[0] * s; else { y += way[1] * s; x += (x + y) % 2 ? 0 : x < 7 ? 1 : -1; }
      if (x < 0 || y < 0 || x > 7 || y > 7) return;
      places[cursor].tabIndex = -1;
      cursor = y * 8 + x;
      places[cursor].tabIndex = 0;
      places[cursor].focus({ preventScroll: true });
    } else if (e.key === 'Escape') { picked = []; mark(); } else if (e.key === 'u') undo();
    else if (e.key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  function relayout() {
    const box = $('stage').getBoundingClientRect();
    const wide = box.width > box.height * 1.3;
    $('stage').classList.toggle('wide', wide);
    $('stage').style.setProperty('--cell', `${Math.floor(Math.min((box.width - 14 - (wide ? 166 : 0)) / 8, (box.height - 16 - (wide ? 0 : 60)) / 8, 78))}px`);
  }

  const { saved } = shell;
  begin(saved && saved.moves ? saved : fresh(saved ? saved.level : 1));
  shell.applySettings();
  relayout();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
