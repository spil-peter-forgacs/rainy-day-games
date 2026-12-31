/* The board, the game and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TWO = L.RIVALS.length + 1; // number of the two player game
  const VALUE = [0, 1, 3, 3, 5, 9, 0];

  let game = null; // { level, you: 1 or -1, moves: [], hints, before }
  let line = []; // all positions so far, the last one is now
  let keys = [];
  let legal = [];
  let end = ''; // '' or why the game is over
  let picked = -1;
  let hinted = 0;
  let asking = 0; // number of the question the computer is thinking about
  let pieces = []; // { el, d, s }

  const shell = window.createShell({
    store: 'chess-v1',
    unit: ['move', 'moves'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Checkmate in',
    settings: { black: false, dots: true, turn: true },
    onLevel: (number) => begin(fresh(number)),
    onSettings: () => {
      if (!game) return;
      if (!game.moves.length && game.you !== side(game.level)) begin(fresh(game.level)); else show();
    },
  });
  const { settings } = shell.progress;

  const side = (level) => (settings.black && level !== TWO ? -1 : 1);
  const fresh = (level, before = null) => ({ level, you: side(level), moves: [], hints: 0, before });
  const now = () => line[line.length - 1];
  const two = () => game.level === TWO;
  const mine = () => !end && (two() || now().turn === game.you);
  const rival = () => L.RIVALS[game.level - 1];
  /** Which side stands at the bottom. */
  const bottom = () => (two() ? (settings.turn && !end ? now().turn : 1) : game.you);

  /* ---------- The computer thinks beside the page, so nothing stalls ---------- */

  let worker = null;
  const answers = new Map();
  try {
    const text = `const L=(${window.LogicText})();onmessage=(e)=>{const{id,position,options}=e.data;postMessage({id,result:L.think(position,options)})}`;
    worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
    worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.result); };
    worker.onerror = () => { // then the page thinks for itself
      worker = null;
      for (const [id, done] of answers) { answers.delete(id); done(null); }
    };
  } catch (e) { worker = null; }

  let questions = 0;
  function ask(options, done) {
    const id = ++questions;
    asking = id;
    const position = now();
    const all = { ...options, past: line.slice(0, -1).slice(-Math.min(30, position.half)) };
    const answer = (result) => {
      if (asking !== id) return;
      if (!result) { setTimeout(() => { if (asking === id) { asking = 0; done(L.think(position, { ...all, ms: Math.min(all.ms || 1000, 1000) })); } }, 60); return; }
      asking = 0;
      done(result);
    };
    if (worker) { answers.set(id, answer); worker.postMessage({ id, position, options: all }); } else answer(null);
  }

  /* ---------- The game ---------- */

  function begin(next) {
    game = next;
    asking = 0;
    line = [L.newGame()];
    keys = [L.keyOf(line[0])];
    for (const m of game.moves) { line.push(L.play(now(), m)); keys.push(L.keyOf(now())); }
    shell.enter(game.level);
    after();
  }

  /** Brings everything up to date after a move, an undo or a new game. */
  function after() {
    legal = L.moves(now());
    end = L.status(now(), keys);
    picked = -1;
    hinted = 0;
    show();
    save();
    tell();
    if (!mine() && !end) reply();
  }

  const save = () => shell.save({ ...game });

  function reply() {
    const from = performance.now();
    const { depth, ms = 1500, noise, blind } = rival();
    ask({ depth, ms, noise, blind }, (result) => {
      const played = game;
      const id = -(questions + 1);
      asking = id; // still busy until the move is on the board
      setTimeout(() => { if (game === played && asking === id) { asking = 0; move(result.move); } }, Math.max(0, 550 - (performance.now() - from)));
    });
  }

  function move(m) {
    const position = now();
    const text = L.write(position, m);
    const taken = position.b[L.toOf(m)] || L.kindOf(m) === L.PASSING;
    game.moves.push(m);
    line.push(L.play(position, m));
    keys.push(L.keyOf(now()));
    if (taken) Sound.pop(3); else Sound.flip();
    shell.buzz(taken ? 18 : 8);
    const who = two() ? (position.turn > 0 ? 'White' : 'Black') : position.turn === game.you ? 'You' : rival().name;
    after();
    shell.announce(`${who}: ${say(position, m)}${text.endsWith('+') ? ', check' : ''}. ${$('status').textContent}`);
    if (end) finish(); else if (text.endsWith('+')) Sound.merge(6);
  }

  function say(position, m) {
    if (L.kindOf(m) === L.CASTLING) return 'castles';
    const taken = position.b[L.toOf(m)];
    return `${L.NAMES[Math.abs(position.b[L.fromOf(m)])]} from ${L.nameOf(L.fromOf(m))} to ${L.nameOf(L.toOf(m))}${taken ? `, takes ${L.NAMES[Math.abs(taken)]}` : ''}${L.promoOf(m) ? `, becomes a ${L.NAMES[L.promoOf(m)]}` : ''}`;
  }

  const DRAWS = { stalemate: 'no moves left', repetition: 'three times the same', fifty: 'fifty quiet moves', material: 'too few pieces left' };
  function tell(text = '') {
    const check = !end && L.inCheck(now());
    const color = now().turn > 0 ? 'White' : 'Black';
    if (text) shell.say(text);
    else if (end === 'mate') shell.say(two() ? `Checkmate. ${color === 'White' ? 'Black' : 'White'} wins!` : now().turn === game.you ? `Checkmate. The ${rival().name.toLowerCase()} wins` : 'Checkmate!');
    else if (end) shell.say(`A draw: ${DRAWS[end]}`);
    else if (two()) shell.say(check ? `Check! ${color} to move` : `${color} to move`);
    else if (!mine()) shell.say(`The ${rival().name.toLowerCase()} is thinking…`);
    else if (check) shell.say('Check! Save your king');
    else if (!game.moves.length) shell.say('You are white and begin');
    else shell.say('Your move');
  }

  function finish() {
    const played = game;
    $('board').classList.add('over');
    if (end === 'mate' && (two() || now().turn !== game.you)) {
      Sound.win();
      shell.buzz([20, 40, 60]);
      if (two()) return;
      shell.setMoves(Math.ceil(game.moves.length / 2));
      const { name } = rival();
      const note = game.hints ? `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : '';
      setTimeout(() => { if (game === played && end) shell.finish(0, { note, say: `You beat the ${name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }); }, 1700);
    } else if (end === 'mate') Sound.nope();
    else Sound.drop();
  }

  function undo() {
    if (!game.moves.length) {
      if (!game.before) return;
      begin(game.before);
      Sound.drop();
      return;
    }
    asking = 0;
    const back = () => { game.moves.pop(); line.pop(); keys.pop(); };
    back();
    if (!two()) while (game.moves.length && now().turn !== game.you) back();
    Sound.drop();
    after();
  }

  /** The game that was going on can be brought back with undo. */
  function restart() {
    if (!game.moves.length) return;
    Sound.drop();
    begin(fresh(game.level, { ...game, before: null }));
  }

  /** The first press shows a good move, the second one plays it. */
  function hint() {
    if (!mine() || asking) return;
    if (hinted) { game.hints++; move(hinted); return; }
    tell('Thinking…');
    ask({ depth: 30, ms: 1200 }, (result) => {
      hinted = result.move;
      picked = -1;
      show();
      tell('Press Hint again to play this');
      shell.announce(`Hint: ${say(now(), hinted)}. Press Hint again to play it.`);
    });
  }

  /* ---------- Showing ---------- */

  const squares = Array.from({ length: 64 }, (_, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1;
    el.className = ((i >> 3) + i) % 2 ? 'dark' : 'light';
    el.addEventListener('click', (e) => { if (e.detail === 0) tap(squareOf(i)); }); // from the keyboard
    el.addEventListener('focus', () => { cursor = i; });
    $('board').append(el);
    return el;
  });
  const layer = document.createElement('div');
  layer.id = 'pieces';
  $('board').append(layer);
  let cursor = 52;

  /** Places on the screen count from the top left; seen from black everything is turned round. */
  const squareOf = (i) => (bottom() > 0 ? i : 63 - i);
  const placeOf = squareOf;

  function show() {
    const p = now();
    const last = game.moves[game.moves.length - 1];
    const targets = new Map(picked < 0 ? [] : legal.filter((m) => L.fromOf(m) === picked).map((m) => [L.toOf(m), m]));
    const king = L.inCheck(p) ? L.kingOf(p.b, p.turn) : -1;
    squares.forEach((el, i) => {
      const s = squareOf(i);
      const d = p.b[s];
      el.classList.toggle('last', last !== undefined && (L.fromOf(last) === s || L.toOf(last) === s));
      el.classList.toggle('picked', s === picked);
      el.classList.toggle('to', settings.dots && targets.has(s));
      el.classList.toggle('take', settings.dots && targets.has(s) && (!!d || L.kindOf(targets.get(s)) === L.PASSING));
      el.classList.toggle('check', s === king);
      el.classList.toggle('hint', !!hinted && (L.fromOf(hinted) === s || L.toOf(hinted) === s));
      el.tabIndex = i === cursor ? 0 : -1;
      el.dataset.row = i % 8 === 0 ? 8 - (s >> 3) : '';
      el.dataset.column = i > 55 ? 'abcdefgh'[s & 7] : '';
      el.setAttribute('aria-label', `${L.nameOf(s)}${d ? `, ${d > 0 ? 'white' : 'black'} ${L.NAMES[Math.abs(d)]}` : ''}${targets.has(s) ? ', possible' : ''}`);
    });
    arrange(p.b);
    $('board').classList.toggle('over', !!end);
    $('undo').disabled = !game.moves.length && !game.before;
    $('restart').disabled = !game.moves.length;
    $('hint').disabled = !mine();
    row($('far'), -bottom());
    row($('near'), bottom());
    shell.setMoves(Math.ceil(game.moves.length / 2));
  }

  /** Moves the pieces to where they belong; those that stay the same slide. */
  function arrange(b) {
    const free = pieces.filter((piece) => b[piece.s] !== piece.d);
    const kept = pieces.filter((piece) => b[piece.s] === piece.d);
    const have = new Set(kept.map((piece) => piece.s));
    b.forEach((d, s) => {
      if (!d || have.has(s)) return;
      const near = (piece) => Math.abs((piece.s & 7) - (s & 7)) + Math.abs((piece.s >> 3) - (s >> 3));
      const twins = free.filter((piece) => piece.d === d).sort((x, y) => near(x) - near(y));
      if (twins.length) {
        const [piece] = twins;
        free.splice(free.indexOf(piece), 1);
        piece.s = s;
        kept.push(piece);
        layer.append(piece.el); // on top while it moves
        piece.el.getBoundingClientRect(); // so that it still slides after being put back
        return;
      }
      const el = document.createElement('i');
      el.innerHTML = window.pieceSVG(d);
      layer.append(el);
      kept.push({ el, d, s });
    });
    for (const piece of free) { piece.el.classList.add('gone'); setTimeout(() => piece.el.remove(), 200); }
    pieces = kept;
    for (const { el, s } of pieces) {
      const i = placeOf(s);
      el.style.transform = `translate(${(i & 7) * 100}%, ${(i >> 3) * 100}%)`;
    }
  }

  /** The line of one side: its name and what it has taken. */
  function row(el, color) {
    const count = [0, 0, 8, 2, 2, 2, 1].map(() => 0);
    const full = [0, 8, 2, 2, 2, 1, 1];
    let ahead = 0;
    for (const d of now().b) { if (d * color < 0) count[Math.abs(d)]++; ahead += d > 0 ? VALUE[d] : -VALUE[-d]; }
    const taken = [5, 4, 3, 2, 1].flatMap((kind) => new Array(Math.max(0, full[kind] - count[kind])).fill(kind));
    ahead *= color;
    const name = two() ? (color > 0 ? 'White' : 'Black') : color === game.you ? 'You' : rival().name;
    const busy = !end && now().turn === color;
    el.classList.toggle('busy', busy);
    el.innerHTML = `<b>${name}</b><span>${taken.map((kind) => window.pieceSVG(-color * kind)).join('')}</span>${ahead > 0 ? `<small>+${ahead}</small>` : ''}`;
  }

  /* ---------- Input ---------- */

  const own = (s) => s >= 0 && now().b[s] * now().turn > 0;

  function tap(s) {
    if (!mine() || asking) return;
    if (hinted) { hinted = 0; tell(); }
    if (picked >= 0 && picked !== s && go(picked, s)) return;
    picked = own(s) && picked !== s ? s : -1;
    if (picked >= 0) {
      Sound.tick();
      if (!legal.some((m) => L.fromOf(m) === picked)) { Sound.nope(); tell(L.inCheck(now()) ? 'Check! This one can’t help' : 'This one can’t move now'); picked = -1; }
    }
    show();
  }

  /** Plays from one square to another, if that is allowed. */
  function go(from, to) {
    const found = legal.filter((m) => L.fromOf(m) === from && L.toOf(m) === to);
    if (!found.length) return false;
    if (found.length === 1) { move(found[0]); return true; }
    const { turn } = now(); // a pawn at the far side: what shall it become?
    $('choices').replaceChildren(...[L.QUEEN, L.KNIGHT, L.ROOK, L.BISHOP].map((kind) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = window.pieceSVG(kind * turn);
      button.setAttribute('aria-label', L.NAMES[kind]);
      button.addEventListener('click', () => { $('promote').close(); move(found.find((m) => L.promoOf(m) === kind)); });
      return button;
    }));
    picked = -1;
    show();
    $('promote').showModal();
    return true;
  }

  function squareAt(e) {
    const box = $('board').getBoundingClientRect();
    const [x, y] = [Math.floor(((e.clientX - box.left) / box.width) * 8), Math.floor(((e.clientY - box.top) / box.height) * 8)];
    return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : squareOf(y * 8 + x);
  }

  let drag = null; // { from, x, y, piece, on }
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    const s = squareAt(e);
    drag = { from: s, x: e.clientX, y: e.clientY, piece: mine() && !asking && own(s) ? pieces.find((piece) => piece.s === s) : null, on: false };
    $('board').setPointerCapture(e.pointerId);
  });
  $('board').addEventListener('pointermove', (e) => {
    if (!drag || !drag.piece || !e.isPrimary) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
      drag.on = true;
      picked = -1;
      tap(drag.from);
      if (picked < 0) { drag = null; return; }
      layer.append(drag.piece.el);
      drag.piece.el.classList.add('held');
    }
    const box = $('board').getBoundingClientRect();
    const size = box.width / 8;
    const lift = e.pointerType === 'touch' ? size * 0.55 : 0; // stay visible above the finger
    drag.piece.el.style.transform = `translate(${e.clientX - box.left - size / 2}px, ${e.clientY - box.top - size / 2 - lift}px) scale(1.25)`;
    const s = squareAt(e);
    squares.forEach((el, i) => el.classList.toggle('over', squareOf(i) === s && legal.some((m) => L.fromOf(m) === drag.from && L.toOf(m) === s)));
  });
  function drop(e) {
    if (!drag || !e.isPrimary) return;
    const { from, piece, on } = drag;
    drag = null;
    const s = squareAt(e);
    if (!on) { if (e.type === 'pointerup' && s === from) tap(s); return; }
    piece.el.classList.remove('held');
    squares.forEach((el) => el.classList.remove('over'));
    if (e.type === 'pointerup' && s !== from && go(from, s)) return;
    if (s !== from) picked = -1;
    show();
  }
  $('board').addEventListener('pointerup', drop);
  $('board').addEventListener('pointercancel', drop);

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      const [x, y] = [(cursor & 7) + way[0], (cursor >> 3) + way[1]];
      if (x < 0 || y < 0 || x > 7 || y > 7) return;
      squares[cursor].tabIndex = -1;
      cursor = y * 8 + x;
      squares[cursor].tabIndex = 0;
      squares[cursor].focus({ preventScroll: true });
    } else if (key === 'u') undo();
    else if (key === 'h') hint();
    else if (key === 'escape' && picked >= 0) { picked = -1; show(); }
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  function relayout() {
    const box = $('stage').getBoundingClientRect();
    const wide = box.width > box.height * 1.25;
    $('stage').classList.toggle('wide', wide);
    const size = Math.floor(Math.min(wide ? box.width - 124 : box.width, wide ? box.height : box.height - 92, 640) / 8) * 8;
    $('stage').style.setProperty('--size', `${size}px`);
  }

  const { saved } = shell;
  begin(saved && saved.moves ? saved : fresh(saved ? saved.level : 1));
  shell.applySettings();
  relayout();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
