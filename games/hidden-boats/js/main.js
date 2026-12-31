/* The two ponds. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const { N } = L;
  const HULLS = ['#e23b3f', '#2b7fc0', '#f0a90c', '#57a546', '#a35cec', '#e8622e'];

  let game = null; // { level, ponds: [yours, the other one's], turn, throws, started, helped }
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
  const fresh = (level) => ({ level, ponds: [L.pond(L.scatter()), L.pond(L.scatter())], turn: 0, throws: 0, started: false, helped: 0 });
  const rival = () => L.RIVALS[game.level - 1];
  const name = () => `The ${rival().name.toLowerCase()}`;
  const over = () => game.ponds.some(L.done);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const save = () => shell.save({ ...game });

  /* ---------- Drawing ---------- */

  function boat(b, i, cls = '') {
    const [x, y] = [b.at % N, Math.floor(b.at / N)];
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
  function show() {
    const [mine, theirs] = game.ponds;
    $('sea').firstElementChild.innerHTML = draw(theirs, false);
    $('own').innerHTML = draw(mine, true);
    $('far').innerHTML = `<b>${name()}’s boats</b><span>${fleet(theirs)}</span>`;
    $('near').innerHTML = `<b>Yours</b><span>${fleet(mine)}</span>`;
    [...$('sea').querySelectorAll('button')].forEach((b, c) => { const t = theirs.thrown[c]; b.tabIndex = c === cursor ? 0 : -1; b.className = hinted === c ? 'hint' : ''; b.disabled = !!t; b.setAttribute('aria-label', `${'abcdefghi'[c % N]}${Math.floor(c / N) + 1}${t ? (t === 2 ? ', boat' : ', water') : ''}`); });
    $('sea').classList.toggle('wait', game.turn === 1 || over());
    $('mix').hidden = game.started;
    shell.setMoves(game.throws);
    $('restart').disabled = !game.started;
    $('hint').disabled = over() || game.turn === 1;
  }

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
    shell.say(game.turn ? `${name()} is throwing…` : game.started ? 'Throw a pebble into the big pond' : 'Tap the big pond, or Mix your boats first');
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
    if (busy || over() || game.turn) return;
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
    if (busy || over() || game.turn) return;
    if (hinted >= 0) { game.helped++; toss(hinted); return; }
    hinted = L.think(game.ponds[1], 3);
    show();
    tell('The best chance is there. Press Hint again to throw');
  }
  $('mix').addEventListener('click', () => { if (game.started) return; game.ponds[0] = L.pond(L.scatter()); Sound.whoosh(); save(); show(); });
  $('hint').addEventListener('click', hint);
  $('restart').addEventListener('click', () => { Sound.drop(); begin(fresh(game.level)); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) { e.preventDefault(); const [x, y] = [(cursor % N) + way[0], Math.floor(cursor / N) + way[1]]; if (x < 0 || y < 0 || x >= N || y >= N) return; cursor = y * N + x; const b = $('sea').querySelectorAll('button')[cursor]; b.disabled = false; b.focus({ preventScroll: true }); } else if (key === 'h') hint();
  });
  function layout() {
    const r = $('stage').getBoundingClientRect();
    const wide = r.width > r.height * 1.1;
    $('stage').classList.toggle('wide', wide);
    const big = wide ? Math.min(r.height - 44, r.width * 0.58) : Math.min(r.width, (r.height - 108) * 0.64);
    $('stage').style.setProperty('--big', `${Math.floor(big)}px`);
    $('stage').style.setProperty('--own', `${Math.floor(wide ? Math.min(r.height - 94, r.width - big - 16) : Math.min(big, r.height - big - 104))}px`);
  }
  new ResizeObserver(layout).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  begin(saved && saved.ponds && !saved.ponds.some(L.done) ? saved : fresh(saved ? saved.level : 1));
  window.Game = { load: begin };
})();
