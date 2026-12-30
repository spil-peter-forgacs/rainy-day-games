/* Game state, table and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const RESHUFFLES = 4;
  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RANK_NAMES = { J: 'jack', Q: 'queen', K: 'king' };
  const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];

  let deal = null; // what createLevel() returned
  let game = { level: 1, table: [], history: [], moves: 0, used: 0 };
  let won = false;
  let route = []; // known way to the end, used for hints
  let job = 0; // number of the running search; a newer one replaces it
  let cards = []; // card number -> element
  let gaps = []; // the four gap buttons
  let place = null; // position in the table -> [x, y], set by relayout()

  const shell = window.createShell({
    store: 'montana-v1',
    unit: ['move', 'moves'],
    done: 'Solved in',
    onLevel: (level) => startLevel(level),
  });

  const suitOf = (card) => deal.suits[Math.floor(card / deal.ranks)];
  const rankOf = (card) => RANKS[card % deal.ranks];
  const nameOf = (card) => `${RANK_NAMES[rankOf(card)] || rankOf(card)} of ${SUIT_NAMES[suitOf(card)]}`;
  const start = () => ({ table: deal.table, moves: 0, used: 0 });
  const snapshot = () => ({ table: game.table, moves: game.moves, used: game.used });

  /* ---------- Levels ---------- */

  function startLevel(level, saved) {
    deal = L.createLevel(level);
    game = Object.assign({ level, history: [] }, start(), saved);
    won = false;
    shell.enter(level);
    build();
    show();
  }

  /** Shows the table after anything but an ordinary move. */
  function show() {
    route = game.moves || game.used ? [] : deal.route.slice();
    stopSearch();
    shell.say('');
    refresh();
    if (game.level === 1 && !game.moves) {
      shell.say('Tap a gap to bring in the next card');
      showHint();
    }
  }

  function refresh() {
    const { table } = game;
    let g = 0;
    table.forEach((card, at) => {
      const el = card === L.GAP ? gaps[g++] : cards[card];
      el.style.setProperty('--x', `${place[at][0]}px`);
      el.style.setProperty('--y', `${place[at][1]}px`);
      if (card === L.GAP) { paintGap(el, at); return; }
      el.classList.toggle('home', L.isHome(table, deal.ranks, at));
      el.classList.remove('next', 'hinted');
    });
    for (const at of L.openGaps(table, deal.ranks)) cards[L.cardFor(table, deal.ranks, at)].classList.add('next');
    shell.setMoves(game.moves);
    $('undo').disabled = !game.history.length;
    $('restart').disabled = !game.moves && !game.used;
    $('reshuffle').disabled = game.used >= RESHUFFLES;
    $('reshuffle-label').textContent = `Reshuffle ${RESHUFFLES - game.used}`;
    if (L.isSolved(table, deal.ranks)) { win(); return; }
    if (!L.openGaps(table, deal.ranks).length) {
      shell.say(game.used < RESHUFFLES ? 'No moves left. Undo or reshuffle.' : 'No moves left. Undo or restart.');
    }
    shell.save({ ...game });
  }

  /* ---------- Playing ---------- */

  function play(at) {
    if (won) return;
    const next = L.fill(game.table, deal.ranks, at);
    if (!next) return;
    const card = next[at];
    if (route[0] === at) route.shift(); else route = []; // keep the route while it is followed
    stopSearch();
    game.history.push(snapshot());
    game.table = next;
    game.moves++;
    for (const el of cards) el.classList.toggle('moving', el === cards[card]);
    if (L.isHome(next, deal.ranks, at)) Sound.merge(2 + card % deal.ranks); else Sound.pick();
    shell.buzz(8);
    shell.say('');
    shell.announce(`Moved the ${nameOf(card)}.`);
    refresh();
    if (game.level === 1 && game.moves < 3 && !won) shell.say('Goal: each suit in order, from 2 up');
  }

  function win() {
    if (won) return;
    won = true;
    Sound.win();
    shell.buzz([20, 40, 60]);
    shell.save({ level: game.level + 1 });
    shell.finish(deal.fewest, {
      exact: true,
      note: game.used ? `${game.used} ${game.used === 1 ? 'reshuffle' : 'reshuffles'}` : '',
    });
  }

  function undo() {
    if (won || !game.history.length) return;
    Object.assign(game, game.history.pop());
    Sound.drop();
    show();
  }

  /** Restarting can be undone, so it never needs a confirmation. */
  function restart() {
    if (won || $('restart').disabled) return;
    game.history.push(snapshot());
    Object.assign(game, start());
    Sound.drop();
    show();
  }

  /* ---------- Searching: hints and reshuffles ---------- */

  function stopSearch() {
    job++;
    for (const el of document.querySelectorAll('.hinted')) el.classList.remove('hinted');
  }

  /** Runs a step function in short slices until it returns true or something else happens. */
  function inSlices(step) {
    const mine = job;
    const slice = () => { if (mine === job && !step()) setTimeout(slice, 0); };
    setTimeout(slice, 30);
  }

  function hint() {
    if (won || !L.openGaps(game.table, deal.ranks).length) return;
    stopSearch();
    if (route.length) { showHint(); return; }
    shell.say('Looking for a way…');
    const search = L.findRoute(game.table, deal.ranks);
    inSlices(() => {
      if (!search.run(25)) return false;
      if (search.route) {
        route = search.route;
        shell.say('');
        showHint();
      } else {
        const why = search.impossible ? 'Can’t be solved from here.' : 'No way found from here.';
        shell.say(`${why} ${game.used < RESHUFFLES ? 'Undo or reshuffle.' : 'Undo a few moves.'}`);
      }
      return true;
    });
  }

  function showHint() {
    const at = route[0];
    const card = L.cardFor(game.table, deal.ranks, at);
    cards[card].classList.add('hinted');
    gaps.find((gap) => gap.at === at).classList.add('hinted');
    shell.announce(`Hint: move the ${nameOf(card)}.`);
  }

  /** Deals the loose cards again, looking for a deal that can be solved. */
  function reshuffle() {
    if (won || game.used >= RESHUFFLES) return;
    stopSearch();
    shell.say('Reshuffling…');
    const until = Date.now() + 3500;
    let table = null;
    let search = null;
    inSlices(() => {
      if (!search) {
        table = L.reshuffle(game.table, deal.ranks);
        search = L.findRoute(table, deal.ranks, 25000);
      }
      if (search.run(25) && !search.route) search = null;
      const found = !!search && !!search.route;
      if (!found && Date.now() < until) return false;
      game.history.push(snapshot());
      game.table = table;
      game.used++;
      route = found ? search.route : [];
      job++;
      for (const el of cards) el.classList.remove('moving');
      Sound.pour(0.3, 1, 3);
      shell.say('');
      refresh();
      return true;
    });
  }

  /* ---------- Table ---------- */

  function svg(suit) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#suit-${suit}`);
    el.setAttribute('aria-hidden', 'true');
    el.append(use);
    return el;
  }

  function face(el, card) {
    const text = document.createElement('span');
    text.textContent = rankOf(card);
    el.replaceChildren(text, svg(suitOf(card)));
    el.classList.remove('s0', 's1', 's2', 's3');
    el.classList.add(`s${suitOf(card)}`);
  }

  function build() {
    cards = [...Array(4 * deal.ranks).keys()].map((card) => {
      const el = document.createElement('div');
      el.className = 'card';
      face(el, card);
      // Tapping a card that fits somewhere works as well as tapping the gap.
      el.addEventListener('click', () => {
        const at = L.openGaps(game.table, deal.ranks).find((gap) => L.cardFor(game.table, deal.ranks, gap) === card);
        if (at !== undefined) play(at);
        else if (!won) { Sound.nope(); shell.buzz(20); }
      });
      return el;
    });
    gaps = [0, 1, 2, 3].map(() => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'gap';
      el.addEventListener('click', () => play(el.at));
      return el;
    });
    const marks = deal.suits.map((suit) => {
      const el = document.createElement('div');
      el.className = `mark s${suit}`;
      el.append(svg(suit));
      return el;
    });
    $('table').replaceChildren(...marks, ...gaps, ...cards);
    relayout();
  }

  function paintGap(el, at) {
    const card = L.cardFor(game.table, deal.ranks, at);
    el.at = at;
    el.disabled = card === L.GAP;
    if (card === L.GAP) el.replaceChildren(); else face(el, card);
    el.setAttribute('aria-label', card === L.GAP ? 'Gap, nothing fits' : `Gap for the ${nameOf(card)}`);
  }

  /** Picks the direction that gives the largest cards: suits downwards or suits across. */
  function relayout() {
    if (!deal) return;
    const area = $('stage').getBoundingClientRect();
    const places = L.width(deal.ranks);
    const MARK = 26; // room for the suit sign at the start of a line
    const gap = 5;
    const fit = (cols, rows, width, height, ratio) => {
      let w = Math.min((width - (cols - 1) * gap) / cols, 96);
      let h = Math.min((height - (rows - 1) * gap) / rows, 110);
      if (w > h * ratio[1]) w = h * ratio[1];
      if (h > w * ratio[0]) h = w * ratio[0];
      return { cols, rows, w: Math.floor(w), h: Math.floor(h) };
    };
    const down = fit(4, places, area.width, area.height - MARK - 8, [0.95, 2.8]);
    const across = fit(places, 4, area.width - MARK, area.height - 8, [1.5, 0.95]);
    const readable = (f, tall) => (tall ? Math.min(f.w * 0.62, f.h * 0.4) : Math.min(f.h * 0.66, f.w * 0.34));
    const tall = readable(across, true) > readable(down, false);
    const { w, h } = tall ? across : down;
    const style = $('table').style;

    $('table').classList.toggle('tall', tall);
    $('table').classList.add('no-motion');
    style.setProperty('--w', `${w}px`);
    style.setProperty('--h', `${h}px`);
    style.setProperty('--f', `${readable({ w, h }, tall)}px`);
    style.width = `${tall ? MARK + places * (w + gap) - gap : 4 * (w + gap) - gap}px`;
    style.height = `${tall ? 4 * (h + gap) - gap : MARK + places * (h + gap) - gap}px`;
    place = game.table.map((_, at) => {
      const line = Math.floor(at / places);
      const n = at % places;
      return tall ? [MARK + n * (w + gap), line * (h + gap)] : [line * (w + gap), MARK + n * (h + gap)];
    });
    document.querySelectorAll('.mark').forEach((el, line) => {
      el.style.width = `${tall ? MARK - 6 : w}px`;
      el.style.height = `${tall ? h : MARK - 4}px`;
      el.style.setProperty('--x', `${tall ? 0 : line * (w + gap)}px`);
      el.style.setProperty('--y', `${tall ? line * (h + gap) : 0}px`);
    });
    let g = 0;
    game.table.forEach((card, at) => {
      const el = card === L.GAP ? gaps[g++] : cards[card];
      el.style.setProperty('--x', `${place[at][0]}px`);
      el.style.setProperty('--y', `${place[at][1]}px`);
    });
    void $('table').offsetWidth; // apply the new places before motion is switched on again
    $('table').classList.remove('no-motion');
  }

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('reshuffle').addEventListener('click', reshuffle);
  $('hint').addEventListener('click', hint);
  new ResizeObserver(relayout).observe($('stage'));
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    if (e.key.toLowerCase() === 'u') undo();
    else if (e.key.toLowerCase() === 'h') hint();
  });

  shell.applySettings();
  const saved = shell.saved;
  if (saved && saved.table) {
    startLevel(saved.level, { table: saved.table, history: saved.history, moves: saved.moves, used: saved.used });
  } else startLevel(saved ? saved.level : shell.progress.unlocked);
})();
