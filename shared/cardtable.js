/*
 * The table in the kitchen where the player sits down with three of the family. It deals, shows, waits for the player,
 * lets the others think beside the page and brings everybody to life. Rules, faces and words come from the game:
 *
 * createCardTable({ store, aim, over(scores, deals) -> winners or null, face(card), name(card), sort(hand, s),
 *   lying(s) -> cards on the table, pause(before, m, after) -> { cards, to } a finished trick, ask(s) -> { text, options, grid },
 *   aside(s) -> said without coming to the table, lifted(s), marked(s) -> cards in the hand, yours(s, table), rows: two rows of cards,
 *   quiet(s, m?) -> whether nothing is to be seen of it, events(before, m, after, seat, table), board(s), tell(s), tag(s, seat), result(s) -> { gains, title, text }, why(s, card) })
 * With `school: { deal(random), advise(s, move, name), remark(before, m, after, seat, name), open(hand) }` the table also has
 * `learn()`: one deal with open cards, outside all scores, in which somebody explains what happens.
 * `Logic` brings deal(dealer, random), turn, moves, go, view, copy and what cardmind.js needs. Seat 0 is the player.
 * A place on the table counts in card widths from its middle.
 */
(function (root) {
  'use strict';

  const F = root.Family;
  // Who stays out makes the four levels: the weakest company first.
  const OUT = ['eagle', 'hedgehog', 'mouse', 'rabbit'];
  const SKILL = { rabbit: { games: 0, slip: 0.18 }, mouse: { games: 14, bold: 0.7, slip: 0.03 }, hedgehog: { games: 70 }, eagle: { games: 220 } };
  const PACE = { rabbit: 520, mouse: 420, hedgehog: 780, eagle: 700 };
  const SPOT = [[0, 0.6], [0.84, 0.02], [0, -0.6], [-0.84, -0.02]];

  root.createCardTable = function (o) {
    const G = root.Logic;
    const Sound = root.Sound;
    const $ = (id) => document.getElementById(id);
    const calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let game = null; // { level, state, scores, deals, dealer, past: [states before the player's moves], helped, before }
    let token = 0; // changes whenever what is going on has to stop
    let busy = false;
    let hinted = null;
    let raised = null;
    let size = {};
    let people = []; // seat -> { who, el, here }
    const els = new Map();
    let kept = null; // the evening that waits while one learns
    let lesson = 0; // counts what the teacher has said

    const shell = root.createShell({
      store: o.store,
      unit: o.unit || ['deal', 'deals'],
      higher: !!o.higher,
      names: OUT.map((w) => `Without ${F.SHORT[w]}`),
      done: o.done || 'You win in',
      settings: { fast: false, ...o.settings },
      onLevel: (n) => begin(fresh(n)),
    });
    const { settings } = shell.progress;
    const pace = () => (settings.fast ? 0.45 : 1);
    const wait = (ms) => new Promise((done) => setTimeout(done, ms * pace()));
    const party = (level) => { const [left, top, right] = F.ORDER.filter((w) => w !== OUT[level - 1]); return [null, right, top, left]; };
    const nameOf = (seat) => (seat ? F.SHORT[people[seat].who] : 'You');
    const fullName = (seat) => (seat ? F.NAMES[people[seat].who] : 'You');

    function fresh(level, before = null) {
      const dealer = Math.floor(Math.random() * 4);
      return { level, state: G.deal(dealer, Math.random, null), scores: [0, 0, 0, 0], deals: 0, dealer, past: [], helped: 0, before };
    }

    const score = () => (o.score ? o.score(game.scores) : game.deals);

    /* ---------- The others think beside the page ---------- */

    let worker = null;
    let questions = 0;
    const answers = new Map();
    try {
      const text = `const G=(${root.LogicText})();const decide=(${root.CardMindText})();onmessage=(e)=>{const{id,view,seat,how}=e.data;postMessage({id,move:decide(G,view,seat,how)})}`;
      worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
      worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.move); };
      worker.onerror = () => { worker = null; for (const [id, done] of answers) { answers.delete(id); done(null); } };
    } catch (e) { worker = null; }
    function think(seat, how) {
      const view = G.view(game.state, seat);
      const self = () => root.CardMind(G, view, seat, { ...how, ms: 300 });
      if (!worker) return Promise.resolve(self());
      return new Promise((done) => { const id = ++questions; answers.set(id, (m) => done(m === null ? self() : m)); worker.postMessage({ id, view, seat, how }); });
    }

    /* ---------- The room ---------- */

    const stage = $('stage');
    stage.innerHTML = `<div id="wall"></div><div id="view">${F.view()}</div><div id="stove">${F.stove()}</div><div id="chair">${F.chair()}</div><div id="rest"></div><div id="slate"></div>
      <div id="wood"></div><div id="family"></div><div id="cards" role="group" aria-label="Table"></div><div id="tags"></div><div id="ask" hidden></div>`;
    function seatPeople() {
      const list = party(game.level);
      $('family').replaceChildren();
      $('tags').replaceChildren();
      people = list.map((who, seat) => {
        const tag = document.createElement('div');
        tag.className = `tag${seat % 2 ? ' beside' : ''}`;
        $('tags').append(tag);
        if (!who) return { who, tag };
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'seat';
        el.setAttribute('aria-label', F.NAMES[who]);
        el.innerHTML = `${F.picture(who)}`;
        const bubble = document.createElement('div');
        bubble.className = `bubble at${seat}`;
        bubble.hidden = true;
        el.addEventListener('click', () => { if (people[seat].home && who === 'hedgehog') { feel(seat, 'wow', 900); } else feel(seat, 'happy', 900); say(seat, 'tap', 1); });
        $('family').append(el);
        $('tags').append(bubble);
        return { who, el, tag, bubble, person: el.firstElementChild, here: who !== 'rabbit' && who !== 'hedgehog', held: -1 };
      });
      const out = OUT[game.level - 1];
      $('rest').innerHTML = `${F.picture(out)}${out === 'eagle' ? F.paper() : ''}`;
      $('rest').className = `rest-${out}`;
      $('rest').firstElementChild.dataset.mood = { hedgehog: 'sleep', rabbit: 'cook', eagle: 'idle', mouse: 'wow' }[out];
      $('chair').hidden = list[1] !== 'hedgehog';
    }

    function measure() {
      const box = stage.getBoundingClientRect();
      const [W, H] = [box.width, box.height];
      const flat = W > H * 1.15;
      const P = Math.min(W * 0.32, H * (flat ? 0.3 : 0.215), 170);
      const top = P * 1.04 + 2;
      const hw = Math.min(W / 5.3, H * (flat ? 0.27 : 0.19) / 1.42, 104);
      const hh = hw * 1.42;
      const side = flat ? Math.max(0.12 * W, P * 0.5) : P * 0.46;
      const rows = o.rows && !flat ? 2 : 1;
      const low = H - hh * (rows > 1 ? 1.56 : 1) - 14;
      const down = top + (flat ? P * 0.62 : Math.max(P * 0.72, (low - top) * 0.42));
      const seats = [[W / 2, H], [W - side, down], [W / 2, top], [side, down]];
      const tw = flat ? Math.min(W * 0.13, (low - top - 16) / 1.75, 92) : Math.min(W * 0.18, (low - top) / 3.1, 92);
      size = { W, H, P, flat, rows, top, hw, hh, tw, seats, low, side, middle: [W / 2, (top + 14 + low) / 2 + 4] };
      const s = stage.style;
      for (const [k, v] of Object.entries({ P, top, hw, tw, low })) s.setProperty(`--${k}`, `${v.toFixed(1)}px`);
      s.setProperty('--sideY', `${seats[1][1].toFixed(1)}px`);
      s.setProperty('--sideX', `${side.toFixed(1)}px`);
    }
    const homeOf = (who) => (who === 'rabbit' ? [size.side + size.P * 0.42, size.top + size.P * 0.02] : null);
    function standAll() {
      people.forEach((p, seat) => {
        const [x, y] = size.seats[seat];
        if (seat) {
          const away = !p.here && homeOf(p.who);
          const [px, py] = away || [x, y];
          p.el.style.transform = `translate(${px - size.P / 2}px, ${py - size.P * 1.208}px) scale(${away ? 0.82 : 1})`;
          p.el.classList.toggle('stove-side', !!away);
          p.bubble.classList.toggle('away', !!away);
        }
        p.tag.style.setProperty('--open', `${Math.round(size.W * (seat % 2 ? 0.31 : 0.5))}px`);
        p.tag.style.transform = seat % 2 ? `translate(${seat === 1 ? size.W - 5 : 5}px, ${y - 4}px)${seat === 1 ? ' translate(-100%, 0)' : ''}` : seat ? `translate(${x}px, ${y - 4}px) translate(-50%, 0)` : size.flat ? `translate(${size.P * 1.2 + 8}px, ${size.low + 8}px) translate(0, -100%)` : `translate(${size.W / 2}px, ${size.low}px) translate(-50%, -100%)`;
      });
    }

    /* ---------- Moods and words ---------- */

    const rests = (p) => (p.here ? 'idle' : p.who === 'rabbit' ? 'cook' : 'sleep');
    function feel(seat, mood, ms = 0) {
      const p = people[seat];
      if (!p.person) return;
      clearTimeout(p.mood);
      p.person.dataset.mood = mood;
      if (ms) p.mood = setTimeout(() => { p.person.dataset.mood = rests(p); }, ms);
    }
    /** `what` is one of the subjects in family.js or a sentence; `chance` keeps them from chattering all the time. */
    function say(seat, what, chance = 1) {
      const p = people[seat];
      if (!p.bubble || Math.random() > chance * (settings.fast && chance < 1 ? 0.3 : 1)) return;
      const text = F.WORDS[p.who][what] ? F.talk(p.who, what) : what;
      p.bubble.textContent = text;
      p.bubble.hidden = false;
      clearTimeout(p.quiet);
      p.quiet = setTimeout(() => { p.bubble.hidden = true; }, 1500 + text.length * 45);
      Sound.plink({ rabbit: 620, hedgehog: 190, eagle: 300, mouse: 1050 }[p.who] * (0.95 + Math.random() * 0.1), 0.07);
    }
    async function come(seat) {
      const p = people[seat];
      look(seat);
      if (p.here) { feel(seat, 'think'); return; }
      p.here = true;
      if (p.who === 'hedgehog') { feel(seat, 'wow'); say(seat, 'come', 0.4); await wait(420); } else {
        say(seat, 'come', 0.4);
        p.person.dataset.mood = 'wow';
        p.el.classList.add('hurry');
        standAll();
        await wait(520);
        p.el.classList.remove('hurry');
      }
      feel(seat, 'think');
    }
    function leave(seat) {
      const p = people[seat];
      if (!seat || !p.here) return;
      if (p.who !== 'rabbit' && p.who !== 'hedgehog') return;
      clearTimeout(p.leaving);
      p.leaving = setTimeout(() => {
        if (G.turn(game.state) === seat || game.state.phase === 'done') return;
        p.here = false;
        if (p.person.dataset.mood === 'idle' || p.person.dataset.mood === 'think') feel(seat, rests(p)); else feel(seat, p.person.dataset.mood, 700);
        say(seat, 'go', 0.12);
        standAll();
      }, 1100 * pace());
    }
    /** Everybody looks at the one whose turn it is. */
    function look(at) {
      people.forEach((p, seat) => {
        if (!seat) return;
        const [a, b] = [size.seats[seat], size.seats[at]];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const [x, y] = seat === at ? [0, 2.5] : [((b[0] - a[0]) / d) * 2.6, ((b[1] - a[1]) / d) * 2.2];
        p.person.style.setProperty('--lx', `${x.toFixed(1)}px`);
        p.person.style.setProperty('--ly', `${y.toFixed(1)}px`);
        p.tag.classList.toggle('turn', seat === at);
      });
      people[0].tag.classList.toggle('turn', at === 0);
    }

    /* ---------- Cards ---------- */

    function cardOf(id) {
      let el = els.get(id);
      if (el) return el;
      el = document.createElement('button');
      el.type = 'button';
      el.className = 'card fresh';
      el.innerHTML = (typeof id === 'number' ? o.face(id) : '') + root.Deck.back;
      el.dataset.card = id;
      el.addEventListener('click', () => tap(id));
      els.set(id, el);
      $('cards').append(el);
      return el;
    }
    function put(el, x, y, r, w, z) {
      el.style.transform = `translate(${(x - size.hw / 2).toFixed(1)}px, ${(y - size.hh / 2).toFixed(1)}px) rotate(${r}deg) scale(${(w / size.hw).toFixed(3)})`;
      el.style.zIndex = z;
    }
    const seatPoint = (seat) => [size.seats[seat][0], size.seats[seat][1] - (seat ? size.P * 0.18 : size.hh * 0.6)];
    const tablePoint = (c) => (size.flat && c.flat ? [size.middle[0] + c.flat[0] * size.tw, size.middle[1] + 6 + c.flat[1] * size.tw] : [size.middle[0] + c.x * size.tw, size.middle[1] + c.y * size.tw]);
    function handPoint(i, n) {
      if (size.rows > 1 && n > 6) { // the first half stands behind the second
        const back = Math.floor(n / 2);
        const [k, m] = i < back ? [i, back] : [i - back, n - back];
        const step = Math.min(size.hw + 5, (size.W - size.hw - 4) / Math.max(1, m - 1));
        return [size.W / 2 + (k - (m - 1) / 2) * step, size.H - size.hh * (i < back ? 1.06 : 0.5) - 4, step];
      }
      const step = Math.min(size.hw + 5, (size.W - size.hw - 4) / Math.max(1, n - 1));
      const x = size.W / 2 + (i - (n - 1) / 2) * step;
      return [x, size.H - size.hh / 2 - 4, step];
    }
    /** Brings every card to its place; new ones come from the seat that plays them. */
    function arrange(lying, from = null) {
      const s = game.state;
      const wanted = new Set();
      const hand = o.sort(s.hands[0], s);
      const yours = !busy && G.turn(s) === 0 && !(o.ask && o.ask(s) && !o.ask(s).cards);
      const can = yours ? new Set(G.moves(s)) : null;
      const later = [];
      const lifted = o.lifted && !busy ? o.lifted(s) : [];
      const pile = lying.find((c) => c.card === 'stock');
      const set = (id, x, y, r, w, z, start) => {
        wanted.add(id);
        const isNew = !els.has(id);
        const el = cardOf(id);
        if (isNew && start && !calm) {
          put(el, start[0], start[1], 0, w * 0.6, z);
          later.push(() => { el.classList.remove('fresh'); put(el, x, y, r, w, z); });
        } else { el.classList.remove('fresh'); put(el, x, y, r, w, z); }
        return el;
      };
      hand.forEach((id, i) => {
        const [x, y, step] = handPoint(i, hand.length);
        const up = raised === id || hinted === id || lifted.includes(id);
        const el = set(id, x, y - (up ? size.hh * 0.16 : 0), 0, size.hw, 100 + i, pile ? tablePoint(pile) : seatPoint(game.dealer));
        el.style.setProperty('--delay', `${i * 35}ms`);
        el.className = `card hand${el.classList.contains('fresh') ? ' fresh' : ''}${can && !can.has(id) ? ' dim' : ''}${hinted === id ? ' hint' : ''}${o.marked && o.marked(s).includes(id) ? ' mark' : ''}${step < size.hw * 0.7 ? ' tight' : ''}`;
        el.tabIndex = yours ? 0 : -1;
        el.setAttribute('aria-label', `${o.name(id)}${can && !can.has(id) ? ', not now' : ''}`);
        el.setAttribute('aria-hidden', 'false');
      });
      lying.forEach((c, i) => {
        const [x, y] = tablePoint(c);
        const el = set(c.card, x, y, c.r || 0, size.tw * (c.w || 1), 10 + i, from === null ? null : seatPoint(from));
        el.className = `card${el.classList.contains('fresh') ? ' fresh' : ''}${c.back ? ' back-up' : ''}${c.mark ? ' mark' : ''}${c.tap ? ' tap' : ''}${hinted !== null && o.moveOf && o.moveOf(s, c.card) === hinted ? ' hint' : ''}`;
        if (c.text !== undefined) el.dataset.text = c.text;
        el.tabIndex = c.tap ? 0 : -1;
        el.setAttribute('aria-label', c.back ? c.label || 'Card' : o.name(c.card));
      });
      if (later.length) { $('cards').getBoundingClientRect(); for (const go of later) go(); }
      for (const [id, el] of els) if (!wanted.has(id)) { els.delete(id); el.classList.add('gone'); setTimeout(() => el.remove(), 260); }
      people.forEach((p, seat) => {
        if (!seat) return;
        const n = s.hands[seat].length;
        if (p.held !== n) { p.held = n; p.person.querySelector('.cards').innerHTML = n ? F.fan(Math.min(n, 13)) : ''; }
      });
    }
    async function collect(cards, to) {
      const [x, y] = seatPoint(to);
      for (const c of cards) {
        const el = els.get(c.card);
        if (!el || game.state.hands[0].includes(c.card)) continue;
        els.delete(c.card);
        put(el, x, y, 0, size.tw * 0.3, 5);
        el.classList.add('gone');
        setTimeout(() => el.remove(), 400);
      }
      await wait(calm ? 0 : 260);
    }

    /* ---------- What is to be seen beside the cards ---------- */

    function show(from = null) {
      const s = game.state;
      arrange(o.lying(s), from);
      marks();
      shell.setMoves(score());
      panel();
      $('undo').disabled = !game.past.length && !game.before;
      $('restart').disabled = !game.deals && !game.past.length;
      $('hint').disabled = busy || G.turn(s) !== 0;
    }
    function marks() {
      const s = game.state;
      $('slate').innerHTML = o.board(s);
      people.forEach((p, seat) => {
        const more = o.tag ? o.tag(s, seat) : '';
        const [cls, text] = Array.isArray(more) ? more : ['', more];
        const cards = game.school && seat ? `<em>${o.school.open(s.hands[seat])}</em>` : '';
        p.tag.innerHTML = `<b>${nameOf(seat)}</b> ${game.school ? '' : `<span>${game.scores[seat]}</span>`}${text ? `<small class="${cls}">${text}</small>` : ''}${cards}`;
      });
    }
    function panel() {
      const s = game.state;
      const box = $('ask');
      const q = s.phase === 'done' ? null : !busy && G.turn(s) === 0 && o.ask ? o.ask(s) : null;
      if (s.phase === 'done') return;
      box.hidden = !q;
      if (!q) return;
      box.className = `${q.grid ? 'grid' : ''}${q.low ? ' low' : ''}`;
      box.style.setProperty('--cols', q.grid || 1);
      box.innerHTML = q.text ? `<p>${q.text}</p>` : '';
      const row = document.createElement('div');
      for (const option of q.options) {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = option.html || option.label;
        b.setAttribute('aria-label', option.label);
        b.disabled = !!option.off;
        b.className = `${option.cls || ''}${hinted !== null && hinted === option.move ? ' hint' : ''}`;
        b.addEventListener('click', () => play(option.move));
        row.append(b);
      }
      box.append(row);
    }
    function tell(text = '') { shell.say(text || o.tell(game.state, nameOf)); }

    /* ---------- The first deal, with a teacher ---------- */

    function teach(text) { lesson++; $('teach').lastElementChild.textContent = text; shell.announce(text); }
    async function advise(mine) {
      const s = game.state;
      const before = lesson;
      const move = await think(0, { games: 160, ms: 900 });
      if (token === mine && lesson === before && move !== null) teach(o.school.advise(s, move, nameOf));
    }
    function learn() {
      if (!game.school) kept = game;
      begin({ ...fresh(1), state: o.school.deal(Math.random), dealer: 3, school: true });
      teach('I show you everybody’s cards, just this once. And I tell you what I would do. But you decide!');
      lesson--;
    }
    if (o.school) {
      const strip = document.createElement('div');
      strip.id = 'teach';
      strip.hidden = true;
      strip.innerHTML = `${F.picture('hedgehog')}<p></p>`;
      document.querySelector('footer').prepend(strip);
    }

    /* ---------- The game ---------- */

    const table = { say, feel, name: nameOf, full: fullName, sound: Sound, people: () => people, tell };

    function begin(next) {
      token++;
      busy = false;
      hinted = raised = null;
      const same = game && people.length && game.level === next.level;
      game = next;
      shell.enter(game.level);
      if (!same) seatPeople();
      if (o.school) { $('teach').hidden = !game.school; shell.setTitle(game.school ? 'First deal' : ''); }
      people.forEach((p, seat) => { if (seat) { p.here = p.who !== 'rabbit' && p.who !== 'hedgehog'; clearTimeout(p.leaving); feel(seat, rests(p)); p.bubble.hidden = true; } });
      measure();
      standAll();
      $('ask').hidden = true;
      for (const [, el] of els) el.remove();
      els.clear();
      run();
    }
    function save() { if (!game.school) shell.save({ ...game, past: game.past.slice(-14), before: null }); }

    async function run() {
      const mine = ++token;
      for (;;) {
        const s = game.state;
        const seat = G.turn(s);
        busy = seat !== 0;
        look(Math.max(0, seat));
        show();
        save();
        tell();
        if (seat < 0) { await dealOver(mine); return; }
        if (seat === 0) { if (o.yours) o.yours(s, table); if (game.school) advise(mine); return; }
        const { who } = people[seat];
        let move = null;
        if (o.quiet && o.quiet(s)) { // nobody needs to come to the table just to say nothing
          move = await think(seat, SKILL[who]);
          if (token !== mine) return;
          if (o.quiet(s, move)) { G.go(s, move); continue; }
        }
        if (o.aside && o.aside(s)) look(seat); else await come(seat); // some things are said from the stove
        if (token !== mine) return;
        const start = performance.now();
        if (move === null) move = await think(seat, SKILL[who]);
        if (token !== mine) return;
        await wait(Math.max(60, PACE[who] - (performance.now() - start)));
        if (token !== mine) return;
        await perform(move, mine);
        if (token !== mine) return;
      }
    }
    async function perform(move, mine) {
      const before = G.copy(game.state);
      const seat = G.turn(before);
      G.go(game.state, move);
      const after = game.state;
      hinted = raised = null;
      busy = true;
      const pause = o.pause ? o.pause(before, move, after) : null;
      if (seat) feel(seat, rests(people[seat]));
      const words = o.words ? o.words(before, move, after, seat, nameOf) : '';
      arrange(pause ? pause.cards : o.lying(after), seat);
      marks();
      $('ask').hidden = true;
      if (words) shell.announce(words);
      o.events(before, move, after, seat, table);
      leave(seat);
      const remark = game.school ? o.school.remark(before, move, after, seat, nameOf) : '';
      if (remark) { teach(remark); await new Promise((done) => setTimeout(done, 700 + remark.length * 32)); if (token !== mine) return; }
      if (pause) {
        await wait(pause.ms || 1000);
        if (token !== mine) return;
        if (pause.to >= 0) { Sound.whoosh(); await collect(pause.cards, pause.to); }
      } else await wait(seat ? 240 : 160);
    }
    async function play(move) {
      if (busy || G.turn(game.state) !== 0) return;
      game.past.push(G.copy(game.state));
      if (game.past.length > 30) game.past.shift();
      busy = true;
      const mine = ++token;
      await perform(move, mine);
      if (token === mine) run();
    }
    function tap(card) {
      const s = game.state;
      if (busy || G.turn(s) !== 0 || (o.ask && o.ask(s) && !o.ask(s).cards)) return;
      const move = o.moveOf ? o.moveOf(s, card) : card;
      if (move === null || !G.moves(s).includes(move)) {
        const el = els.get(card);
        if (el) { el.classList.remove('no'); el.getBoundingClientRect(); el.classList.add('no'); }
        Sound.nope();
        tell(o.why(s, card, nameOf));
        return;
      }
      // Narrow cards are lifted first, so that no neighbour is played by mistake.
      const tight = s.hands[0].includes(card) && handPoint(0, s.hands[0].length)[2] < Math.min(44, size.hw * 0.7);
      if (tight && raised !== card) { raised = card; Sound.pick(); arrange(o.lying(s)); return; }
      play(move);
    }

    /** The end of a deal: who won, what it brings, and the next one. */
    async function dealOver(mine) {
      const s = game.state;
      const { gains, title, text } = o.result(s, nameOf, game.scores);
      if (game.school) {
        const box = $('ask');
        box.hidden = false;
        box.className = 'report';
        box.innerHTML = `<h2>${title}</h2><p>${text}</p><div><button type="button">Once more</button><button type="button" class="main">Play for real</button></div>`;
        const [again, go] = box.querySelectorAll('button');
        again.addEventListener('click', learn);
        go.addEventListener('click', () => begin(kept || fresh(1)));
        teach(gains[0] > 0 ? 'Well done! Now you know how it goes. The next time the cards stay hidden.' : 'Never mind, I lost my first hundred deals. Now you know how it goes!');
        if (gains[0] > 0) Sound.win(); else Sound.drop();
        [1, 2, 3].forEach((seat) => feel(seat, gains[seat] > 0 ? 'happy' : 'sad'));
        return;
      }
      people.forEach((p, seat) => { if (seat) { p.here = true; clearTimeout(p.leaving); } });
      standAll();
      if (!game.counted) { game.counted = true; game.deals++; gains.forEach((g, i) => { game.scores[i] += g; }); }
      const ends = o.over(game.scores, game.deals);
      const good = (seat) => (ends ? ends.includes(seat) : o.happy ? o.happy(s, seat) : gains[seat] > 0);
      [1, 2, 3].forEach((seat) => feel(seat, good(seat) ? 'happy' : people[seat].who === 'mouse' ? 'angry' : 'sad'));
      const talker = 1 + Math.floor(Math.random() * 3);
      say(talker, good(talker) ? 'win' : 'bad');
      if (good(0)) Sound.merge(9); else Sound.drop();
      marks();
      shell.setMoves(score());
      save();
      await wait(1100);
      if (token !== mine) return;
      if (ends && ends.includes(0)) {
        Sound.win();
        shell.buzz([20, 40, 60]);
        const with_ = ends.filter((x) => x).map(nameOf);
        const note = game.helped ? `${game.helped} ${game.helped === 1 ? 'hint' : 'hints'}` : '';
        $('ask').hidden = true;
        shell.finish(0, { note, say: `${text} ${with_.length ? `You win the evening together with ${with_.join(' and ')}.` : 'The evening is yours!'}` });
        return;
      }
      const box = $('ask');
      box.hidden = false;
      box.className = 'report';
      const rows = [0, 1, 2, 3].map((seat) => `<li class="${good(seat) ? 'up' : ''}"><span>${nameOf(seat)}</span><span>${gains[seat] ? `${gains[seat] > 0 ? '+' : ''}${gains[seat]}` : ''}</span><b>${game.scores[seat]}</b></li>`).join('');
      box.innerHTML = `<h2>${ends ? `${ends.map(nameOf).join(' and ')} ${ends.length > 1 ? 'win' : 'wins'} the evening` : title}</h2><p>${text}</p><ul>${rows}</ul><div><button type="button" class="main">${ends ? 'New evening' : 'Next deal'}</button></div>`;
      const go = box.querySelector('.main');
      go.addEventListener('click', () => {
        if (ends) { begin(fresh(game.level)); return; }
        const dealer = (game.dealer + 1) % 4;
        begin({ ...game, state: G.deal(dealer, Math.random, s), dealer, past: [], counted: false, before: null });
      });
      go.focus({ preventScroll: true });
      shell.say(o.aim);
      shell.announce(`${title}. ${text}`);
    }

    function undo() {
      if (game.past.length) {
        const state = game.past.pop();
        if (game.counted) { const { gains } = o.result(game.state, nameOf, game.scores); game.deals--; gains.forEach((g, i) => { game.scores[i] -= g; }); game.counted = false; }
        begin({ ...game, state });
      } else if (game.before) begin(game.before); else return;
      Sound.drop();
    }
    function restart() {
      Sound.drop();
      if (game.school) { learn(); return; }
      begin(fresh(game.level, { ...game, before: null }));
    }
    /** The first press shows a good move, the second one plays it. */
    async function hint() {
      if (busy || G.turn(game.state) !== 0) return;
      if (hinted !== null) { game.helped++; play(hinted); return; }
      const mine = token;
      const move = await think(0, { games: 260, ms: 1200 });
      if (token !== mine) return;
      hinted = move;
      raised = null;
      show();
      tell(`${o.advice ? o.advice(game.state, move) : 'I’d play this one'}. Press Hint again to do it`);
    }

    $('undo').addEventListener('click', undo);
    $('restart').addEventListener('click', restart);
    $('hint').addEventListener('click', hint);
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
      const key = e.key.toLowerCase();
      if (key === 'u') undo(); else if (key === 'h') hint(); else if (key === 'arrowleft' || key === 'arrowright') {
        const list = [...stage.querySelectorAll('#ask:not([hidden]) button:not(:disabled)')];
        const hand = list.length ? list : o.sort(game.state.hands[0], game.state).map((c) => els.get(c)).concat([...els.values()].filter((el) => el.classList.contains('tap')));
        if (!hand.length) return;
        e.preventDefault();
        const at = hand.indexOf(document.activeElement);
        hand[at < 0 ? 0 : (at + (key === 'arrowleft' ? hand.length - 1 : 1)) % hand.length].focus({ preventScroll: true });
      }
    });
    function relayout() {
      if (!game) return;
      measure();
      standAll();
      if (!busy) arrange(o.lying(game.state));
    }
    const { saved } = shell;
    shell.applySettings();
    begin(saved && saved.state ? { helped: 0, past: [], ...saved } : fresh(saved ? saved.level : 1));
    new ResizeObserver(relayout).observe(stage);
    return { name: nameOf, refresh: () => { if (!busy) show(); }, game: () => game, load: begin, learn, pose: (moods) => { for (const seat of Object.keys(moods)) { people[seat].here = true; feel(+seat, moods[seat]); } standAll(); }, words: say, play, hint, busy: () => busy };
  };
  /** Where the cards of a trick lie. */
  root.createCardTable.trick = (list) => list.map((t) => ({ card: t.card, x: SPOT[t.seat][0], y: SPOT[t.seat][1], flat: [[0.42, 0.14], [1.3, 0], [-0.42, -0.14], [-1.3, 0]][t.seat], r: [2, 7, -3, -8][t.seat] }));
})(window);
