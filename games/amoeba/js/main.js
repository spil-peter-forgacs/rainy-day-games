/* Writing X and O on squared paper, and the computer beside the page. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const { W, H } = L;
  const TWO = L.RIVALS.length + 1;

  let game = null; // { level, you, moves, helped, before }
  let cells = [];
  let won = null; // the squares of the line
  let tally = {}; // level -> [games you or X won, games the other one won]
  let asking = 0;
  let hinted = -1;
  let aim = -1; // the square under the finger
  let cursor = -1;
  let wide = false;
  let drawn = 0; // how many marks are on the paper already

  const shell = window.createShell({
    store: 'amoeba-v1',
    unit: ['move', 'moves'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Five in a line after',
    settings: { second: false },
    onLevel: (n) => begin(fresh(n)),
    onSettings: () => { if (game && !game.moves.length && game.you !== side(game.level)) begin(fresh(game.level)); },
  });
  const { settings } = shell.progress;
  const side = (level) => (settings.second && level !== TWO ? -1 : 1);
  const fresh = (level, before = null) => ({ level, you: side(level), moves: [], helped: 0, before });
  const turn = () => (game.moves.length % 2 ? -1 : 1);
  const two = () => game.level === TWO;
  const full = () => game.moves.length === W * H;
  const over = () => !!won || full();
  const mine = () => !over() && (two() || turn() === game.you);
  const rival = () => L.RIVALS[game.level - 1];
  const nameOf = (who) => (two() ? (who > 0 ? 'X' : 'O') : who === game.you ? 'You' : `The ${rival().name.toLowerCase()}`);
  const place = (c) => `${'abcdefghijkl'[c % W]}${Math.floor(c / W) + 1}`;
  const save = () => shell.save({ ...game, tally });

  let worker = null;
  const answers = new Map();
  let questions = 0;
  try {
    const text = `const L=(${window.LogicText})();onmessage=(e)=>{const{id,cells,turn,options}=e.data;postMessage({id,result:L.think(cells,turn,options)})}`;
    worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
    worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.result); };
    worker.onerror = () => { worker = null; for (const [id, done] of answers) { answers.delete(id); done(null); } };
  } catch (e) { worker = null; }
  function ask(options, done) {
    const id = ++questions;
    asking = id;
    const [now, who] = [cells.slice(), turn()];
    const answer = (result) => { if (asking !== id) return; if (!result) { setTimeout(() => { if (asking === id) { asking = 0; done(L.think(now, who, { ...options, ms: 300 })); } }, 40); return; } asking = 0; done(result); };
    if (worker) { answers.set(id, answer); worker.postMessage({ id, cells: now, turn: who, options }); } else answer(null);
  }

  function begin(next) {
    game = next;
    asking = 0;
    cells = L.start();
    game.moves.forEach((c, i) => { cells[c] = i % 2 ? -1 : 1; });
    drawn = game.moves.length;
    aim = -1;
    shell.enter(game.level);
    paper();
    after();
  }
  function after() {
    const last = game.moves[game.moves.length - 1];
    won = last === undefined ? null : L.line(cells, last);
    hinted = -1;
    show();
    save();
    tell();
    if (!mine() && !over()) reply();
  }
  function reply() {
    const played = game;
    const from = performance.now();
    const { name, ...how } = rival();
    void name;
    ask(how, (result) => { const id = ++questions; asking = id; setTimeout(() => { if (game === played && asking === id) { asking = 0; write(result.move); } }, Math.max(0, 520 - (performance.now() - from))); });
  }
  function write(c) {
    const who = turn();
    cells[c] = who;
    game.moves.push(c);
    Sound.flip();
    shell.buzz(8);
    after();
    shell.announce(`${nameOf(who)}: ${place(c)}. ${$('status').textContent}`);
    if (over()) finish();
  }
  function tell(text = '') {
    if (text) { shell.say(text); return; }
    if (won) { const who = -turn(); shell.say(two() ? `The ${nameOf(who)}’s win!` : who === game.you ? 'Five in a line, you win!' : `${nameOf(who)} has five in a line`); return; }
    if (full()) { shell.say('The paper is full. A draw'); return; }
    if (!mine()) { shell.say(`${nameOf(turn())} is thinking…`); return; }
    shell.say(two() ? `${nameOf(turn())}, it’s your turn` : game.moves.length < 2 ? `Write your ${turn() > 0 ? 'X' : 'O'} into a square` : `Your turn: ${turn() > 0 ? 'X' : 'O'}`);
  }
  function finish() {
    const played = game;
    if (!won) { Sound.drop(); return; }
    const who = -turn();
    const score = tally[game.level] || [0, 0];
    score[(two() ? who > 0 : who === game.you) ? 0 : 1]++;
    tally[game.level] = score;
    save();
    show();
    if (!two() && who !== game.you) { Sound.nope(); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (two()) return;
    shell.setMoves(Math.ceil(game.moves.length / 2));
    setTimeout(() => { if (game === played && won) shell.finish(0, { note: game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : '', say: `You beat the ${rival().name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }); }, 1700);
  }
  function undo() {
    if (!game.moves.length) { if (game.before) { begin(game.before); Sound.drop(); } return; }
    asking = 0;
    if (won) { const who = -turn(); const score = tally[game.level]; if (score) { const i = (two() ? who > 0 : who === game.you) ? 0 : 1; score[i] = Math.max(0, score[i] - 1); } }
    const back = () => { cells[game.moves.pop()] = 0; };
    back();
    if (!two()) while (game.moves.length && turn() !== game.you) back();
    drawn = Math.min(drawn, game.moves.length);
    Sound.drop();
    after();
  }
  function hint() {
    if (!mine() || asking) return;
    if (hinted >= 0) { game.helped++; write(hinted); return; }
    tell('Thinking…');
    ask({ depth: 12, ms: 1200, fours: true }, (result) => { hinted = result.move; show(); tell('Here? Press Hint again to write it'); });
  }

  /* ---------- Paper and pencil ---------- */

  const at = (c) => (wide ? [Math.floor(c / W), W - 1 - (c % W)] : [c % W, Math.floor(c / W)]);
  const size = () => (wide ? [H, W] : [W, H]);
  /** A mark as one writes it by hand, each a little different. */
  function mark(c, who) {
    const [x, y] = at(c);
    const r = (k) => { const v = Math.sin(c * 12.99 + k * 78.23) * 43758.5; return (v - Math.floor(v) - 0.5) * 0.13; };
    const n = (v) => v.toFixed(2);
    if (who > 0) return `<path d="M${n(x + 0.22 + r(1))} ${n(y + 0.22 + r(2))}Q${n(x + 0.52 + r(3))} ${n(y + 0.48 + r(4))} ${n(x + 0.79 + r(5))} ${n(y + 0.8 + r(6))}"/><path d="M${n(x + 0.79 + r(7))} ${n(y + 0.2 + r(8))}Q${n(x + 0.48 + r(9))} ${n(y + 0.52 + r(10))} ${n(x + 0.2 + r(11))} ${n(y + 0.8 + r(12))}"/>`;
    const [a, b] = [0.31 + r(1) * 0.5, 0.32 + r(2) * 0.5];
    const [u, v] = [x + 0.5 + r(3) * 0.5, y + 0.5 + r(4) * 0.5];
    return `<path d="M${n(u + 0.06)} ${n(v - b)}C${n(u - a * 1.25)} ${n(v - b * 1.1)} ${n(u - a * 1.25)} ${n(v + b)} ${n(u)} ${n(v + b)}S${n(u + a * 1.3)} ${n(v - b * 0.9)} ${n(u - 0.06)} ${n(v - b + 0.03)}"/>`;
  }
  const PAD = 0.3;
  function paper() {
    const [w, h] = size();
    const d = Array.from({ length: w + 1 }, (_, i) => `M${i} ${-PAD}V${h + PAD}`).join('') + Array.from({ length: h + 1 }, (_, i) => `M${-PAD} ${i}H${w + PAD}`).join('');
    $('paper').innerHTML = `<svg viewBox="${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD}" aria-hidden="true"><path id="squares" d="${d}"/><path id="edge" d="M0 0H${w}V${h}H0z"/><g id="under"></g><g id="marks"></g><g id="over"></g></svg>`;
    marks = 0;
  }
  let marks = 0;
  function show() {
    const list = game.moves;
    const box = $('marks');
    if (marks > list.length) { box.innerHTML = ''; marks = 0; }
    for (; marks < list.length; marks++) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', `mark ${marks % 2 ? 'o' : 'x'}${marks >= drawn ? ' new' : ''}`);
      g.innerHTML = mark(list[marks], marks % 2 ? -1 : 1);
      box.append(g);
    }
    drawn = list.length;
    let line = '';
    if (won) {
      const [[x, y], [u, v]] = [at(won[0]), at(won[won.length - 1])];
      const d = Math.hypot(u - x, v - y);
      const [a, b] = [((u - x) / d) * 0.45, ((v - y) / d) * 0.45];
      line = `<path id="won" stroke="var(${cells[won[0]] > 0 ? '--x' : '--o'})" d="M${x + 0.5 - a} ${y + 0.5 - b}L${u + 0.5 + a} ${v + 0.5 + b}"/>`;
    }
    $('over').innerHTML = line;
    under();
    const score = tally[game.level] || [0, 0];
    [[$('far'), two() ? -1 : -game.you, 1], [$('near'), two() ? 1 : game.you, 0]].forEach(([el, who, i]) => {
      el.classList.toggle('busy', won ? cells[won[0]] === who : !over() && turn() === who);
      el.innerHTML = `<svg viewBox="0 0 1 1" class="mark ${who > 0 ? 'x' : 'o'}" aria-hidden="true">${sign(who)}</svg><b>${two() ? (who > 0 ? 'First' : 'Second') : nameOf(who)}</b>${strokes(score[i])}`;
      el.setAttribute('aria-label', `${nameOf(who)}: ${score[i]} ${score[i] === 1 ? 'game' : 'games'} won`);
    });
    shell.setMoves(Math.ceil(list.length / 2));
    $('undo').disabled = !list.length && !game.before;
    $('restart').disabled = !list.length;
    $('restart').lastChild.textContent = over() ? 'New game' : 'Restart';
    $('hint').disabled = !mine();
  }
  const sign = (who) => (who > 0 ? '<path d="M.2 .2L.8 .8M.8 .2L.2 .8"/>' : '<path d="M.5 .18A.31 .32 0 1 0 .52 .18"/>');
  /** Games won, counted in fives as on the edge of a notebook. */
  function strokes(n) {
    if (n > 25) return `<small>${n} won</small>`;
    let d = '';
    for (let i = 0; i < n; i++) { const x = 4 + Math.floor(i / 5) * 34; d += i % 5 === 4 ? `M${x - 3} 17L${x + 23} 5` : `M${x + (i % 5) * 6} 3.500l-1 15`; }
    return `<svg class="tally" viewBox="0 0 170 22" preserveAspectRatio="xMinYMid meet" aria-hidden="true"><path d="${d}"/></svg>`;
  }
  /** What lies below the pencil: the last square, the hint, and the cross that shows where the finger is. */
  function under() {
    const [w, h] = size();
    const last = game.moves[game.moves.length - 1];
    const box = (c, more) => { const [x, y] = at(c); return `<rect x="${x + 0.05}" y="${y + 0.05}" width=".9" height=".9" rx=".12" ${more}/>`; };
    let html = last === undefined || won ? '' : box(last, 'id="last"');
    if (hinted >= 0) html += box(hinted, 'id="tip"');
    if (aim >= 0) { const [x, y] = at(aim); html += `<rect x="0" y="${y}" width="${w}" height="1" class="aim"/><rect x="${x}" y="0" width="1" height="${h}" class="aim"/>${cells[aim] ? '' : `<g class="mark ${turn() > 0 ? 'x' : 'o'}" opacity=".45">${mark(aim, turn())}</g>`}`; }
    $('under').innerHTML = html;
  }

  /* ---------- Input: press, slide to the right square, let go ---------- */

  function squareAt(e) {
    const r = $('paper').getBoundingClientRect();
    const [w, h] = size();
    const x = Math.floor(((e.clientX - r.left) / r.width) * (w + 2 * PAD) - PAD);
    const y = Math.floor(((e.clientY - r.top) / r.height) * (h + 2 * PAD) - PAD);
    if (x < 0 || y < 0 || x >= w || y >= h) return -1;
    return wide ? x * W + (W - 1 - y) : y * W + x;
  }
  let finger = null;
  $('paper').addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button || !mine() || asking || shell.dialogOpen()) return; finger = e.pointerId; aim = squareAt(e); under(); });
  window.addEventListener('pointermove', (e) => {
    if (finger !== null ? e.pointerId !== finger : e.pointerType !== 'mouse' || !mine() || asking) return;
    const c = finger !== null || e.target.closest('#paper') ? squareAt(e) : -1;
    if (c !== aim) { aim = c; under(); }
  });
  window.addEventListener('pointerup', (e) => { if (e.pointerId !== finger) return; finger = null; const c = squareAt(e); aim = -1; under(); if (c >= 0) put(c); });
  window.addEventListener('pointercancel', () => { finger = null; aim = -1; under(); });
  function put(c) { if (!mine() || asking) return; if (cells[c]) { Sound.nope(); return; } write(c); }
  $('paper').tabIndex = 0;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      if (cursor < 0) cursor = game.moves.length ? game.moves[game.moves.length - 1] : (H / 2) * W + W / 2;
      const [dx, dy] = wide ? [-way[1], way[0]] : way;
      const [x, y] = [(cursor % W) + dx, Math.floor(cursor / W) + dy];
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      cursor = y * W + x;
      aim = cursor;
      under();
      shell.announce(`${place(cursor)}${cells[cursor] ? (cells[cursor] > 0 ? ', X' : ', O') : ''}`);
    } else if ((key === 'enter' || key === ' ') && cursor >= 0 && aim >= 0 && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); aim = -1; put(cursor); } else if (key === 'u') undo(); else if (key === 'h') hint();
  });
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', () => { if (!game.moves.length) return; Sound.drop(); begin(fresh(game.level, over() ? null : { ...game, before: null })); });
  $('hint').addEventListener('click', hint);

  function layout() {
    const r = $('stage').getBoundingClientRect();
    const [a, b] = [W + 2 * PAD, H + 2 * PAD];
    const up = Math.min(r.width / a, (r.height - 88) / b);
    const lying = Math.min((r.width - 122) / b, r.height / a);
    const turned = lying > up;
    const unit = Math.min(Math.max(up, lying), 46);
    $('stage').classList.toggle('wide', turned);
    $('stage').style.setProperty('--w', `${Math.floor(unit * (turned ? b : a))}px`);
    $('stage').style.setProperty('--h', `${Math.floor(unit * (turned ? a : b))}px`);
    if (turned !== wide) { wide = turned; if (game) { paper(); show(); } }
  }
  const { saved } = shell;
  if (saved && saved.tally) tally = saved.tally;
  shell.applySettings();
  layout();
  begin(saved && saved.moves ? { level: saved.level, you: saved.you, moves: saved.moves, helped: saved.helped, before: saved.before } : fresh(saved ? saved.level : 1));
  new ResizeObserver(layout).observe($('stage'));
  window.Game = { play: (moves, level = 3, score = null) => { if (score) tally[level] = score; begin({ level, you: 1, moves, helped: 0, before: null }); asking = 0; }, state: () => ({ game, won, asking }) };
})();
