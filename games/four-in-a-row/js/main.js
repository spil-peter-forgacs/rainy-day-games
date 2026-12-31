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

  let game = null; // { level, you: 1 or -1, moves: [], hints, before }
  let board = [];
  let end = '';
  let hinted = -1;
  let asking = 0;
  let drawn = 0; // how many moves are on the screen

  const shell = window.createShell({
    store: 'four-in-a-row-v1',
    unit: ['move', 'moves'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Won in',
    settings: { second: false },
    onLevel: (number) => begin(fresh(number)),
    onSettings: () => { if (game && !game.moves.length && game.you !== side(game.level)) begin(fresh(game.level)); },
  });
  const { settings } = shell.progress;

  const side = (level) => (settings.second && level !== TWO ? -1 : 1);
  const fresh = (level, before = null) => ({ level, you: side(level), moves: [], hints: 0, before });
  const turn = () => (game.moves.length % 2 ? -1 : 1);
  const two = () => game.level === TWO;
  const mine = () => !end && (two() || turn() === game.you);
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
      setTimeout(() => { if (asking === id) { asking = 0; done(L.think(board, turn(), options)); } }, 60);
    };
    if (worker) { answers.set(id, answer); worker.postMessage({ id, board, turn: turn(), options }); } else answer(null);
  }

  /* ---------- The game ---------- */

  function begin(next) {
    game = next;
    drawn = game.moves.length;
    $('stones').replaceChildren();
    shell.enter(game.level);
    after();
  }

  function after() {
    board = L.replay(game.moves);
    end = L.status(board);
    hinted = -1;
    show();
    shell.save({ ...game });
    tell();
    if (!mine() && !end) reply();
  }

  function reply() {
    const played = game;
    const from = performance.now();
    const { depth, slip, ms = 700 } = rival();
    ask({ depth, slip, ms }, (result) => {
      const id = ++questions;
      asking = id; // still busy until the stone falls
      setTimeout(() => { if (game === played && asking === id) { asking = 0; drop(result.move); } }, Math.max(0, 750 - (performance.now() - from)));
    });
  }

  function drop(column) {
    const who = turn();
    game.moves.push(column);
    Sound.drop();
    shell.buzz(9);
    after();
    shell.announce(`${nameOf(who)}: column ${column + 1}. ${$('status').textContent}`);
    if (end) finish();
  }

  function tap(column) {
    if (!mine() || asking) return;
    if (L.place(board, column) < 0) { Sound.nope(); return; }
    drop(column);
  }

  function tell(text = '') {
    if (text) shell.say(text);
    else if (end === 'draw') shell.say('The board is full: a draw');
    else if (end) shell.say(two() ? `${nameOf(-turn())} wins!` : -turn() === game.you ? 'Four in a row!' : `The ${rival().name.toLowerCase()} wins. Undo or restart to try again`);
    else if (two()) shell.say(`${nameOf(turn())} to move`);
    else if (!mine()) shell.say(`The ${rival().name.toLowerCase()} is thinking…`);
    else shell.say(game.moves.length > 1 ? 'Your move' : 'Tap a column. Four in a row win');
  }

  function finish() {
    const played = game;
    if (end === 'draw') { Sound.drop(); return; }
    if (!two() && -turn() !== game.you) { Sound.nope(); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (two()) return;
    shell.setMoves(game.moves.filter((_, i) => (i % 2 ? -1 : 1) === game.you).length);
    const { name } = rival();
    const note = game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '';
    setTimeout(() => { if (game === played && end) shell.finish(0, { note, say: `You beat the ${name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }); }, 1900);
  }

  function undo() {
    if (!game.moves.length) {
      if (!game.before) return;
      begin(game.before);
      Sound.flip();
      return;
    }
    asking = 0;
    game.moves.pop();
    if (!two()) while (game.moves.length && turn() !== game.you) game.moves.pop();
    drawn = Math.min(drawn, game.moves.length);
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
  /** The first press shows a good column, the second one plays it. */
  function hint() {
    if (!mine() || asking) return;
    if (hinted >= 0) { game.hints++; drop(hinted); return; }
    tell('Thinking…');
    ask({ depth: 42, ms: 900 }, ({ move }) => {
      hinted = move;
      show();
      tell('Press Hint again to play this');
      shell.announce(`Hint: column ${move + 1}. Press Hint again to play it.`);
    });
  }

  /* ---------- Showing ---------- */

  $('front').innerHTML = `<defs><mask id="holes"><rect width="716" height="616" fill="#fff"/>${range(42).map((i) => `<circle cx="${58 + (i % 7) * 100}" cy="${58 + Math.floor(i / 7) * 100}" r="41" fill="#000"/>`).join('')}</mask></defs>
    <rect width="716" height="616" rx="30" fill="var(--wood)" mask="url(#holes)"/>${range(42).map((i) => `<circle cx="${58 + (i % 7) * 100}" cy="${58 + Math.floor(i / 7) * 100}" r="43" fill="none" stroke="var(--wood2)" stroke-width="5"/>`).join('')}`;
  const buttons = range(L.W).map((c) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.style.left = `calc(var(--cell) * ${c})`;
    el.addEventListener('click', () => tap(c));
    $('board').append(el);
    return el;
  });

  function show() {
    // Stones: the ones that are there stay, new ones fall.
    const stones = $('stones');
    while (stones.children.length > game.moves.length) stones.lastChild.remove();
    const b = new Array(42).fill(0);
    game.moves.forEach((c, i) => {
      const p = L.place(b, c);
      b[p] = 1;
      if (i < stones.children.length) return;
      const img = new Image();
      const row = Math.floor(p / L.W);
      img.src = STONES[i % 2 ? -1 : 1];
      img.alt = '';
      img.style.left = `calc(var(--cell) * ${c})`;
      img.style.bottom = `calc(var(--cell) * ${row})`;
      if (i >= drawn && !reduced.matches) {
        img.style.setProperty('--from', `calc(var(--cell) * ${row - 6.2})`);
        img.style.setProperty('--time', `${0.13 * Math.sqrt(6 - row) + 0.06}s`);
        img.className = 'fall';
      }
      stones.append(img);
    });
    drawn = game.moves.length;
    const last = game.moves[game.moves.length - 1];
    buttons.forEach((el, c) => {
      const pile = range(6).map((y) => board[y * L.W + c]).filter(Boolean);
      el.classList.toggle('hint', c === hinted);
      el.classList.toggle('last', c === last && !end);
      el.style.setProperty('--row', pile.length - 1);
      el.setAttribute('aria-label', `Column ${c + 1}: ${pile.length ? pile.map((d) => (d > 0 ? 'sun' : 'rain')).join(', ') : 'empty'}`);
    });
    for (const el of $('board').querySelectorAll('i')) el.remove();
    if (end === 'won') setTimeout((played) => {
      if (game !== played || end !== 'won') return;
      for (const p of L.winning(board)) { const el = document.createElement('i'); el.style.left = `calc(var(--cell) * ${p % L.W})`; el.style.bottom = `calc(var(--cell) * ${Math.floor(p / L.W)})`; $('board').append(el); }
    }, reduced.matches ? 0 : 520, game);
    $('who').replaceChildren(...[1, -1].map((who) => {
      const el = document.createElement('span');
      const img = new Image();
      img.src = STONES[who];
      img.alt = '';
      el.append(img, nameOf(who));
      el.classList.toggle('busy', end === 'won' ? -turn() === who : !end && turn() === who);
      return el;
    }));
    $('undo').disabled = !game.moves.length && !game.before;
    $('restart').disabled = !game.moves.length;
    $('hint').disabled = !mine();
    shell.setMoves(Math.ceil(game.moves.length / 2));
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    if (e.key >= '1' && e.key <= '7') tap(e.key - 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const at = buttons.indexOf(document.activeElement);
      buttons[at < 0 ? 3 : Math.min(6, Math.max(0, at + (e.key === 'ArrowLeft' ? -1 : 1)))].focus({ preventScroll: true });
    } else if (e.key === 'u') undo();
    else if (e.key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  function relayout() {
    const box = $('stage').getBoundingClientRect();
    const wide = box.width > box.height * 1.3;
    $('stage').classList.toggle('wide', wide);
    $('stage').style.setProperty('--cell', `${Math.floor(Math.min((box.width - 18 - (wide ? 160 : 0)) / 7, (box.height - 18 - (wide ? 0 : 58)) / 6, 92))}px`);
  }

  const { saved } = shell;
  begin(saved && saved.moves ? saved : fresh(saved ? saved.level : 1));
  shell.applySettings();
  relayout();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
