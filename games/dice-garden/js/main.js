/* Dice, the score card, and who plays. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const DOTS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

  let game = null; // { level, state, before, helped }
  let token = 0;
  let hinted = null;
  let rolling = false;

  const shell = window.createShell({
    store: 'dice-garden-v1',
    unit: ['point', 'points'],
    names: L.TABLES.map((t) => t.name),
    done: 'You got',
    higher: true,
    onLevel: (n) => begin(fresh(n)),
  });
  const table = () => L.TABLES[game.level - 1];
  const fresh = (level) => ({ level, state: L.newGame(L.TABLES[level - 1].players), before: null, helped: 0 });
  const computer = () => table().skill !== undefined && game.state.turn === 1;
  const nameOf = (p) => (table().players === 1 ? 'You' : table().skill === undefined ? `Player ${p + 1}` : p ? table().name.replace('Against the ', '').replace(/^./, (c) => c.toUpperCase()) : 'You');
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const save = () => shell.save({ ...game });

  function begin(next) {
    token++;
    game = next;
    hinted = null;
    rolling = false;
    shell.enter(game.level);
    build();
    show();
    save();
    tell();
    if (computer() && !L.done(game.state)) play();
  }
  /* ---------- Showing ---------- */

  $('dice').append(...Array.from({ length: 5 }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span>${'<i></i>'.repeat(9)}</span>`; b.addEventListener('click', () => keep(i)); return b; }));
  function build() {
    const { cards } = game.state;
    const row = (b) => `<tr data-bed="${b}"><th scope="row"><button type="button">${L.BEDS[b].name}</button></th>${cards.map(() => '<td></td>').join('')}</tr>`;
    $('card').classList.toggle('long', cards.length > 2);
    const head = cards.length > 1 ? `<tr><td></td>${cards.map((_, p) => `<th scope="col">${nameOf(p).replace('Player ', '')}</th>`).join('')}</tr>` : '';
    $('left').innerHTML = `${head}${[0, 1, 2, 3, 4, 5].map(row).join('')}<tr class="bonus"><th scope="row">Bonus at 63</th>${cards.map(() => '<td></td>').join('')}</tr>`;
    $('right').innerHTML = `${head}${[6, 7, 8, 9, 10, 11, 12].map(row).join('')}`;
    if (cards.length > 2) $('right').querySelector('tr').hidden = true;
    document.querySelectorAll('tr[data-bed]').forEach((tr) => tr.addEventListener('click', () => write(+tr.dataset.bed)));
    $('totals').innerHTML = cards.map((_, p) => `<div><span>${nameOf(p)}</span><b></b></div>`).join('');
  }
  function show() {
    const s = game.state;
    const mine = !computer();
    [...$('dice').children].forEach((b, i) => {
      const v = s.dice[i];
      b.querySelectorAll('i').forEach((el, k) => el.classList.toggle('on', s.thrown > 0 && DOTS[v].includes(k)));
      b.classList.toggle('keep', s.keep[i] && s.thrown > 0);
      b.classList.toggle('empty', !s.thrown);
      b.classList.toggle('hint', !!hinted && !!hinted.keep && hinted.keep[i]);
      b.disabled = !s.thrown || s.thrown > 2 || !mine;
      b.setAttribute('aria-label', s.thrown ? `${v}${s.keep[i] ? ', kept' : ''}` : 'Die');
    });
    document.querySelectorAll('tr[data-bed]').forEach((tr) => {
      const bed = +tr.dataset.bed;
      const open = s.cards[s.turn][bed] === null;
      tr.querySelectorAll('td').forEach((td, p) => {
        const v = s.cards[p][bed];
        const maybe = v === null && p === s.turn && s.thrown && !rolling;
        td.textContent = v !== null ? v : maybe ? L.BEDS[bed].score(s.dice) : '';
        td.className = v !== null ? 'done' : maybe ? 'maybe' : '';
      });
      tr.classList.toggle('open', open && s.thrown > 0 && mine && !rolling);
      tr.classList.toggle('hint', !!hinted && hinted.bed === bed);
      const b = tr.querySelector('button');
      b.disabled = !open || !s.thrown || !mine;
      b.setAttribute('aria-label', `${L.BEDS[bed].name}${open ? (s.thrown ? `, ${L.BEDS[bed].score(s.dice)} points` : `, ${L.BEDS[bed].tell}`) : `, ${s.cards[s.turn][bed]} written`}`);
    });
    document.querySelectorAll('.bonus td').forEach((td, p) => { const u = L.upper(s.cards[p]); td.textContent = u >= 63 ? '+35' : u; });
    [...$('totals').children].forEach((el, p) => { el.querySelector('b').textContent = L.total(s.cards[p]); el.classList.toggle('now', p === s.turn && !L.done(s) && s.cards.length > 1); });
    $('roll').disabled = s.thrown > 2 || !mine || L.done(s) || rolling;
    $('roll').innerHTML = s.thrown ? `Throw again<small>${3 - s.thrown} left</small>` : 'Throw the dice';
    $('undo').disabled = !game.before;
    $('restart').disabled = s.cards.every((c) => c.every((v) => v === null)) && !s.thrown;
    $('hint').disabled = !mine || !s.thrown || L.done(s);
    shell.setMoves(L.total(s.cards[0]));
  }
  function tell(text) {
    const s = game.state;
    if (L.done(s)) return;
    const who = table().skill === undefined && table().players > 1 ? `${nameOf(s.turn)}: ` : '';
    shell.say(text || (computer() ? `${nameOf(1)} is playing…` : !s.thrown ? `${who}${who ? 'throw' : 'Throw'} the dice` : s.thrown < 3 ? `${who}${who ? 'tap' : 'Tap'} dice to keep them, or fill a line` : `${who}${who ? 'choose' : 'Choose'} a line for this throw`));
  }

  /* ---------- Playing ---------- */

  async function roll() {
    const s = game.state;
    if (rolling || s.thrown > 2 || L.done(s)) return false;
    const mine = token;
    const kept = s.thrown ? s.keep.slice() : [false, false, false, false, false];
    hinted = null;
    game.before = null; // no second chance for dice
    L.roll(s);
    rolling = true;
    show();
    [...$('dice').children].forEach((b, i) => { if (!kept[i]) { b.classList.remove('roll'); b.getBoundingClientRect(); b.style.animationDelay = `${i * 40}ms`; b.classList.add('roll'); } });
    for (let k = 0; k < 4; k++) setTimeout(() => Sound.plink(170 + Math.random() * 160, 0.04), k * 90);
    shell.buzz([8, 60, 8, 60, 12]);
    await wait(520);
    if (mine !== token) return false;
    rolling = false;
    save();
    show();
    tell();
    shell.announce(`${s.dice.join(', ')}. ${s.thrown < 3 ? `${3 - s.thrown} throws left` : 'Choose a line'}`);
    return true;
  }
  function keep(i) { const s = game.state; if (!s.thrown || s.thrown > 2 || computer() || rolling) return; s.keep[i] = !s.keep[i]; hinted = null; Sound.tick(); save(); show(); }
  function write(bed) {
    const s = game.state;
    if (computer() || rolling || !s.thrown || s.cards[s.turn][bed] !== null) return;
    game.before = JSON.parse(JSON.stringify(s));
    put(bed);
  }
  function put(bed) {
    const s = game.state;
    const who = s.turn;
    const had = L.upper(s.cards[who]) >= 63;
    L.write(s, bed);
    hinted = null;
    const v = s.cards[who][bed];
    if (v > 24) Sound.merge(9); else if (v) Sound.merge(4); else Sound.drop();
    if (!had && L.upper(s.cards[who]) >= 63) { Sound.win(); }
    shell.buzz(12);
    const cell = document.querySelector(`tr[data-bed="${bed}"]`).querySelectorAll('td')[who];
    save();
    show();
    cell.classList.add('hop');
    shell.announce(`${nameOf(who)}: ${v} for ${L.BEDS[bed].name}`);
    if (L.done(s)) { finish(); return; }
    tell(had || L.upper(s.cards[who]) < 63 ? '' : '63 on the left: 35 points extra!');
    if (computer()) play();
  }
  async function play() {
    const mine = token;
    await wait(650);
    while (mine === token) {
      const s = game.state;
      if (!s.thrown) { await roll(); await wait(620); continue; }
      const act = L.think(s, table().skill);
      if (act.keep && s.thrown < 3) { s.keep = act.keep; show(); await wait(650); if (mine !== token) return; await roll(); await wait(620); continue; }
      put(act.bed === undefined ? L.bestBed(s.cards[1], s.dice)[0] : act.bed);
      return;
    }
  }
  function finish() {
    const s = game.state;
    const mine = game;
    const sums = s.cards.map(L.total);
    const best = Math.max(...sums);
    const people = table().skill === undefined && table().players > 1;
    show();
    if (people) { Sound.win(); const w = sums.map((v, p) => (v === best ? p : -1)).filter((p) => p >= 0); shell.say(w.length > 1 ? `A draw with ${best} points` : `${nameOf(w[0])} wins with ${best} points`); return; }
    if (table().players > 1 && sums[0] <= sums[1]) { Sound.drop(); shell.say(sums[0] === sums[1] ? `${best} each. A draw` : `${nameOf(1)} wins ${sums[1]} to ${sums[0]}. Try again?`); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    setTimeout(() => { if (game === mine) shell.finish(0, { note: game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : '', say: table().players > 1 ? `The ${nameOf(1).toLowerCase()} got ${sums[1]}.` : best >= 250 ? 'That is a lot!' : best >= 200 ? 'Well thrown.' : 'With good luck and good choices 200 is possible.' }); }, 900);
  }
  function hint() {
    const s = game.state;
    if (computer() || !s.thrown || L.done(s) || rolling) return;
    if (hinted) { game.helped++; const h = hinted; hinted = null; if (h.keep) { s.keep = h.keep; show(); tell('Now throw again'); } else write(h.bed); return; }
    hinted = L.think(s, 2);
    show();
    tell(hinted.keep ? (hinted.keep.some(Boolean) ? 'I’d keep the ringed ones. Press Hint again' : 'I’d throw all of them again') : `I’d fill ${L.BEDS[hinted.bed].name}. Press Hint again`);
    if (hinted.keep && !hinted.keep.some(Boolean)) hinted = null;
  }
  $('roll').addEventListener('click', () => { if (!computer()) roll(); });
  $('hint').addEventListener('click', hint);
  $('undo').addEventListener('click', () => { if (!game.before) return; token++; Sound.drop(); begin({ ...game, state: game.before, before: null }); });
  $('restart').addEventListener('click', () => { Sound.drop(); begin(fresh(game.level)); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key >= '1' && key <= '5') keep(key - 1); else if (key === 't') $('roll').click(); else if (key === 'h') hint(); else if (key === 'u') $('undo').click();
  });
  const { saved } = shell;
  shell.applySettings();
  begin(saved && saved.state && !L.done(saved.state) ? saved : fresh(saved ? saved.level : 1));
  window.Game = { load: (next) => { begin(next); shell.say(''); } };
})();
