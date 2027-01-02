/* The table: whose turn it is, what one can do, and what the family says. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const T = window.Tiles;
  const F = window.Family;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const DEALS = 4;
  const BEANS = 50;
  // Who sits at seats 1 (right, plays after you), 2 and 3 (left, before you), and how well they look.
  const TABLES = [
    { who: ['mouse', 'rabbit', 'hedgehog'], how: [{ slip: 0.5 }, { slip: 0.7 }, { slip: 0.4 }] },
    { who: ['mouse', 'rabbit', 'hedgehog'], how: [{ slip: 0.2 }, { slip: 0.35 }, { slip: 0.05 }] },
    { who: ['mouse', 'eagle', 'hedgehog'], how: [{ slip: 0.02 }, { wary: true }, { wary: true }] },
  ];
  const CALL = { mahjong: 'Mahjong!', kong: 'Kong!', pung: 'Pung!', chow: 'Chow!' };

  const BEAN = '<svg class="bean" viewBox="0 0 24 24" role="img" aria-label="beans"><path d="M6 4C12 0 21 5 21 13 21 21 13 24 9 20 6 17 11 15 9 12 7 9 1 8 6 4z" fill="#8a4b2d"/><path d="M8 6q3-1 5 0" fill="none" stroke="#d9a078" stroke-width="2" stroke-linecap="round"/></svg>';

  let game = null; // { level, state, number of the deal, beans, helped }
  let token = 0; // every new start makes what still waits worthless
  let chosen = null; // tile in the hand
  let hinted = null; // { tile } or { call }
  let asked = null; // claims the player can choose from
  const hush = [0, 0, 0, 0];

  const shell = window.createShell({
    store: 'mahjong-four-v1',
    unit: ['bean', 'beans'],
    higher: true,
    names: ['First steps', 'Family table', 'Sharp eyes'],
    done: 'The evening ends with',
    settings: { fast: false, advice: true },
    onLevel: (n) => begin(fresh(n)),
  });
  const fresh = (level) => ({ level, state: L.deal(0), deal: 0, beans: [BEANS, BEANS, BEANS, BEANS], helped: 0 });
  const table = () => TABLES[game.level - 1];
  const who = (seat) => table().who[seat - 1];
  const nameOf = (seat) => (seat ? F.SHORT[who(seat)] : 'You');
  const save = () => shell.save({ ...game });
  const pause = (ms) => new Promise((done) => setTimeout(done, ms * (shell.progress.settings.fast ? 0.35 : 1)));
  const handName = (t) => L.NAMES[L.kind(t)];

  function begin(next) {
    token++;
    game = next;
    chosen = hinted = asked = null;
    $('report').hidden = true;
    shell.enter(game.level);
    $('rivals').innerHTML = [3, 2, 1].map((seat) => `<div class="rival" data-seat="${seat}"><b>${nameOf(seat)}</b><div class="face">${F.picture(who(seat))}</div><p><small></small><span class="beans"></span></p><div class="sets"></div></div>`).join('');
    show();
    play(token);
  }

  /* ---------- What is to be seen ---------- */

  const person = (seat) => document.querySelector(`.rival[data-seat="${seat}"] .person`);
  function feel(seat, mood, ms = 1800) {
    const p = person(seat);
    if (!p) return;
    p.dataset.mood = mood;
    clearTimeout(hush[seat]);
    hush[seat] = setTimeout(() => { p.dataset.mood = 'idle'; }, ms);
  }
  function speak(seat, text, loud = false) {
    if (!seat) return;
    const box = document.querySelector(`.rival[data-seat="${seat}"]`);
    const old = box.querySelector('.bubble');
    if (old) old.remove();
    const b = document.createElement('div');
    b.className = `bubble${loud ? ' loud' : ''}`;
    b.textContent = text;
    box.append(b);
    setTimeout(() => b.remove(), loud ? 1700 : 2200);
  }
  const sets = (melds, seat) => melds.map((m) => `<span>${m.tiles.map((t, i) => (m.hidden && (i === 0 || i === 3) && seat ? T.back : T.tile(L.kind(t)))).join('')}</span>`).join('');
  function pondSize() {
    const box = $('middle').getBoundingClientRect();
    const [w, h] = [box.width - 24, box.height - 24];
    if (w < 40 || h < 30) return;
    // As large as 76 tiles allow; there are seldom more.
    let [best, cols] = [10, 12];
    for (let c = 8; c < 30; c++) { const size = Math.min(34, (w - c * 3) / c); const rows = Math.floor(h / (size * 1.4 + 4)); if (rows * c >= Math.max(72, game.state.pond.length) && size > best) { best = size; cols = c; } }
    if (best === 10) cols = Math.floor(w / 13);
    $('pond').style.setProperty('--c', cols);
    $('pond').style.setProperty('--pw', `${Math.floor(best)}px`);
  }
  function show() {
    const s = game.state;
    for (const seat of [1, 2, 3]) {
      const box = document.querySelector(`.rival[data-seat="${seat}"]`);
      box.classList.toggle('turn', s.turn === seat && s.phase !== 'over' && s.phase !== 'claim');
      box.querySelector('small').textContent = L.WINDS[L.wind(s, seat)];
      box.querySelector('.beans').innerHTML = `${game.beans[seat]} ${BEAN}`;
      box.querySelector('.sets').innerHTML = sets(s.melds[seat], seat);
    }
    pondSize();
    const mark = chosen === null ? -1 : L.kind(chosen);
    $('pond').innerHTML = s.pond.map((p, i) => T.tile(L.kind(p.tile), `${i === s.pond.length - 1 && s.phase !== 'over' ? 'newest' : ''}${L.kind(p.tile) === mark ? ' same' : ''}`)).join('');
    $('wall').textContent = `${s.wall.length} left`;
    const mineTurn = s.turn === 0 && s.phase === 'act';
    $('mine').innerHTML = `<p class="${mineTurn ? 'turn' : ''}">You <small>${L.WINDS[L.wind(s, 0)]}, ${game.beans[0]} ${BEAN}</small></p><div class="sets">${sets(s.melds[0], 0)}</div>`;
    const hand = s.hands[0].filter((t) => t !== s.drawn || s.turn !== 0).sort((a, b) => a - b);
    if (s.turn === 0 && s.drawn !== null && s.hands[0].includes(s.drawn)) hand.push(s.drawn);
    $('hand').innerHTML = hand.map((t) => `<button type="button" data-tile="${t}" class="${t === chosen ? 'chosen' : ''}${t === s.drawn && s.turn === 0 ? ' drawn' : ''}${hinted && hinted.tile !== undefined && L.kind(hinted.tile) === L.kind(t) && hinted.tile === t ? ' hinted' : ''}" aria-pressed="${t === chosen}" aria-label="${handName(t)}${t === s.drawn && s.turn === 0 ? ', just drawn' : ''}">${T.tile(L.kind(t))}</button>`).join('');
    calls();
    coach();
    shell.setMoves(game.beans[0]);
    $('restart').disabled = !game.deal && !s.pond.length;
    $('hint').disabled = !(mineTurn || asked);
    const text = s.phase === 'over' ? '' : asked ? `${nameOf(s.pond[s.pond.length - 1].by)} put down the ${handName(s.pond[s.pond.length - 1].tile)}` : mineTurn ? (chosen === null ? 'Put one tile down' : 'Tap it again to put it down') : `Deal ${game.deal + 1} of ${DEALS}`;
    shell.say(text);
  }
  const button = (call, html, main) => `<button type="button" data-call="${call}" class="${main ? 'main' : ''}${hinted && hinted.call === call ? ' hinted' : ''}">${html}</button>`;
  function calls() {
    const s = game.state;
    const list = [];
    if (asked) {
      const tile = s.pond[s.pond.length - 1].tile;
      asked.forEach((c, i) => list.push(button(i, `${CALL[c.type]}${c.type === 'mahjong' ? '' : `<span class="sets"><span>${c.tiles.concat(tile).sort((a, b) => a - b).map((t) => T.tile(L.kind(t))).join('')}</span></span>`}`, c.type === 'mahjong')));
      list.push(button('no', 'No, thanks'));
    } else if (s.turn === 0 && s.phase === 'act') {
      if (s.drawn !== null && L.canWin(s, 0)) list.push(button('mahjong', 'Mahjong!', true));
      for (const k of L.kongs(s, 0)) list.push(button(`k${k}`, `Kong!<span class="sets"><span>${T.tile(k)}</span></span>`));
      if (chosen !== null) list.push(button('put', `Put it down<span class="sets"><span>${T.tile(L.kind(chosen))}</span></span>`));
    }
    $('calls').innerHTML = list.join('');
  }

  /* ---------- Advice ---------- */

  const few = (kinds) => (kinds.length > 3 ? `${kinds.length} different tiles` : kinds.map((k) => `the ${L.NAMES[k]}`).join(' or '));
  function advice() {
    const s = game.state;
    if (asked) {
      const win = asked.findIndex((c) => c.type === 'mahjong');
      if (win >= 0) return { call: win, text: 'That is your last tile. Call mahjong!' };
      const c = L.want(s, 0);
      const i = c ? asked.findIndex((x) => x.type === c.type && x.tiles.join() === c.tiles.join()) : -1;
      return i >= 0 ? { call: i, text: `I’d take it. That makes a ${c.type}, and the set will lie open.` } : { call: 'no', text: 'I’d leave it. It doesn’t bring you nearer, or it would break something up.' };
    }
    if (s.turn !== 0 || s.phase !== 'act') return null;
    if (s.drawn !== null && L.canWin(s, 0)) return { call: 'mahjong', text: 'Four sets and a pair. That is mahjong!' };
    const list = L.kongs(s, 0);
    if (list.length) return { call: `k${list[0]}`, text: 'Four of a kind. Lay them down and draw one more.' };
    const x = L.weigh(s, 0)[0];
    const c = L.counts(s.hands[0]);
    const k = x.kind;
    const alone = c[k] === 1 && (k > 26 || ![k - 2, k - 1, k + 1, k + 2].some((n) => n >= 0 && n < 27 && L.suit(n) === L.suit(k) && c[n]));
    const why = alone ? 'It stands all alone' : 'You can do without it best';
    c[k]--;
    const then = x.away ? `Then you need ${x.away} more good ${x.away === 1 ? 'tile' : 'tiles'} before you wait for the last one.` : `Then you wait for ${few(L.waits(c, s.melds[0].length))}!`;
    return { tile: s.hands[0].slice().reverse().find((t) => L.kind(t) === k), text: `I’d put down the ${L.NAMES[k]}. ${why}. ${then}` };
  }
  function coach() {
    const a = shell.progress.settings.advice && game.level === 1 ? advice() : hinted;
    $('coach').hidden = !a;
    if (a) $('coach').textContent = a.text;
  }

  /* ---------- The course of a deal ---------- */

  async function play(mine) {
    const live = () => mine === token;
    while (live()) {
      const s = game.state;
      if (s.phase === 'over') { finish(mine); return; }
      if (s.phase === 'draw') {
        if (s.turn) await pause(330);
        if (!live()) return;
        L.draw(s);
        if (!s.turn && s.phase === 'act') Sound.tick();
        save(); show();
        continue;
      }
      if (s.phase === 'act') {
        if (!s.turn) { show(); return; } // the player's turn: go on with a tap
        feel(s.turn, 'think', 900);
        await pause(520 + Math.random() * 380);
        if (!live()) return;
        const seat = s.turn;
        if (s.drawn !== null && L.canWin(s, seat)) { L.mahjong(s, seat, seat, s.drawn); save(); show(); await cheer(seat); continue; }
        const list = L.kongs(s);
        if (list.length) { speak(seat, CALL.kong, true); Sound.merge(7); L.kong(s, list[0]); save(); show(); await pause(900); continue; }
        const x = L.choose(s, seat, table().how[seat - 1]);
        put(s.hands[seat].find((t) => L.kind(t) === x.kind));
        if (Math.random() < 0.05) speak(seat, F.talk(who(seat), 'go'));
        continue;
      }
      // Somebody put a tile down: who wants it?
      const { by } = s.pond[s.pond.length - 1];
      const wishes = [null, null, null, null];
      for (const seat of [1, 2, 3]) if (seat !== by) wishes[seat] = L.want(s, seat, table().how[seat - 1]);
      await pause(260);
      if (!live()) return;
      if (by) {
        const list = L.claims(s, 0);
        // Nobody is asked for what somebody else gets anyway.
        const before = wishes.findIndex((w, seat) => w && w.type === 'mahjong' && (seat - by + 4) % 4 < (4 - by) % 4);
        const open = before >= 0 ? [] : wishes.some((w) => w && w.type === 'mahjong') ? list.filter((c) => c.type === 'mahjong') : wishes.some((w) => w && w.type !== 'chow') ? list.filter((c) => c.type !== 'chow') : list;
        if (open.length) {
          asked = open;
          Sound.plink(660, 0.15);
          show();
          wishes[0] = await new Promise((done) => { answer = done; });
          if (!live()) return;
          asked = hinted = null;
        }
      }
      const got = L.settle(s, wishes);
      save();
      if (!got) { show(); continue; }
      chosen = null;
      show();
      if (got.claim.type === 'mahjong') { await cheer(got.seat); continue; }
      if (got.seat) { speak(got.seat, CALL[got.claim.type], true); feel(got.seat, 'happy'); }
      Sound.merge(got.claim.type === 'chow' ? 4 : 6);
      await pause(got.seat ? 850 : 150);
    }
  }
  let answer = null;
  async function cheer(seat) {
    if (seat) { speak(seat, CALL.mahjong, true); feel(seat, 'happy', 5000); Sound.toot(); } else Sound.win();
    for (const o of [1, 2, 3]) if (o !== seat) feel(o, seat ? 'wow' : 'sad', 2600);
    await pause(1500);
  }
  /** Puts a tile down for whoever's turn it is. */
  function put(tile) {
    L.discard(game.state, tile);
    chosen = hinted = null;
    Sound.cork();
    save();
    show();
    shell.announce(`${nameOf(game.state.pond[game.state.pond.length - 1].by)}: ${handName(tile)}`);
  }
  function call(what) {
    const s = game.state;
    hinted = null;
    if (asked) { const c = what === 'no' ? null : asked[+what]; const done = answer; answer = null; if (done) done(c); return; }
    if (s.turn !== 0 || s.phase !== 'act') return;
    if (what === 'put') { put(chosen); play(token); return; }
    if (what === 'mahjong') { const mine = token; L.mahjong(s, 0, 0, s.drawn); save(); show(); cheer(0).then(() => { if (mine === token) play(mine); }); return; }
    chosen = null;
    Sound.merge(7);
    L.kong(s, +what.slice(1));
    save();
    play(token);
  }

  function finish(mine) {
    if (mine !== token) return;
    const s = game.state;
    const { winner, from, value, gains, tile } = s.end;
    const last = game.deal === DEALS - 1;
    const beans = game.beans.map((b, i) => b + gains[i]);
    const box = $('report');
    const sorted = winner < 0 ? [] : s.hands[winner].slice().sort((a, b) => a - b);
    box.innerHTML = winner < 0
      ? '<h2>The wall is empty</h2><p>Nobody has mahjong. Nobody pays.</p>'
      : `<h2>${winner ? `${nameOf(winner)} has mahjong` : 'You have mahjong!'}</h2><div class="sets">${sets(s.melds[winner], 0)}<span>${sorted.map((t) => T.tile(L.kind(t), t === tile ? 'last' : '')).join('')}</span></div>
        <ul>${value.list.map(([name, d]) => `<li><span>${name}</span><b>${d ? `${d} ${d === 1 ? 'double' : 'doubles'}` : ''}</b></li>`).join('')}<li><span>${from === winner ? 'Drawn, so everybody pays double' : from ? `The last tile came from ${nameOf(from)}, who pays double` : 'The last tile came from you, so you pay double'}</span><b>${value.points} ${value.points === 1 ? 'bean' : 'beans'}</b></li></ul>`;
    box.innerHTML += `<ul class="who">${[0, 1, 2, 3].map((i) => `<li>${nameOf(i)}<b>${beans[i]}</b><small class="${gains[i] > 0 ? 'plus' : 'minus'}">${gains[i] ? `${gains[i] > 0 ? '+' : '−'}${Math.abs(gains[i])}` : '&nbsp;'}</small></li>`).join('')}</ul><button type="button">${last ? 'End of the evening' : 'Next deal'}</button>`;
    box.hidden = false;
    box.scrollTop = 0;
    box.querySelector('button').addEventListener('click', () => {
      box.hidden = true;
      if (!last) { begin({ ...game, beans, deal: game.deal + 1, state: L.deal(game.deal + 1) }); return; }
      const { helped } = game;
      const place = 1 + beans.filter((b) => b > beans[0]).length;
      game = { ...fresh(game.level) };
      shell.setMoves(Math.max(0, beans[0]));
      if (place === 1) Sound.win(); else Sound.drop();
      for (const seat of [1, 2, 3]) feel(seat, beans[seat] >= Math.max(...beans) ? 'happy' : 'idle', 4000);
      save();
      shell.finish(0, { note: helped ? `${helped} ${helped === 1 ? 'hint' : 'hints'}` : '', say: ['You have the most of all!', 'Second of four.', 'Third of four.', 'The others had more this time.'][place - 1] });
    });
    box.querySelector('button').focus({ preventScroll: true });
    shell.announce(box.querySelector('h2').textContent);
  }

  /* ---------- Hands on the tiles ---------- */

  $('hand').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    const s = game.state;
    if (!b) return;
    const t = +b.dataset.tile;
    if (s.turn === 0 && s.phase === 'act' && t === chosen) { put(t); play(token); return; }
    chosen = t === chosen ? null : t;
    Sound.pick();
    show();
  });
  $('calls').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) call(b.dataset.call); });
  $('rivals').addEventListener('click', (e) => { const r = e.target.closest('.rival'); if (r) { const seat = +r.dataset.seat; speak(seat, F.talk(who(seat), 'tap')); feel(seat, 'happy', 1200); } });
  $('hint').addEventListener('click', () => {
    const a = advice();
    if (!a) return;
    if (!(game.level === 1 && shell.progress.settings.advice)) game.helped++;
    hinted = a;
    Sound.pick();
    save();
    show();
  });
  $('restart').addEventListener('click', () => { Sound.drop(); begin(fresh(game.level)); });
  $('set-advice').addEventListener('change', () => show());
  window.addEventListener('resize', pondSize);

  /* ---------- Learning it ---------- */

  let never = true; // played before?
  try { never = !localStorage.getItem('mahjong-four-v1'); } catch (e) { /* private mode */ }
  const lessons = window.createSchool({
    store: 'mahjong-four', teacher: 'eagle', question: 'New to Mahjong?', invite: 'An old and noble game. Six short lessons, and you will know enough to sit at the table. Shall we?',
    lessons: window.MahjongLessons(L), face: (t) => T.tile(L.kind(t)), name: handName, playName: 'Your first evening, with advice', play: () => begin(fresh(1)),
  });
  $('open-school').addEventListener('click', () => { $('help').close(); lessons.open(); });

  window.Table = { game: () => game, advice, call, put(t) { put(t); play(token); }, asked: () => asked };
  const { saved } = shell;
  begin(saved && saved.state ? saved : fresh((saved && saved.level) || 1));
  if (never) lessons.offer();
})();
