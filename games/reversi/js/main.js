/* The board, the game and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TWO = L.RIVALS.length + 1; // number of the two player game

  // A sun for the one who begins, a rain drop for the other: they differ in shape too.
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const picture = (inner) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="200" height="200">${inner}</svg>`)}`;
  const STONES = {
    1: picture(`<circle r="49" fill="#e79a00"/><circle r="45" fill="#ffc021"/>${range(8).map((i) => `<path d="M-6-29L0-42 6-29z" fill="#fff3c4" transform="rotate(${i * 45})"/>`).join('')}<circle r="25" fill="#fff3c4"/><circle cx="-8" cy="-4" r="3.6" fill="#7a4a00"/><circle cx="8" cy="-4" r="3.6" fill="#7a4a00"/><path d="M-9 7q9 9 18 0" fill="none" stroke="#7a4a00" stroke-width="3.6" stroke-linecap="round"/>`),
    '-1': picture('<circle r="49" fill="#3b3fae"/><circle r="45" fill="#5a62e0"/><path d="M0-37C7-22 26-4 26 11A26 24 0 0 1-26 11C-26-4-7-22 0-37z" fill="#d5e4ff"/><circle cx="-8" cy="8" r="3.6" fill="#23256e"/><circle cx="8" cy="8" r="3.6" fill="#23256e"/><path d="M-7 18q7 7 14 0" fill="none" stroke="#23256e" stroke-width="3.6" stroke-linecap="round"/>'),
  };

  let game = null; // { level, you: 1 or -1, moves: [], hints, before }
  let board = [];
  let turn = 1; // 0 when the game is over
  let skipped = 0; // who could not play just now
  let hinted = -1;
  let asking = 0;

  const shell = window.createShell({
    store: 'reversi-v1',
    unit: ['stone', 'stones'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Won with',
    higher: true,
    settings: { second: false, dots: true },
    onLevel: (number) => begin(fresh(number)),
    onSettings: () => { if (!game) return; if (!game.moves.length && game.you !== side(game.level)) begin(fresh(game.level)); else show(); },
  });
  const { settings } = shell.progress;

  const side = (level) => (settings.second && level !== TWO ? -1 : 1);
  const fresh = (level, before = null) => ({ level, you: side(level), moves: [], hints: 0, before });
  const two = () => game.level === TWO;
  const mine = () => !!turn && (two() || turn === game.you);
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
    shell.enter(game.level);
    after();
  }

  function after() {
    const before = game.moves.length ? L.replay(game.moves.slice(0, -1)).turn : 0;
    ({ board, turn } = L.replay(game.moves));
    skipped = turn && turn === before ? -turn : 0;
    hinted = -1;
    show();
    shell.save({ ...game });
    tell();
    if (!mine() && turn) reply();
  }

  function reply() {
    const played = game;
    const from = performance.now();
    const { name, ms = 700, ...how } = rival();
    ask({ ...how, ms }, (result) => {
      const id = ++questions;
      asking = id; // still busy until the stone lies there
      setTimeout(() => { if (game === played && asking === id) { asking = 0; drop(result.move); } }, Math.max(0, 1000 - (performance.now() - from)));
    });
  }

  const placeName = (p) => `${'abcdefgh'[p % 8]}${Math.floor(p / 8) + 1}`;
  function drop(p) {
    const who = turn;
    const many = L.turned(board, p, who).length;
    game.moves.push(p);
    Sound.drop();
    for (let i = 0; i < Math.min(many, 6); i++) setTimeout(() => Sound.tick(), 120 + i * 60);
    shell.buzz(9);
    after();
    shell.announce(`${nameOf(who)}: ${placeName(p)}, ${many} turned. ${$('status').textContent}`);
    if (!turn) finish();
  }

  function tap(p) {
    if (!mine() || asking) return;
    if (!L.turned(board, p, turn).length) { if (!board[p]) { Sound.nope(); tell('That would turn nothing'); } return; }
    drop(p);
  }

  const lead = () => L.count(board, 1) - L.count(board, -1);
  function tell(text = '') {
    if (text) shell.say(text);
    else if (!turn && !lead()) shell.say('As many for both: a draw');
    else if (!turn) shell.say(two() ? `${nameOf(Math.sign(lead()))} wins!` : Math.sign(lead()) === game.you ? 'You have more stones!' : `The ${rival().name.toLowerCase()} wins. Undo or restart to try again`);
    else if (skipped) shell.say(two() ? `${nameOf(skipped)} can’t play, ${nameOf(turn)} again` : skipped === game.you ? 'You can’t play anywhere now' : `The ${rival().name.toLowerCase()} can’t play. You again`);
    else if (two()) shell.say(`${nameOf(turn)} to move`);
    else if (!mine()) shell.say(`The ${rival().name.toLowerCase()} is thinking…`);
    else shell.say(game.moves.length > 1 ? 'Your move' : 'Enclose stones of the other one to turn them');
  }

  function finish() {
    const played = game;
    if (!lead()) { Sound.drop(); return; }
    if (!two() && Math.sign(lead()) !== game.you) { Sound.nope(); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (two()) return;
    shell.setMoves(L.count(board, game.you));
    const { name } = rival();
    const note = game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '';
    setTimeout(() => { if (game === played && !turn) shell.finish(0, { note, say: `You beat the ${name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }); }, 1900);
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
    if (!two()) while (game.moves.length && L.replay(game.moves).turn !== game.you) game.moves.pop();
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
  /** The first press shows a good place, the second one plays it. */
  function hint() {
    if (!mine() || asking) return;
    if (hinted >= 0) { game.hints++; drop(hinted); return; }
    tell('Thinking…');
    ask({ depth: 40, ms: 900 }, ({ move }) => {
      hinted = move;
      show();
      tell('Press Hint again to play this');
      shell.announce(`Hint: ${placeName(move)}. Press Hint again to play it.`);
    });
  }

  /* ---------- Showing ---------- */

  let cursor = 19;
  const places = range(64).map((p) => {
    const el = document.createElement('button');
    el.type = 'button';
    if ((p + Math.floor(p / 8)) % 2) el.classList.add('odd');
    el.addEventListener('click', () => { cursor = p; tap(p); });
    $('board').append(el);
    return el;
  });

  function show() {
    const last = game.moves[game.moves.length - 1];
    places.forEach((el, p) => {
      let stone = el.firstChild;
      if (!board[p]) { if (stone) stone.remove(); } else {
        if (!stone) {
          stone = document.createElement('div');
          stone.className = 'stone fresh';
          for (const who of [1, -1]) { const img = new Image(); img.src = STONES[who]; img.alt = ''; stone.append(img); }
          el.append(stone);
        }
        // Stones turn one after the other, away from the new one.
        const far = last === undefined ? 0 : Math.max(Math.abs((p % 8) - (last % 8)), Math.abs(Math.floor(p / 8) - Math.floor(last / 8)));
        stone.style.setProperty('--late', `${0.06 + far * 0.06}s`);
        stone.classList.toggle('rain', board[p] < 0);
      }
      const can = mine() && L.turned(board, p, turn).length;
      el.classList.toggle('can', settings.dots && !!can);
      el.classList.toggle('last', p === last);
      el.classList.toggle('hint', p === hinted);
      el.tabIndex = p === cursor ? 0 : -1;
      el.setAttribute('aria-label', `${placeName(p)}${board[p] ? `, ${board[p] > 0 ? 'sun' : 'rain'}` : can ? `, turns ${can}` : ''}`);
    });
    $('who').replaceChildren(...[1, -1].map((who) => {
      const el = document.createElement('span');
      const img = new Image();
      const many = document.createElement('b');
      img.src = STONES[who];
      img.alt = '';
      many.textContent = L.count(board, who);
      el.append(img, nameOf(who), many);
      el.classList.toggle('busy', turn ? turn === who : Math.sign(lead()) === who);
      return el;
    }));
    $('undo').disabled = !game.moves.length && !game.before;
    $('restart').disabled = !game.moves.length;
    $('hint').disabled = !mine();
    shell.setMoves(L.count(board, two() ? 1 : game.you));
  }

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      const [x, y] = [(cursor % 8) + way[0], Math.floor(cursor / 8) + way[1]];
      if (x < 0 || y < 0 || x > 7 || y > 7) return;
      places[cursor].tabIndex = -1;
      cursor = y * 8 + x;
      places[cursor].tabIndex = 0;
      places[cursor].focus({ preventScroll: true });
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
    $('stage').style.setProperty('--cell', `${Math.floor(Math.min((box.width - 14 - (wide ? 166 : 0)) / 8, (box.height - 16 - (wide ? 0 : 60)) / 8, 78))}px`);
  }

  const { saved } = shell;
  begin(saved && saved.moves ? saved : fresh(saved ? saved.level : 1));
  shell.applySettings();
  relayout();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
