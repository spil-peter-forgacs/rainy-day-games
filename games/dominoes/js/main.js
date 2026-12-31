/* The line of tiles, both hands and who sits across. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const F = window.Family;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const WHO = ['rabbit', 'mouse', 'hedgehog', 'eagle'];
  const SKILL = { rabbit: { games: 0, slip: 0.4 }, mouse: { games: 12, bold: 0.5 }, hedgehog: { games: 60 }, eagle: { games: 240 } };
  const TWO = 5;
  const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

  let game = null; // { level, state, first, points, rounds, helped, before }
  let token = 0;
  let picked = -1;
  let hinted = null;
  let shown = -1; // for two players: whose tiles may be seen
  let quiet = 0;

  const shell = window.createShell({
    store: 'dominoes-v1',
    unit: ['round', 'rounds'],
    names: WHO.map((w) => F.NAMES[w]).concat('Two players'),
    done: 'You win in',
    onLevel: (n) => begin(fresh(n)),
  });
  const two = () => game.level === TWO;
  const who = () => WHO[game.level - 1];
  const nameOf = (p) => (two() ? `Player ${p + 1}` : p ? F.SHORT[who()] : 'You');
  const fresh = (level, before = null) => ({ level, state: L.deal(), first: -1, points: [0, 0], rounds: 0, helped: 0, before });
  const save = () => shell.save({ ...game, before: null });
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  let worker = null;
  let questions = 0;
  const answers = new Map();
  try {
    const text = `const G=(${window.LogicText})();const decide=(${window.CardMindText})();onmessage=(e)=>{const{id,view,seat,how}=e.data;postMessage({id,move:decide(G,view,seat,how)})}`;
    worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
    worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.move); };
    worker.onerror = () => { worker = null; for (const [id, done] of answers) { answers.delete(id); done(null); } };
  } catch (e) { worker = null; }
  function think(seat, how) {
    const view = L.view(game.state, seat);
    const self = () => window.CardMind(L, view, seat, { ...how, ms: 250 });
    if (!worker) return Promise.resolve(self());
    return new Promise((done) => { const id = ++questions; answers.set(id, (m) => done(m === null ? self() : m)); worker.postMessage({ id, view, seat, how }); });
  }

  /* ---------- Showing ---------- */

  const side = (n) => `<span class="end">${Array.from({ length: 9 }, (_, i) => `<i${PIPS[n].includes(i) ? ' class="on"' : ''}></i>`).join('')}</span>`;
  const face = (a, b) => `${side(a)}${side(b)}`;
  function feel(mood, ms) { if (two()) return; const el = $('rival').querySelector('.person'); el.dataset.mood = mood; clearTimeout(quiet); if (ms) quiet = setTimeout(() => { el.dataset.mood = who() === 'hedgehog' ? 'sleep' : 'idle'; }, ms); }
  let hush = 0;
  function speak(what, chance = 1) { if (two() || Math.random() > chance) return; const b = $('bubble'); b.textContent = F.WORDS[who()][what] ? F.talk(who(), what) : what; b.hidden = false; clearTimeout(hush); hush = setTimeout(() => { b.hidden = true; }, 2200); Sound.plink({ rabbit: 620, hedgehog: 190, eagle: 300, mouse: 1050 }[who()], 0.07); }

  function show() {
    const s = game.state;
    const box = $('line').getBoundingClientRect();
    // The line is made as large as fits: a wider one gets smaller tiles.
    let best = null;
    for (const wide of [8, 10, 12, 14, 16, 18, 20, 24]) {
      const list = L.lay(s.line, game.first, wide);
      const xs = list.flatMap((t) => [t.x - t.w / 2, t.x + t.w / 2]);
      const ys = list.flatMap((t) => [t.y - t.h / 2, t.y + t.h / 2]);
      const [x0, x1, y0, y1] = list.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [-1, 1, -1, 1];
      const u = Math.min((box.width - 16) / Math.max(4, x1 - x0 + 2.4), (box.height - 16) / Math.max(4, y1 - y0 + 0.6), 40);
      if (!best || u > best.u + 0.01) best = { u, list, mx: (x0 + x1) / 2, my: (y0 + y1) / 2, wide };
    }
    const { u, list, mx, my } = best;
    const px = (t) => [box.width / 2 + (t.x - mx) * u, box.height / 2 + (t.y - my) * u];
    const old = new Map([...$('line').querySelectorAll('.tile')].map((el) => [+el.dataset.t, el]));
    list.forEach((t) => {
      let el = old.get(t.t);
      if (!el) { el = document.createElement('div'); el.dataset.t = t.t; el.className = 'tile fresh'; $('line').append(el); }
      old.delete(t.t);
      el.innerHTML = face(t.a, t.b);
      const [x, y] = px(t);
      const across = t.a === t.b;
      const turn = across ? (t.h > t.w ? 0 : 90) : t.turn === undefined ? -90 : t.turn - 90;
      el.style.setProperty('--u', `${u}px`);
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg)`;
      if (el.classList.contains('fresh')) { el.getBoundingClientRect(); el.classList.remove('fresh'); el.classList.add('new'); setTimeout(() => el.classList.remove('new'), 300); }
    });
    for (const el of old.values()) el.remove();
    // Where a tile may go.
    $('line').querySelectorAll('.goal').forEach((el) => el.remove());
    const can = L.turn(s) >= 0 ? L.moves(s) : [];
    const marks = picked >= 0 ? can.filter((m) => m >> 1 === picked) : hinted !== null && hinted >= 0 ? [hinted] : [];
    if (list.length) for (const m of marks) {
      const end = m % 2 ? list[list.length - 1] : list[0];
      const inner = list.length > 1 ? (m % 2 ? list[list.length - 2] : list[1]) : null;
      let [dx, dy] = inner ? [Math.sign(Math.round((end.x - inner.x) * 2) / 2), Math.sign(Math.round((end.y - inner.y) * 2) / 2)] : [m % 2 ? 1 : -1, 0];
      if (dx && dy) { if (end.w > end.h || end.a === end.b) dy = 0; else dx = 0; }
      const [x, y] = px({ x: end.x + dx * (end.w / 2 + 0.75), y: end.y + dy * (end.h / 2 + 0.75) });
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `goal${hinted === m ? ' hint' : ''}`;
      b.setAttribute('aria-label', `Put it at the ${m % 2 ? 'right' : 'left'} end`);
      b.style.transform = `translate(${Math.max(24, Math.min(box.width - 24, x))}px, ${Math.max(24, Math.min(box.height - 24, y))}px) translate(-50%, -50%)`;
      b.addEventListener('click', () => play(m));
      $('line').append(b);
    }
    const me = two() ? s.turn : 0;
    const open = !two() || shown === me || s.phase === 'done';
    $('hand').replaceChildren(...(s.hands[me] || []).map((t) => {
      const b = document.createElement('button');
      const [a, c] = L.TILES[t];
      const ok = s.turn === me && s.phase !== 'done' && can.some((m) => m >> 1 === t && m >= 0);
      b.type = 'button';
      b.className = `tile${open ? '' : ' back'}${ok || s.turn !== me ? '' : ' dim'}${picked === t ? ' picked' : ''}${hinted !== null && hinted >> 1 === t && hinted >= 0 ? ' hint' : ''}`;
      b.innerHTML = open ? face(a, c) : '';
      b.setAttribute('aria-label', open ? `${a} and ${c}${ok ? '' : ', does not fit'}` : 'Tile');
      b.addEventListener('click', () => tap(t));
      return b;
    }));
    const n = s.hands[me].length;
    const rows = n > 14 ? 3 : n > 7 ? 2 : 1;
    $('hand').style.setProperty('--u', `${Math.min(44, ($('hand').clientWidth - 8) / Math.ceil(n / rows) - 6, 88 / rows / 1.15)}px`);
    $('far').innerHTML = `<b>${nameOf(1 - me)}</b><span>${'<i></i>'.repeat(s.hands[1 - me].length)}</span><strong>${game.points[1 - me]}</strong>`;
    $('near').innerHTML = `<b>${nameOf(me)}</b><strong>${game.points[me]}</strong>`;
    $('far').classList.toggle('busy', s.turn === 1 - me && s.phase !== 'done');
    $('near').classList.toggle('busy', s.turn === me && s.phase !== 'done');
    const must = s.turn === me && s.phase !== 'done' && can[0] === L.DRAW && open;
    $('stock').hidden = s.phase === 'done';
    $('stock').innerHTML = s.stock.length ? `<span class="tile back"></span>Draw<small>${s.stock.length} left</small>` : `Pass<small>no tiles left</small>`;
    $('stock').disabled = !must;
    $('stock').classList.toggle('hint', hinted === L.DRAW);
    shell.setMoves(game.rounds);
    $('hint').disabled = s.phase === 'done' || s.turn !== me;
    $('restart').disabled = !s.line.length && !game.rounds;
    $('undo').disabled = !game.before;
  }
  function tell() {
    const s = game.state;
    if (s.phase === 'done') return;
    if (two() && shown !== s.turn) { shell.say(`Give the phone to player ${s.turn + 1}, then tap the tiles`); return; }
    if (!two() && s.turn) { shell.say(`${nameOf(1)} is thinking…`); return; }
    const can = L.moves(s);
    shell.say(can[0] === L.DRAW ? (s.stock.length ? 'Nothing fits. Draw a tile' : 'Nothing fits. Pass') : s.line.length ? 'Your turn' : 'You begin. Lay any tile');
  }

  /* ---------- Playing ---------- */

  function begin(next) {
    token++;
    game = next;
    picked = -1;
    hinted = null;
    shown = -1;
    shell.enter(game.level);
    $('report').hidden = true;
    $('rival').hidden = two();
    $('bubble').hidden = true;
    if (!two()) { $('rival').innerHTML = F.picture(who()); feel(who() === 'hedgehog' ? 'sleep' : 'idle'); $('rival').querySelector('.person').onclick = () => { feel('happy', 900); speak('tap'); }; }
    run();
  }
  async function run() {
    const mine = ++token;
    show();
    save();
    tell();
    const s = game.state;
    if (s.phase === 'done') { over(mine); return; }
    if (two() || s.turn === 0) return;
    feel('think');
    speak('come', 0.12);
    const from = performance.now();
    const m = L.moves(s)[0] === L.DRAW ? L.DRAW : await think(1, SKILL[who()]);
    await wait(Math.max(0, (m === L.DRAW ? 520 : 850) - (performance.now() - from)));
    if (mine !== token) return;
    act(m);
  }
  function act(m) {
    const s = game.state;
    const seat = s.turn;
    if (m !== L.DRAW && !s.line.length) game.first = m >> 1;
    const was = s.hands[seat].length;
    L.go(s, m);
    picked = -1;
    hinted = null;
    if (m === L.DRAW) { if (s.hands[seat].length > was) { Sound.whoosh(); if (seat && !two()) { feel('sad', 900); speak(['Hmm, nothing fits', 'I must draw', 'Another one…'][Math.floor(Math.random() * 3)], 0.4); } } else { Sound.nope(); shell.announce(`${nameOf(seat)} can’t go on`); if (seat) speak('Pass'); } } else {
      Sound.flip();
      Sound.plink(200 + L.pips(m >> 1) * 22, 0.06);
      shell.buzz(10);
      if (seat && !two()) feel('happy', 700);
      const [a, b] = L.TILES[m >> 1];
      shell.announce(`${nameOf(seat)}: ${a} and ${b}`);
    }
    if (two() && s.turn !== seat) shown = -1;
    run();
  }
  function play(m) { const s = game.state; if (s.phase === 'done' || (!two() && s.turn) || !L.moves(s).includes(m)) return; act(m); }
  function tap(t) {
    const s = game.state;
    if (s.phase === 'done' || (!two() && s.turn)) return;
    if (two() && shown !== s.turn) { shown = s.turn; Sound.tick(); show(); tell(); return; }
    hinted = null;
    const can = L.moves(s).filter((m) => m >= 0 && m >> 1 === t);
    if (!can.length) { Sound.nope(); picked = -1; show(); const [l, r] = L.ends(s); shell.say(L.moves(s)[0] === L.DRAW ? 'Nothing fits. Draw a tile' : `It needs a ${l === r ? l : `${l} or a ${r}`}`); return; }
    if (can.length === 1) { play(can[0]); return; }
    picked = picked === t ? -1 : t;
    Sound.pick();
    show();
    shell.say(picked >= 0 ? 'Left end or right end?' : '');
  }
  async function hint() {
    const s = game.state;
    if (s.phase === 'done' || (!two() && s.turn)) return;
    if (two() && shown !== s.turn) { tap(-1); return; }
    if (hinted !== null) { game.helped++; act(hinted); return; }
    const mine = token;
    const m = L.moves(s)[0] === L.DRAW ? L.DRAW : await think(s.turn, { games: 260, ms: 900 });
    if (mine !== token) return;
    hinted = m;
    picked = -1;
    show();
    shell.say('Press Hint again to do this');
  }
  async function over(mine) {
    const s = game.state;
    if (!s.counted) { s.counted = true; game.rounds++; if (s.winners.length) game.points[s.winners[0]] += s.worth; save(); }
    const [w] = s.winners;
    show();
    if (!two()) { feel(w === 1 ? 'happy' : who() === 'mouse' ? 'angry' : 'sad'); speak(w === 1 ? 'win' : 'bad', 0.8); }
    if (w === 0 || two()) Sound.merge(9); else Sound.drop();
    await wait(900);
    if (mine !== token) return;
    const all = Math.max(...game.points) >= L.GOAL;
    const text = s.why === 'out' ? `${nameOf(w)} laid the last tile. ${s.worth} pips are left on the other side.` : w === undefined ? 'Nobody can go on, and both hold the same.' : `Nobody can go on. ${nameOf(w)} ${w || two() ? 'holds' : 'hold'} fewer pips, by ${s.worth}.`;
    if (all && w === 0 && !two()) { Sound.win(); shell.buzz([20, 40, 60]); shell.finish(0, { note: game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : '', say: `${game.points[0]} to ${game.points[1]} against ${F.NAMES[who()]}!` }); return; }
    $('report').hidden = false;
    $('report').innerHTML = `<h2>${w === undefined ? 'A draw' : all ? `${nameOf(w)} ${w || two() ? 'wins' : 'win'} the game` : `${nameOf(w)} ${w || two() ? 'gets' : 'get'} ${s.worth}`}</h2><p>${text}</p><p class="sum">${game.points[0]} : ${game.points[1]}</p><button type="button">${all ? 'New game' : 'Next round'}</button>`;
    const go = $('report').querySelector('button');
    go.addEventListener('click', () => { if (all) begin(fresh(game.level)); else begin({ ...game, state: L.deal(), first: -1, before: null }); });
    go.focus({ preventScroll: true });
    shell.say(all ? '' : `The first with ${L.GOAL} wins`);
  }
  $('stock').addEventListener('click', () => play(L.DRAW));
  $('hint').addEventListener('click', hint);
  $('undo').addEventListener('click', () => { if (!game.before) return; Sound.drop(); begin(game.before); });
  $('restart').addEventListener('click', () => { Sound.drop(); begin(fresh(game.level, { ...game, before: null })); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key === 'h') hint(); else if (key === 'd') play(L.DRAW); else if (key === 'arrowleft' || key === 'arrowright') { e.preventDefault(); const list = [...document.querySelectorAll('#line .goal, #hand button, #stock:not(:disabled)')]; const at = list.indexOf(document.activeElement); if (list.length) list[at < 0 ? 0 : (at + (key === 'arrowright' ? 1 : list.length - 1)) % list.length].focus({ preventScroll: true }); }
  });
  const { saved } = shell;
  shell.applySettings();
  begin(saved && saved.state ? saved : fresh(saved ? saved.level : 1));
  new ResizeObserver(() => { if (game) show(); }).observe($('stage'));
  window.Game = { load: (next) => { begin(next); token++; shell.say(''); }, feel, speak };
})();
