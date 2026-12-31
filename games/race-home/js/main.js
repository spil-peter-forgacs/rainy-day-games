/* The board of Race Home, the die, and who plays. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['#6fbf5a', '#ffc93c', '#e8505b', '#5b9fe0'];
  const DEEP = ['#3f8a38', '#c78f00', '#b0283a', '#2b66ad'];
  const ANIMALS = ['frog', 'duck', 'ladybird', 'bird'];
  const NAMES = ['Frogs', 'Ducks', 'Ladybirds', 'Bluebirds'];
  const DOTS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

  let game = null; // { level, state, throws }
  let token = 0;
  let busy = false;
  let hinted = -1;
  let men = [];

  const shell = window.createShell({
    store: 'race-home-v1',
    unit: ['throw', 'throws'],
    names: L.TABLES.map((t) => t.name),
    done: 'Home first after',
    settings: { fast: false },
    onLevel: (n) => begin(fresh(n)),
  });
  const { settings } = shell.progress;
  const table = () => L.TABLES[game.level - 1];
  const fresh = (level) => ({ level, state: L.newGame(L.TABLES[level - 1].seats), throws: 0 });
  const person = (c) => table().seats.indexOf(c) < table().people;
  const solo = () => table().people === 1;
  const nameOf = (c) => (solo() && person(c) ? 'You' : NAMES[c]);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms * (settings.fast ? 0.45 : 1)));
  const save = () => shell.save({ ...game });

  /* ---------- The board ---------- */

  function board() {
    const spot = (x, y, r, fill, stroke, more = '') => `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width=".07"${more}/>`;
    const nests = [0, 1, 2, 3].map((c) => { const p = [0, 1, 2, 3].map((i) => L.where(c, i, -1)); const [cx, cy] = [p.reduce((n, q) => n + q[0], 0) / 4 + 0.5, p.reduce((n, q) => n + q[1], 0) / 4 + 0.5]; const on = game.state.seats.includes(c); return `<g opacity="${on ? 1 : 0.35}"><circle cx="${cx}" cy="${cy}" r="1.92" fill="${COLORS[c]}" fill-opacity=".45" stroke="${COLORS[c]}" stroke-width=".12"/>${p.map(([x, y]) => spot(x, y, 0.44, '#fffdf5', DEEP[c])).join('')}</g>`; }).join('');
    const path = L.PATH.map(([x, y], i) => spot(x, y, 0.43, i % 10 ? '#fffdf5' : COLORS[i / 10], i % 10 ? '#a9977a' : DEEP[i / 10])).join('');
    const homes = [0, 1, 2, 3].map((c) => [40, 41, 42, 43].map((s) => { const [x, y] = L.where(c, 0, s); return spot(x, y, 0.41, COLORS[c], DEEP[c], ' stroke-dasharray=".2 .12"'); }).join('')).join('');
    const line = `<path d="M${L.PATH.map(([x, y]) => `${x + 0.5} ${y + 0.5}`).join('L')}z" fill="none" stroke="#d9c193" stroke-width=".3"/>`;
    $('board').innerHTML = `<svg viewBox="0 0 11 11" aria-hidden="true">${line}${nests}${path}${homes}<path d="M4.900 5.750V5.300L5.500 4.850 6.100 5.300V5.750z" fill="#d6405f"/><rect x="5.050" y="5.600" width=".9" height=".6" fill="#fff1d8"/><rect x="5.370" y="5.780" width=".26" height=".42" fill="#8a5a33"/></svg>`;
    men = [0, 1, 2, 3].map((c) => (game.state.at[c] ? [0, 1, 2, 3].map((i) => { const b = document.createElement('button'); b.type = 'button'; b.className = `man c${c}`; b.innerHTML = `<svg viewBox="-68 -108 136 122" aria-hidden="true">${S.thing(ANIMALS[c])}</svg>`; b.style.setProperty('--c', COLORS[c]); b.addEventListener('click', () => choose(c, i)); $('board').append(b); return b; }) : []));
  }
  function put(c, i, step) { const [x, y] = L.where(c, i, step); const el = men[c][i]; el.style.left = `${((x + 0.5) / 11) * 100}%`; el.style.top = `${((y + 0.5) / 11) * 100}%`; el.style.zIndex = Math.round(y * 10) + 5; }
  function show() {
    const s = game.state;
    const can = s.die && person(s.turn) && !busy ? L.moves(s) : [];
    s.seats.forEach((c) => s.at[c].forEach((step, i) => {
      put(c, i, step);
      const el = men[c][i];
      const may = c === s.turn && can.includes(i);
      el.classList.toggle('may', may);
      el.classList.toggle('hint', may && hinted === i);
      el.tabIndex = may ? 0 : -1;
      el.setAttribute('aria-label', `${NAMES[c].slice(0, -1)} ${i + 1}, ${step < 0 ? 'in the nest' : step >= L.ROUND ? 'at home' : `step ${step}`}${may ? ', can move' : ''}`);
    }));
    $('die').querySelectorAll('i').forEach((el, k) => el.classList.toggle('on', !!s.die && DOTS[s.die].includes(k)));
    $('die').style.setProperty('--c', COLORS[s.turn]);
    $('die').classList.toggle('ready', !s.die && person(s.turn) && !busy && s.winner < 0);
    $('die').disabled = !!s.die || !person(s.turn) || busy || s.winner >= 0;
    $('die').setAttribute('aria-label', s.die ? `Die: ${s.die}` : 'Throw the die');
    $('seats').innerHTML = s.seats.map((c) => `<div class="${c === s.turn && s.winner < 0 ? 'now' : ''}" style="--c:${COLORS[c]}"><svg viewBox="-68 -108 136 122" aria-hidden="true">${S.thing(ANIMALS[c])}</svg><b>${s.at[c].filter((o) => o >= L.ROUND).length}/4</b></div>`).join('');
    shell.setMoves(game.throws);
    $('restart').disabled = !game.throws;
    $('hint').disabled = !can.length;
  }
  function tell(text) {
    const s = game.state;
    if (text) { shell.say(text); return; }
    if (s.winner >= 0) return;
    if (!person(s.turn)) { shell.say(`${NAMES[s.turn]} to move`); return; }
    shell.say(s.die ? `${solo() ? 'You' : NAMES[s.turn]} threw a ${s.die}. Tap who moves` : solo() ? 'Tap the die' : `${NAMES[s.turn]}: tap the die`);
  }

  /* ---------- Playing ---------- */

  function begin(next) {
    token++;
    game = next;
    busy = false;
    hinted = -1;
    shell.enter(game.level);
    board();
    layout();
    show();
    save();
    tell();
    if (!person(game.state.turn) && game.state.winner < 0) turn();
    else if (game.state.die && !L.moves(game.state).length) { L.pass(game.state); begin(game); }
  }
  async function turn() {
    const mine = token;
    await wait(420);
    if (mine !== token) return;
    if (!game.state.die) { await toss(); return; }
    await go(L.think(game.state));
  }
  async function toss() {
    const s = game.state;
    if (s.die || busy || s.winner >= 0) return;
    const mine = token;
    busy = true;
    const c = s.turn;
    if (person(c)) game.throws++;
    L.roll(s);
    $('die').classList.remove('roll');
    $('die').getBoundingClientRect();
    $('die').classList.add('roll');
    for (let k = 0; k < 3; k++) setTimeout(() => Sound.plink(180 + Math.random() * 150, 0.04), k * 90);
    if (person(c)) shell.buzz([8, 60, 10]);
    await wait(430);
    if (mine !== token) return;
    busy = false;
    const can = L.moves(s);
    show();
    save();
    shell.announce(`${nameOf(c)}: ${s.die}`);
    if (!can.length) {
      tell(`${nameOf(c)} threw a ${s.die}, nobody can move`);
      busy = true;
      await wait(person(c) ? 900 : 620);
      if (mine !== token) return;
      busy = false;
      L.pass(s);
      save();
      show();
      tell();
      if (!person(s.turn)) turn();
      return;
    }
    if (!person(c)) { await wait(260); if (mine === token) go(L.think(s)); return; }
    if (can.length === 1) { await wait(330); if (mine === token && s.die) go(can[0]); return; }
    tell();
  }
  async function go(i) {
    const s = game.state;
    if (busy || !s.die) return;
    const mine = token;
    const c = s.turn;
    busy = true;
    hinted = -1;
    const { from, to, beaten, again } = L.go(s, i);
    save();
    document.querySelectorAll('.may').forEach((el) => el.classList.remove('may', 'hint'));
    for (let step = Math.max(0, from + 1); step <= to; step++) { put(c, i, step); men[c][i].classList.remove('hop'); men[c][i].getBoundingClientRect(); men[c][i].classList.add('hop'); Sound.plink(300 + step * 9, 0.05); await wait(from < 0 ? 260 : 135); if (mine !== token) return; }
    if (beaten) { Sound.toot(); shell.buzz(40); men[beaten[0]][beaten[1]].classList.add('sent'); setTimeout(() => men[beaten[0]] && men[beaten[0]][beaten[1]].classList.remove('sent'), 600); tell(`${nameOf(c)} send one of the ${NAMES[beaten[0]].toLowerCase()} back`); }
    if (to >= L.ROUND && from < L.ROUND) { Sound.merge(7); if (!beaten) tell(`One of ${solo() && person(c) ? 'yours' : `the ${NAMES[c].toLowerCase()}`} is home`); }
    busy = false;
    show();
    if (s.winner >= 0) { finish(); return; }
    if (beaten || (to >= L.ROUND && from < L.ROUND)) { busy = true; await wait(800); if (mine !== token) return; busy = false; show(); }
    tell(again && person(c) ? 'A six! Throw again' : '');
    if (!person(s.turn)) turn();
  }
  function choose(c, i) { const s = game.state; if (c !== s.turn || !person(c) || busy || !s.die) return; if (!L.moves(s).includes(i)) { Sound.nope(); return; } go(i); }
  function finish() {
    const s = game.state;
    const mine = game;
    if (solo() && !person(s.winner)) { Sound.drop(); shell.say(`The ${NAMES[s.winner].toLowerCase()} are home first. Try again?`); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (!solo()) { shell.say(`The ${NAMES[s.winner].toLowerCase()} are home first!`); return; }
    const others = s.seats.filter((c) => c !== s.winner).map((c) => s.at[c].filter((o) => o >= L.ROUND).length);
    setTimeout(() => { if (game === mine) shell.finish(0, { say: `The others had ${others.join(', ').replace(/, (\d)$/, ' and $1')} at home.` }); }, 900);
  }
  function hint() { const s = game.state; if (busy || !s.die || !person(s.turn)) return; if (hinted >= 0) { go(hinted); return; } hinted = L.think(s); show(); tell('I’d move this one. Press Hint again'); }
  $('die').addEventListener('click', () => { if (person(game.state.turn)) toss(); });
  $('hint').addEventListener('click', hint);
  $('restart').addEventListener('click', () => { Sound.drop(); begin(fresh(game.level)); });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    if (key === 't' || (key === ' ' && document.activeElement === document.body)) { e.preventDefault(); $('die').click(); } else if (key === 'h') hint();
  });
  function layout() { const r = $('stage').getBoundingClientRect(); const wide = r.width > r.height * 1.1; $('stage').classList.toggle('wide', wide); $('stage').style.setProperty('--size', `${Math.floor(Math.min(r.width - (wide ? 124 : 0), r.height - (wide ? 0 : 96), 760))}px`); }
  new ResizeObserver(layout).observe($('stage'));
  const { saved } = shell;
  shell.applySettings();
  begin(saved && saved.state && saved.state.winner < 0 ? saved : fresh(saved ? saved.level : 1));
  window.Game = { load: (next) => { begin(next); token++; } };
})();
