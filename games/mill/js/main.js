/* The board of Mill, tapping, and the computer beside the page. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TWO = L.RIVALS.length + 1;

  let game = null; // { level, you, moves, helped, before }
  let line = [];
  let legal = [];
  let end = null;
  let picked = -1; // the man that is to move
  let half = null; // { from, to } while one still has to choose what to take
  let hinted = -1;
  let asking = 0;
  let men = []; // { el, who, p }: p is -1 while in the hand
  let cursor = 0;

  const shell = window.createShell({
    store: 'mill-v1',
    unit: ['move', 'moves'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Won in',
    settings: { second: false },
    onLevel: (n) => begin(fresh(n)),
    onSettings: () => { if (game && !game.moves.length && game.you !== side(game.level)) begin(fresh(game.level)); },
  });
  const { settings } = shell.progress;
  const side = (level) => (settings.second && level !== TWO ? -1 : 1);
  const fresh = (level, before = null) => ({ level, you: side(level), moves: [], helped: 0, before });
  const now = () => line[line.length - 1];
  const two = () => game.level === TWO;
  const mine = () => !end && (two() || now().turn === game.you);
  const rival = () => L.RIVALS[game.level - 1];
  const nameOf = (who) => (two() ? (who > 0 ? 'Light' : 'Dark') : who === game.you ? 'You' : `The ${rival().name.toLowerCase()}`);

  let worker = null;
  const answers = new Map();
  let questions = 0;
  try {
    const text = `const T=(${window.ThinkerText})();const L=(${window.LogicText})(T);onmessage=(e)=>{const{id,state,options}=e.data;postMessage({id,result:L.think(state,options)})}`;
    worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
    worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.result); };
    worker.onerror = () => { worker = null; for (const [id, done] of answers) { answers.delete(id); done(null); } };
  } catch (e) { worker = null; }
  function ask(options, done) {
    const id = ++questions;
    asking = id;
    const state = now();
    const answer = (result) => { if (asking !== id) return; if (!result) { setTimeout(() => { if (asking === id) { asking = 0; done(L.think(state, { ...options, ms: 300 })); } }, 40); return; } asking = 0; done(result); };
    if (worker) { answers.set(id, answer); worker.postMessage({ id, state, options }); } else answer(null);
  }

  function begin(next) {
    game = next;
    asking = 0;
    line = [L.start()];
    for (const m of game.moves) line.push(L.play(now(), m));
    shell.enter(game.level);
    after();
  }
  function after() {
    end = L.end(now());
    legal = end ? [] : L.moves(now());
    picked = hinted = -1;
    half = null;
    show();
    shell.save({ ...game });
    tell();
    if (!mine() && !end) reply();
  }
  function reply() {
    const played = game;
    const from = performance.now();
    const { name, ...how } = rival();
    void name;
    ask(how, (result) => { const id = ++questions; asking = id; setTimeout(() => { if (game === played && asking === id) { asking = 0; move(result.move); } }, Math.max(0, 650 - (performance.now() - from))); });
  }
  function move(m) {
    const who = nameOf(now().turn);
    const took = L.take(m) !== L.NONE;
    game.moves.push(m);
    line.push(L.play(now(), m));
    if (took) Sound.merge(8); else Sound.flip();
    shell.buzz(took ? 20 : 8);
    after();
    shell.announce(`${who}: ${L.from(m) === L.NONE ? 'a new man' : `${place(L.from(m))} to`} ${place(L.to(m))}${took ? `, takes ${place(L.take(m))}` : ''}. ${$('status').textContent}`);
    if (end) finish();
  }
  const place = (p) => { const [x, y] = L.where(p); return `${'abcdefg'[x]}${7 - y}`; };
  function tell(text = '') {
    if (text) { shell.say(text); return; }
    if (end) { shell.say(end.winner ? `${two() ? `${nameOf(end.winner)} wins` : end.winner === game.you ? 'You win' : `${nameOf(end.winner)} wins`}: ${end.why}` : `A draw: ${end.why}`); return; }
    if (!mine()) { shell.say(`${nameOf(now().turn)} is thinking…`); return; }
    const p = now();
    const left = p.hand[p.turn > 0 ? 0 : 1];
    const who = two() ? `${nameOf(p.turn)}: ` : '';
    if (half) shell.say(`${who}A mill! Take one of the ringed men`); else if (left) shell.say(`${who}${two() ? 'put' : 'Put'} a man on a free point`); else shell.say(`${who}${L.men(p, p.turn) === 3 ? (two() ? 'three men may jump anywhere' : 'Three men may jump anywhere') : two() ? 'slide a man along a line' : 'Slide a man along a line'}`);
  }
  function finish() {
    const played = game;
    if (!end.winner) { Sound.drop(); return; }
    if (!two() && end.winner !== game.you) { Sound.nope(); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (two()) return;
    shell.setMoves(Math.ceil(game.moves.length / 2));
    setTimeout(() => { if (game === played && end) shell.finish(0, { note: game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : '', say: `You beat the ${rival().name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }); }, 1500);
  }
  function undo() {
    if (half) { half = null; picked = -1; show(); tell(); return; }
    if (!game.moves.length) { if (game.before) { begin(game.before); Sound.drop(); } return; }
    asking = 0;
    const back = () => { game.moves.pop(); line.pop(); };
    back();
    if (!two()) while (game.moves.length && now().turn !== game.you) back();
    Sound.drop();
    after();
  }
  function hint() {
    if (!mine() || asking) return;
    if (hinted >= 0) { game.helped++; move(hinted); return; }
    tell('Thinking…');
    ask({ depth: 12, ms: 1200 }, (result) => { hinted = result.move; half = null; picked = -1; show(); tell(L.take(hinted) === L.NONE ? 'Press Hint again to play this' : 'A mill! Press Hint again to play this'); });
  }

  /* ---------- Showing ---------- */

  const at = (p) => L.where(p).map((v) => ((v + 0.5) / 7) * 100);
  const lines = [0, 1, 2].map((r) => `<path d="M${r + 0.5} ${r + 0.5}H${6.5 - r}V${6.5 - r}H${r + 0.5}z"/>`).join('') + '<path d="M3.500 .5V2.500M3.500 4.500V6.500M.5 3.500H2.500M4.500 3.500H6.500"/>'
    + Array.from({ length: 24 }, (_, p) => { const [x, y] = L.where(p); return `<circle cx="${x + 0.5}" cy="${y + 0.5}" r=".09" fill="#6b4a22" stroke="none"/>`; }).join('');
  $('board').innerHTML = `<svg viewBox="0 0 7 7" aria-hidden="true">${lines}</svg><div id="men"></div>`;
  const points = Array.from({ length: 24 }, (_, p) => {
    const b = document.createElement('button');
    b.type = 'button';
    [b.style.left, b.style.top] = at(p).map((v) => `${v}%`);
    b.addEventListener('click', () => { cursor = p; tap(p); });
    $('board').append(b);
    return b;
  });
  function show() {
    const p = now();
    const b = p.b.slice();
    if (half) { if (half.from !== L.NONE) b[half.from] = 0; b[half.to] = p.turn; }
    // Men that stay the same slide to their new place.
    const kept = men.filter((m) => b[m.p] === m.who);
    const have = new Set(kept.map((m) => m.p));
    let free = men.filter((m) => !kept.includes(m));
    b.forEach((d, q) => {
      if (!d || have.has(q)) return;
      const twin = free.find((m) => m.who === d);
      if (twin) { free = free.filter((m) => m !== twin); twin.p = q; kept.push(twin); return; }
      const el = document.createElement('i');
      el.className = d > 0 ? 'light' : 'dark';
      [el.style.left, el.style.top] = [d > 0 ? '20%' : '80%', '108%'];
      $('men').append(el);
      el.getBoundingClientRect();
      kept.push({ el, who: d, p: q });
    });
    for (const m of free) { m.el.classList.add('gone'); setTimeout(() => m.el.remove(), 260); }
    men = kept;
    const last = game.moves.length ? L.to(game.moves[game.moves.length - 1]) : -1;
    for (const m of men) { [m.el.style.left, m.el.style.top] = at(m.p).map((v) => `${v}%`); m.el.classList.toggle('last', m.p === last && !half); m.el.classList.toggle('mill', L.inMill(b, m.p)); }
    const can = mine() && !asking ? legal : [];
    const goals = new Set(half ? can.filter((m) => L.from(m) === half.from && L.to(m) === half.to).map((m) => L.take(m)) : p.hand[p.turn > 0 ? 0 : 1] ? can.map((m) => L.to(m)) : picked >= 0 ? can.filter((m) => L.from(m) === picked).map((m) => L.to(m)) : []);
    points.forEach((el, q) => {
      el.className = `${goals.has(q) ? (half ? 'take' : 'to') : ''}${picked === q ? ' picked' : ''}${hinted >= 0 && [L.from(hinted), L.to(hinted), L.take(hinted)].includes(q) ? ' hint' : ''}`;
      el.tabIndex = q === cursor ? 0 : -1;
      el.setAttribute('aria-label', `${place(q)}${b[q] ? (b[q] > 0 ? ', light' : ', dark') : ''}${goals.has(q) ? ', possible' : ''}`);
    });
    [[$('far'), two() ? -1 : -game.you], [$('near'), two() ? 1 : game.you]].forEach(([el, who]) => {
      const hand = p.hand[who > 0 ? 0 : 1] - (half && half.from === L.NONE && p.turn === who ? 1 : 0);
      el.classList.toggle('busy', end ? end.winner === who : p.turn === who);
      el.innerHTML = `<b>${nameOf(who)}</b><span>${'<i></i>'.repeat(hand)}</span><small>${L.men(p, who)} men</small>`;
      el.classList.toggle('dark', who < 0);
    });
    shell.setMoves(Math.ceil(game.moves.length / 2));
    $('undo').disabled = !game.moves.length && !game.before && !half;
    $('restart').disabled = !game.moves.length;
    $('hint').disabled = !mine();
  }

  /* ---------- Input ---------- */

  function tap(q) {
    if (!mine() || asking) return;
    hinted = -1;
    const p = now();
    if (half) {
      const m = legal.find((k) => L.from(k) === half.from && L.to(k) === half.to && L.take(k) === q);
      if (m === undefined) { Sound.nope(); tell(p.b[q] === -p.turn ? 'Men in a mill are safe' : ''); return; }
      move(m);
      return;
    }
    const placing = p.hand[p.turn > 0 ? 0 : 1] > 0;
    if (!placing && p.b[q] === p.turn) { picked = picked === q ? -1 : q; Sound.tick(); if (picked >= 0 && !legal.some((m) => L.from(m) === q)) { Sound.nope(); picked = -1; tell('This one can’t move now'); } else tell(); show(); return; }
    const found = legal.filter((m) => L.from(m) === (placing ? L.NONE : picked) && L.to(m) === q);
    if (!found.length) { if (placing || picked >= 0) Sound.nope(); picked = -1; show(); tell(); return; }
    if (found.length === 1) { move(found[0]); return; }
    half = { from: L.from(found[0]), to: q };
    picked = -1;
    Sound.merge(6);
    show();
    tell();
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      const [x, y] = L.where(cursor);
      const next = points.map((_, q) => { const [a, b] = L.where(q); const along = (a - x) * way[0] + (b - y) * way[1]; return { q, along, cost: along + 3 * Math.abs(way[0] ? b - y : a - x) }; }).filter((o) => o.along > 0).sort((a, b) => a.cost - b.cost)[0];
      if (!next) return;
      points[cursor].tabIndex = -1;
      cursor = next.q;
      points[cursor].tabIndex = 0;
      points[cursor].focus({ preventScroll: true });
    } else if (key === 'u') undo(); else if (key === 'h') hint();
  });
  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', () => { if (!game.moves.length) return; Sound.drop(); begin(fresh(game.level, { ...game, before: null })); });
  $('hint').addEventListener('click', hint);
  function layout() { const r = $('stage').getBoundingClientRect(); const wide = r.width > r.height * 1.2; $('stage').classList.toggle('wide', wide); $('stage').style.setProperty('--size', `${Math.floor(Math.min(r.width - (wide ? 118 : 0), r.height - (wide ? 0 : 124), 640))}px`); }
  const { saved } = shell;
  shell.applySettings();
  begin(saved && saved.moves ? saved : fresh(saved ? saved.level : 1));
  layout();
  new ResizeObserver(layout).observe($('stage'));
  window.Game = { play: (moves, level = 3) => { begin({ level, you: 1, moves, helped: 0, before: null }); asking = 0; } };
})();
