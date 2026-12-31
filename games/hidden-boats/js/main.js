/* The two ponds. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const { N } = L;
  const HULLS = ['#e23b3f', '#2b7fc0', '#f0a90c', '#57a546', '#a35cec', '#e8622e'];

  let game = null; // { level, ponds: [yours, the other one's], turn, throws, laying, started, helped }
  let held = null; // the boat one is carrying: { i, down, x, y in cells, dx, dy, moved }
  let chosen = 0; // the boat the arrow keys move
  let token = 0;
  let hinted = -1;
  let cursor = Math.floor((N * N) / 2);
  let busy = false;

  const shell = window.createShell({
    store: 'hidden-boats-v1',
    unit: ['throw', 'throws'],
    names: L.RIVALS.map((r) => r.name),
    done: 'All found with',
    onLevel: (n) => begin(fresh(n)),
  });
  let lastLay = null; // where one put the boats the last time
  const fresh = (level) => ({ level, ponds: [L.pond(lastLay ? lastLay.map((b) => ({ ...b })) : L.ashore()), L.pond(L.scatter())], turn: 0, throws: 0, laying: true, started: false, helped: 0 });
  const rival = () => L.RIVALS[game.level - 1];
  const name = () => `The ${rival().name.toLowerCase()}`;
  const over = () => game.ponds.some(L.done);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const save = () => shell.save({ ...game, lastLay });

  /* ---------- Drawing ---------- */

  function boat(b, i, cls = '', [x, y] = [b.at % N, Math.floor(b.at / N)]) {
    const n = b.long;
    const seats = Array.from({ length: n - 1 }, (_, k) => `<path d="M${k + 1} .2V.8" stroke="rgba(60,25,5,.4)" stroke-width=".07"/>`).join('');
    const mast = n > 2 ? `<circle cx="${n / 2}" cy=".5" r=".1" fill="#6b4326"/><path d="M${n / 2} .5L${n / 2 - 0.55} .16Q${n / 2 - 0.1} .1 ${n / 2 + 0.5} .3z" fill="#fffaf0" stroke="rgba(60,25,5,.25)" stroke-width=".03"/>` : '';
    return `<g class="boat ${cls}" transform="translate(${x} ${y})${b.down ? ' translate(1 0) rotate(90)' : ''}"><path d="M.12 .5Q.1 .12 .5 .12H${n - 0.75}Q${n - 0.3} .16 ${n - 0.08} .5Q${n - 0.3} .84 ${n - 0.75} .88H.5Q.1 .88 .12 .5z" fill="${HULLS[i % HULLS.length]}"/><path d="M.27 .5Q.27 .25 .52 .25H${n - 0.8}Q${n - 0.45} .28 ${n - 0.3} .5Q${n - 0.45} .72 ${n - 0.8} .75H.52Q.27 .75 .27 .5z" fill="#d9a45a"/>${seats}${mast}</g>`;
  }
  function draw(p, mine) {
    const grid = Array.from({ length: N - 1 }, (_, i) => `M${i + 1} 0V${N}M0 ${i + 1}H${N}`).join('');
    const boats = p.boats.map((b, i) => (mine || L.isFound(p, b) || over() ? boat(b, i, L.isFound(p, b) ? 'found' : mine ? '' : 'missed') : '')).join('');
    const marks = p.thrown.map((t, c) => {
      const [x, y] = [(c % N) + 0.5, Math.floor(c / N) + 0.5];
      if (t === 1) return `<g class="water"><circle cx="${x}" cy="${y}" r=".2"/><circle cx="${x}" cy="${y}" r=".07" class="dot"/></g>`;
      return t === 2 ? `<path class="hit" d="M${x} ${y - 0.27}l.08.18.19.03-.14.13.04.19-.17-.1-.17.1.04-.19-.14-.13.19-.03z"/>` : '';
    }).join('');
    return `<svg viewBox="0 0 ${N} ${N}" aria-hidden="true"><path class="grid" d="${grid}"/>${boats}${marks}</svg>`;
  }
  const fleet = (p) => p.boats.map((b, i) => `<i class="${L.isFound(p, b) ? 'gone' : ''}" style="--n:${b.long};--c:${HULLS[i]}"></i>`).join('');

  function build() {
    $('sea').innerHTML = '<div class="picture"></div>';
    for (let c = 0; c < N * N; c++) { const b = document.createElement('button'); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', () => { cursor = c; toss(c); }); $('sea').append(b); }
  }
  /** The pond while one lays out the boats, and the shore where the others wait. */
  function showLaying() {
    const { boats } = game.ponds[0];
    const grid = Array.from({ length: N - 1 }, (_, i) => `M${i + 1} 0V${N}M0 ${i + 1}H${N}`).join('');
    let mark = '';
    let flying = '';
    if (held && held.moved) {
      const at = spot();
      if (at >= 0) mark = L.cellsOf(at, boats[held.i].long, held.down).map((c) => `<rect x="${(c % N) + 0.06}" y="${Math.floor(c / N) + 0.06}" width=".88" height=".88" rx=".2" class="goal"/>`).join('');
      flying = boat({ ...boats[held.i], down: held.down }, held.i, 'held', [held.x - held.dx, held.y - held.dy]);
    }
    const lying = boats.map((b, i) => (b.at >= 0 && !(held && held.moved && held.i === i) ? boat(b, i, i === chosen && keys ? 'chosen' : '') : '')).join('');
    $('own').innerHTML = `<svg viewBox="0 0 ${N} ${N}" aria-hidden="true"><path class="grid" d="${grid}"/>${mark}${lying}${flying}</svg>`;
    $('shore').innerHTML = boats.map((b, i) => `<button type="button" data-i="${i}" tabindex="-1" style="--n:${b.long}" class="${b.at >= 0 || (held && held.moved && held.i === i) ? 'away' : ''}" aria-label="Boat of ${b.long}"><svg viewBox="0 0 ${b.long} 1" aria-hidden="true">${boat({ ...b, down: false }, i, '', [0, 0])}</svg></button>`).join('');
    const ready = L.ready(boats);
    $('shore').classList.toggle('empty', ready && !held);
    $('start').disabled = !ready;
    $('near').innerHTML = '<b>Your pond</b>';
  }
  function show() {
    $('stage').classList.toggle('laying', !!game.laying);
    $('hint').disabled = over() || game.turn === 1 || !!game.laying;
    $('restart').disabled = !game.started;
    shell.setMoves(game.throws);
    if (game.laying) { showLaying(); return; }
    const [mine, theirs] = game.ponds;
    $('sea').firstElementChild.innerHTML = draw(theirs, false);
    $('own').innerHTML = draw(mine, true);
    $('far').innerHTML = `<b>${name()}’s boats</b><span>${fleet(theirs)}</span>`;
    $('near').innerHTML = `<b>Yours</b><span>${fleet(mine)}</span>`;
    [...$('sea').querySelectorAll('button')].forEach((b, c) => { const t = theirs.thrown[c]; b.tabIndex = c === cursor ? 0 : -1; b.className = hinted === c ? 'hint' : ''; b.disabled = !!t; b.setAttribute('aria-label', `${'abcdefghi'[c % N]}${Math.floor(c / N) + 1}${t ? (t === 2 ? ', boat' : ', water') : ''}`); });
    $('sea').classList.toggle('wait', game.turn === 1 || over());
  }

  /* ---------- Laying out the boats ---------- */

  let keys = false; // the chosen boat is only marked for those who use the keyboard
  /** Where the carried boat would go down: a free place not too far from it. */
  function spot() {
    const { boats } = game.ponds[0];
    const { long } = boats[held.i];
    const [w, h] = held.down ? [1, long] : [long, 1];
    const [x, y] = [held.x - held.dx, held.y - held.dy];
    if (x < -1.2 || y < -1.2 || x + w > N + 1.2 || y + h > N + 1.2) return -1;
    return L.nearest(boats, held.i, Math.max(0, Math.min(N - h, Math.round(y))) * N + Math.max(0, Math.min(N - w, Math.round(x))), held.down, 1.6);
  }
  const inPond = (e) => { const r = $('own').getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * N, ((e.clientY - r.top) / r.height) * N]; };
  function lift(e) {
    if (!game.laying || held || shell.dialogOpen()) return;
    const { boats } = game.ponds[0];
    const [x, y] = inPond(e);
    const button = e.target.closest('#shore button');
    const c = x >= 0 && y >= 0 && x < N && y < N ? Math.floor(y) * N + Math.floor(x) : -1;
    const i = button ? +button.dataset.i : boats.findIndex((b) => b.cells.includes(c));
    if (i < 0 || (button && boats[i].at >= 0)) return;
    e.preventDefault();
    const b = boats[i];
    held = { id: e.pointerId, i, down: button ? false : b.down, x, y, dx: button ? b.long / 2 : x - (b.at % N), dy: button ? 0.5 : y - Math.floor(b.at / N), fromX: x, fromY: y, moved: false, button: !!button };
    chosen = i;
    keys = false;
  }
  function carry(e) {
    if (!held || e.pointerId !== held.id) return;
    [held.x, held.y] = inPond(e);
    if (!held.moved && Math.hypot(held.x - held.fromX, held.y - held.fromY) > 0.3) { held.moved = true; Sound.tick(); }
    if (held.moved) showLaying();
  }
  function letGo(e) {
    if (!held || e.pointerId !== held.id) return;
    const { boats } = game.ponds[0];
    const { i, moved, down, button } = held;
    const outside = held.x < -0.3 || held.y < -0.3 || held.x > N + 0.3 || held.y > N + 0.3;
    const at = moved && e.type === 'pointerup' ? spot() : -1;
    held = null;
    if (moved) { if (at >= 0) put(i, at, down); else { if (e.type === 'pointerup' && outside && boats[i].at >= 0) L.lay(boats, i, -1, false); Sound.drop(); } } else if (button) put(i, L.nearest(boats, i, 0, false), false); else turn(i);
    save();
    show();
    tell();
  }
  function put(i, at, down) { if (at < 0) { Sound.nope(); return false; } L.lay(game.ponds[0].boats, i, at, down); Sound.cork(); shell.buzz(8); return true; }
  function turn(i) {
    const { boats } = game.ponds[0];
    const b = boats[i];
    if (b.at < 0) return;
    const half = Math.floor((b.long - 1) / 2);
    const [x, y] = [(b.at % N) + (b.down ? -half : half), Math.floor(b.at / N) + (b.down ? half : -half)];
    const [w, h] = b.down ? [b.long, 1] : [1, b.long];
    put(i, L.nearest(boats, i, Math.max(0, Math.min(N - h, y)) * N + Math.max(0, Math.min(N - w, x)), !b.down), !b.down);
  }
  function start() {
    if (!game.laying || !L.ready(game.ponds[0].boats)) return;
    lastLay = game.ponds[0].boats.map((b) => ({ ...b }));
    game.laying = false;
    Sound.whoosh();
    layout();
    save();
    show();
    tell();
  }
  $('stage').addEventListener('pointerdown', lift);
  window.addEventListener('pointermove', carry);
  window.addEventListener('pointerup', letGo);
  window.addEventListener('pointercancel', letGo);
  $('mix').addEventListener('click', () => { if (!game.laying) return; game.ponds[0] = L.pond(L.scatter()); Sound.whoosh(); save(); show(); tell(); });
  $('start').addEventListener('click', start);

  /* ---------- Playing ---------- */

  function begin(next) {
    token++;
    game = next;
    busy = false;
    hinted = -1;
    shell.enter(game.level);
    build();
    layout();
    show();
    save();
    tell();
    if (game.turn === 1 && !over()) rivals();
  }
  function tell(text) {
    if (text) { shell.say(text); return; }
    if (over()) return;
    if (game.laying) { shell.say(L.ready(game.ponds[0].boats) ? 'Drag a boat, tap it to turn it, or start' : 'Drag your boats into the pond'); return; }
    shell.say(game.turn ? `${name()} is throwing…` : 'Throw a pebble into the big pond');
  }
  function splash(el, c, what) {
    const s = document.createElement('div');
    s.className = `splash ${what}`;
    s.style.left = `${(((c % N) + 0.5) / N) * 100}%`;
    s.style.top = `${((Math.floor(c / N) + 0.5) / N) * 100}%`;
    el.append(s);
    setTimeout(() => s.remove(), 700);
  }
  async function toss(c) {
    if (busy || over() || game.turn || game.laying) return;
    const p = game.ponds[1];
    hinted = -1;
    const what = L.toss(p, c);
    if (!what) return;
    game.started = true;
    game.throws++;
    const mine = token;
    react(what, 0);
    show();
    splash($('sea'), c, what);
    save();
    if (over()) { finish(); return; }
    if (what !== 'water') { tell(what === 'found' ? 'You found a whole boat! Throw again' : 'A boat! Throw again'); return; }
    tell('Only water');
    busy = true;
    await wait(750);
    if (mine !== token) return;
    busy = false;
    game.turn = 1;
    rivals();
  }
  async function rivals() {
    const mine = token;
    show();
    tell();
    for (;;) {
      await wait(820);
      if (mine !== token) return;
      const p = game.ponds[0];
      const c = L.think(p, rival().skill);
      const what = L.toss(p, c);
      react(what, 1);
      show();
      splash($('own'), c, what);
      save();
      if (over()) { finish(); return; }
      if (what === 'water') break;
      tell(what === 'found' ? `${name()} found a whole boat` : `${name()} hit something`);
    }
    game.turn = 0;
    save();
    show();
    tell();
  }
  function react(what, who) {
    if (what === 'water') { Sound.pop(2); shell.buzz(6); } else { Sound.merge(what === 'found' ? 9 : 5); shell.buzz(what === 'found' ? [15, 30, 15] : 18); }
    shell.announce(`${who ? name() : 'You'}: ${{ water: 'water', hit: 'a boat', found: 'a whole boat' }[what]}`);
  }
  function finish() {
    const won = L.done(game.ponds[1]);
    const mine = game;
    show();
    if (!won) { Sound.drop(); shell.say(`${name()} found all your boats. Try again?`); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    setTimeout(() => { if (game === mine) shell.finish(0, { note: game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : '', say: `${name()} had ${game.ponds[0].boats.filter((b) => !L.isFound(game.ponds[0], b)).length} of yours still to find.` }); }, 1100);
  }
  function hint() {
    if (busy || over() || game.turn || game.laying) return;
    if (hinted >= 0) { game.helped++; toss(hinted); return; }
    hinted = L.think(game.ponds[1], 3);
    show();
    tell('The best chance is there. Press Hint again to throw');
  }
  $('hint').addEventListener('click', hint);
  $('restart').addEventListener('click', () => { Sound.drop(); begin(fresh(game.level)); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (game.laying) {
      const { boats } = game.ponds[0];
      if (way) { e.preventDefault(); keys = true; const b = boats[chosen]; if (b.at < 0) put(chosen, L.nearest(boats, chosen, 0, false), false); else { const [x, y] = [(b.at % N) + way[0], Math.floor(b.at / N) + way[1]]; for (let k = 0; ; k++) { const [u, v] = [x + way[0] * k, y + way[1] * k]; if (u < 0 || v < 0 || u >= N || v >= N || !L.fits(v * N + u, b.long, b.down)) { Sound.nope(); break; } if (L.nearest(boats, chosen, v * N + u, b.down, 0.5) >= 0) { put(chosen, v * N + u, b.down); break; } } } save(); show(); tell(); } else if (key === 't') { keys = true; turn(chosen); save(); show(); } else if (key === 'n') { keys = true; chosen = (chosen + 1) % boats.length; show(); } else if (key === 'enter' && document.activeElement.tagName !== 'BUTTON') start();
      return;
    }
    if (way) { e.preventDefault(); const [x, y] = [(cursor % N) + way[0], Math.floor(cursor / N) + way[1]]; if (x < 0 || y < 0 || x >= N || y >= N) return; cursor = y * N + x; const b = $('sea').querySelectorAll('button')[cursor]; b.disabled = false; b.focus({ preventScroll: true }); } else if (key === 'h') hint();
  });
  function layout() {
    const r = $('stage').getBoundingClientRect();
    const wide = r.width > r.height * 1.1;
    $('stage').classList.toggle('wide', wide);
    if (game && game.laying) { $('stage').style.setProperty('--own', `${Math.floor(wide ? Math.min(r.height - 44, r.width - 186) : Math.min(r.width, r.height - (r.height < 480 ? 182 : 230), 560))}px`); return; }
    const big = wide ? Math.min(r.height - 44, r.width * 0.58) : Math.min(r.width, (r.height - 108) * 0.64);
    $('stage').style.setProperty('--big', `${Math.floor(big)}px`);
    $('stage').style.setProperty('--own', `${Math.floor(wide ? Math.min(r.height - 94, r.width - big - 16) : Math.min(big, r.height - big - 104))}px`);
  }
  new ResizeObserver(layout).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  if (saved && saved.lastLay) lastLay = saved.lastLay;
  begin(saved && saved.ponds && !saved.ponds.some(L.done) ? saved : fresh(saved ? saved.level : 1));
  window.Game = { load: begin };
})();
