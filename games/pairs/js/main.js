/* The cards on the table. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const THINGS = Object.keys(S.THINGS);
  const PAPER = ['#fff4dc', '#e4f3e0', '#e1eef8', '#fbe4ec', '#efe7fa', '#fdf0c8'];

  let game = null; // { level, state, helped }
  let cards = [];
  let token = 0;
  let cursor = 0;

  const shell = window.createShell({
    store: 'pairs-v1',
    unit: ['turn', 'turns'],
    names: L.TABLES.map((t) => t.name),
    done: 'All found in',
    onLevel: (n) => start(n),
  });
  const table = () => L.TABLES[game.level - 1];
  const versus = () => !!(table().rival || table().two);
  const nameOf = (who) => (table().two ? `Player ${who + 1}` : who ? `The ${table().rival}` : 'You');

  function start(level, saved) {
    token++;
    game = saved || { level, state: L.deal(L.TABLES[level - 1].pairs, THINGS.length), helped: 0 };
    game.state.open = [];
    cursor = 0;
    shell.enter(level);
    build();
    layout();
    show();
    shell.say(game.state.tries ? '' : table().rival ? 'You begin. Who finds a pair goes on' : table().two ? 'Player 1 begins. Who finds a pair goes on' : 'Turn two cards over');
    next();
  }
  function build() {
    cards = game.state.cards.map((k, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.innerHTML = `<span class="inner"><span class="back"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 7a13 12.500 0 0 1 13 12.500q-3.250-3-6.500 0-3.250-3-6.500 0-3.250-3-6.500 0-3.250-3-6.500 0A13 12.500 0 0 1 20 7z"/><path d="M20 5v3M20 19.500V31a3 3 0 0 0 6 0" fill="none"/></svg></span><span class="front" style="background:${PAPER[k % PAPER.length]}"><svg viewBox="-68 -116 136 126" aria-hidden="true">${S.thing(THINGS[k])}</svg></span></span>`;
      el.addEventListener('click', () => { cursor = i; tap(i); });
      return el;
    });
    $('table').replaceChildren(...cards);
  }
  function show() {
    const s = game.state;
    cards.forEach((el, i) => {
      const open = s.open.includes(i) || s.taken[i] >= 0;
      el.classList.toggle('open', open);
      el.classList.toggle('taken', s.taken[i] >= 0);
      el.classList.toggle('second', s.taken[i] === 1);
      el.tabIndex = i === cursor ? 0 : -1;
      el.setAttribute('aria-label', open ? THINGS[s.cards[i]] : `Card ${i + 1}`);
    });
    $('points').hidden = !versus();
    if (versus()) [0, 1].forEach((who) => { const el = $('points').children[who]; el.innerHTML = `<span>${nameOf(who)}</span><b>${s.points[who]}</b>`; el.classList.toggle('now', s.turn === who && !L.done(s)); });
    shell.setMoves(s.tries);
    $('restart').disabled = !s.tries && !s.open.length;
    $('hint').disabled = L.done(s) || (versus() && s.turn === 1 && !table().two);
  }
  const save = () => shell.save({ ...game, state: { ...game.state, open: [] } });
  function layout() {
    const area = $('table').getBoundingClientRect();
    const g = L.grid(game.state.cards.length, area.width, area.height);
    const size = Math.min(g.size, 128);
    $('table').style.gridTemplateColumns = `repeat(${g.cols}, ${Math.floor(size)}px)`;
    $('table').style.gridAutoRows = `${Math.floor(size)}px`;
    $('table').dataset.cols = g.cols;
  }

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  async function tap(i, computer = false) {
    const s = game.state;
    if (!computer && table().rival && s.turn === 1) return;
    if (s.open.length === 2) return;
    const what = L.flip(s, i);
    if (!what) return;
    const mine = token;
    Sound.flip();
    shell.buzz(6);
    shell.say('');
    show();
    shell.announce(THINGS[s.cards[i]]);
    if (what === 'one') return;
    await wait(what === 'pair' ? 420 : versus() ? 1250 : 950);
    if (mine !== token) return;
    const who = s.turn;
    L.close(s);
    if (what === 'pair') { Sound.merge(5 + s.points[who] % 6); shell.buzz(14); } else Sound.tick();
    show();
    save();
    if (L.done(s)) { over(); return; }
    if (versus() && what === 'none') shell.say(table().two ? `${nameOf(s.turn)}, it’s your turn` : s.turn ? '' : 'Your turn');
    next();
  }
  /** The other one plays, card by card. */
  async function next() {
    const s = game.state;
    if (!table().rival || s.turn !== 1 || L.done(s)) return;
    const mine = token;
    for (let k = 0; k < 2; k++) {
      await wait(k ? 700 : 620);
      if (mine !== token) return;
      tap(L.think(s, table().memory), true);
    }
  }
  function over() {
    const s = game.state;
    const [a, b] = s.points;
    const mine = token;
    if (!versus() || (!table().two && a > b)) {
      Sound.win();
      shell.buzz([20, 40, 60]);
      const luck = table().pairs * 2 - 1;
      setTimeout(() => { if (mine === token) shell.finish(versus() ? 0 : Math.round(luck * 0.86), { note: game.helped ? `${game.helped} ${game.helped === 1 ? 'peek' : 'peeks'}` : '', say: versus() ? `${a} to ${b} against the ${table().rival}!` : s.tries <= luck * 0.86 ? 'What a memory!' : 'With a perfect memory it takes a few less.' }); }, 700);
      return;
    }
    if (table().two) { Sound.win(); shell.say(a === b ? `${a} each. A draw!` : `Player ${a > b ? 1 : 2} wins ${Math.max(a, b)} to ${Math.min(a, b)}`); } else { Sound.drop(); shell.say(a === b ? `${a} each. Nobody wins` : `The ${table().rival} wins ${b} to ${a}. Try again?`); }
  }
  /** A quick look at some cards that are still hidden. */
  function hint() {
    const s = game.state;
    if (L.done(s) || s.open.length) return;
    game.helped++;
    const free = cards.filter((_, i) => s.taken[i] < 0);
    const at = Math.floor(Math.random() * free.length);
    const list = free.slice(at, at + 4).concat(free.slice(0, Math.max(0, at + 4 - free.length)));
    list.forEach((el) => el.classList.add('peek'));
    Sound.whoosh();
    shell.say('Look quickly!');
    setTimeout(() => { list.forEach((el) => el.classList.remove('peek')); shell.say(''); }, 1300);
    save();
  }
  $('restart').addEventListener('click', () => { Sound.drop(); start(game.level); save(); });
  $('hint').addEventListener('click', hint);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const cols = +$('table').dataset.cols;
    const way = { arrowleft: -1, arrowright: 1, arrowup: -cols, arrowdown: cols }[key];
    if (way) {
      e.preventDefault();
      if (cursor + way < 0 || cursor + way >= cards.length) return;
      cards[cursor].tabIndex = -1;
      cursor += way;
      cards[cursor].tabIndex = 0;
      cards[cursor].focus({ preventScroll: true });
    } else if (key === 'h') hint();
  });
  new ResizeObserver(() => { if (game) layout(); }).observe($('table'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1, saved && saved.state && !L.done(saved.state) ? saved : null);
})();
