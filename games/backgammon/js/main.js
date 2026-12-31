/* The board, the game and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const TWO = L.RIVALS.length + 1; // number of the two player game
  const [LONG, SHORT] = [14.5, 9.6]; // the board, measured in stones

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  // A sun for the one who begins, a rain drop for the other: they differ in shape too.
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const picture = (inner) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100" width="200" height="200">${inner}</svg>`)}`;
  const STONES = {
    1: picture(`<circle r="49" fill="#e79a00"/><circle r="45" fill="#ffc021"/>${range(8).map((i) => `<path d="M-6-29L0-42 6-29z" fill="#fff3c4" transform="rotate(${i * 45})"/>`).join('')}<circle r="25" fill="#fff3c4"/><circle cx="-8" cy="-4" r="3.6" fill="#7a4a00"/><circle cx="8" cy="-4" r="3.6" fill="#7a4a00"/><path d="M-9 7q9 9 18 0" fill="none" stroke="#7a4a00" stroke-width="3.6" stroke-linecap="round"/>`),
    '-1': picture('<circle r="49" fill="#3b3fae"/><circle r="45" fill="#5a62e0"/><path d="M0-37C7-22 26-4 26 11A26 24 0 0 1-26 11C-26-4-7-22 0-37z" fill="#d5e4ff"/><circle cx="-8" cy="8" r="3.6" fill="#23256e"/><circle cx="8" cy="8" r="3.6" fill="#23256e"/><path d="M-7 18q7 7 14 0" fill="none" stroke="#23256e" stroke-width="3.6" stroke-linecap="round"/>'),
  };

  let game = null; // { level, seed, turns: [[[from, die], ...], ...], hints, before }
  let state = null; // the game now, see Logic.replay
  let picked = 0; // the place of the chosen stone
  let ways = new Map(); // where it can go
  let hinted = null; // a step
  let plan = []; // the rest of the hint
  let run = 0; // changes when something else begins, so old timers stop
  let asked = -1; // the `run` in which a hint was asked for
  let busy = false; // dice or stones are moving
  let wide = false;

  const shell = window.createShell({
    store: 'backgammon-v1',
    unit: ['turn', 'turns'],
    names: L.RIVALS.map((r) => r.name).concat('Two players'),
    done: 'Won in',
    settings: { dots: true, quick: false },
    onLevel: (number) => begin(fresh(number)),
    onSettings: () => { if (game) show(); },
  });
  const { settings } = shell.progress;

  const fresh = (level, before = null) => ({ level, seed: 1 + Math.floor(Math.random() * 2e9), turns: [[]], hints: 0, before });
  const two = () => game.level === TWO;
  const mine = () => !state.end && !busy && (two() || state.who === 1);
  const rival = () => L.RIVALS[game.level - 1];
  const nameOf = (who) => (two() ? (who > 0 ? 'Sun' : 'Rain') : who === 1 ? 'You' : rival().name);
  const own = () => state.sides[state.who];
  const other = () => state.sides[-state.who];
  const pause = (ms) => (reduced.matches ? Math.min(ms, 350) : settings.quick ? ms * 0.55 : ms);
  /** Does something later, unless the game went another way before that. */
  function later(ms, what) { const id = run; setTimeout(() => { if (id === run) what(); }, ms); }

  /* ---------- The computer thinks beside the page, so nothing stalls ---------- */

  const net = L.unpack(window.Brain);
  let worker = null;
  const answers = new Map();
  let questions = 0;
  try {
    const text = `const L=(${window.LogicText})();const net=L.unpack(${JSON.stringify(window.Brain)});onmessage=(e)=>{const{id,me,op,dice,how}=e.data;postMessage({id,result:L.think(me,op,dice,{...how,net:how.brain?net:null})})}`;
    worker = new Worker(URL.createObjectURL(new Blob([text], { type: 'text/javascript' })));
    worker.onmessage = (e) => { const done = answers.get(e.data.id); answers.delete(e.data.id); if (done) done(e.data.result); };
    worker.onerror = () => { worker = null; for (const [id, done] of answers) { answers.delete(id); done(); } };
  } catch (e) { worker = null; }

  function ask({ name, ...how }, done) {
    const at = run;
    const [me, op, dice] = [own(), other(), state.left];
    const answer = (result) => {
      if (run !== at) return;
      done(result === undefined ? L.think(me, op, dice, { ...how, net: how.brain ? net : null }) : result);
    };
    if (worker) { answers.set(++questions, answer); worker.postMessage({ id: questions, me, op, dice, how }); } else setTimeout(answer, 40);
  }

  /* ---------- The game ---------- */

  function begin(next) {
    run++;
    game = next;
    $('stones').replaceChildren();
    shell.enter(game.level);
    busy = false;
    after(!game.turns[game.turns.length - 1].length);
  }

  /** Shows how things stand and goes on: with the dice of a new turn, the next step or the next turn. */
  function after(rolled = false) {
    state = L.replay(game.seed, game.turns);
    picked = 0;
    hinted = null;
    if (rolled) plan = [];
    busy = rolled;
    show();
    shell.save({ ...game });
    if (!rolled) { go(); return; }
    Sound.plink(240, 0.05);
    later(90, () => Sound.plink(320, 0.05));
    $('dice').classList.remove('rolling');
    void $('dice').offsetWidth;
    $('dice').classList.add('rolling');
    const first = game.turns.length === 1;
    shell.say(first ? `${nameOf(state.who)} ${!two() && state.who === 1 ? 'have' : 'has'} the higher die and ${!two() && state.who === 1 ? 'begin' : 'begins'}` : `${nameOf(state.who)}: ${state.dice.join(' and ')}`);
    later(pause(first ? 1500 : 620), () => { busy = false; mark(); go(); });
  }

  function go() {
    tell();
    if (state.end) return;
    if (!state.steps.length) {
      busy = true;
      mark();
      const stuck = !game.turns[game.turns.length - 1].length;
      if (stuck) { tell(`${nameOf(state.who)} can’t move with ${state.dice.join(' and ')}`); shell.announce($('status').textContent); }
      later(stuck ? 1700 : pause(430), () => { game.turns.push([]); after(true); });
      return;
    }
    if (mine()) { announceDice(); return; }
    ask(rival(), (result) => {
      busy = true;
      const list = result.steps.slice();
      later(pause(240), function next() {
        const s = list.shift();
        step(s, () => { if (list.length && !state.end) later(pause(380), next); else { busy = false; if (state.end) finish(); else go(); } });
      });
    });
  }

  let told = '';
  function announceDice() {
    const text = `${nameOf(state.who)}: ${state.left.join(' and ')}`;
    if (text + game.turns.length !== told) shell.announce(text);
    told = text + game.turns.length;
  }

  const placeName = (p) => (p === 25 ? 'the bar' : p ? `point ${p}` : 'home');

  /** Moves one stone and lets the next thing wait until it is there. */
  function step(s, done) {
    run++; // answers to older questions no longer count
    const hit = s.to && other()[25 - s.to] === 1;
    const who = state.who;
    game.turns[game.turns.length - 1].push([s.from, s.die]);
    state = L.replay(game.seed, game.turns);
    picked = 0;
    hinted = null;
    show();
    shell.save({ ...game });
    if (s.to) Sound.drop(); else Sound.pop(3);
    if (hit) later(120, () => Sound.merge(3));
    shell.buzz(hit ? 25 : 9);
    shell.announce(`${nameOf(who)}: ${placeName(s.from)} to ${placeName(s.to)}${hit ? ', and hits a stone' : ''}`);
    later(pause(130), done);
  }
  function walk(steps) {
    const list = steps.slice();
    busy = true;
    (function next() {
      step(list.shift(), () => { if (list.length && !state.end) later(pause(150), next); else { busy = false; if (state.end) finish(); else { mark(); go(); } } });
    })();
  }

  /** First a stone, then where it goes. */
  function tap(p) {
    if (!mine()) return;
    if (picked && ways.has(p) && p !== picked) { plan = []; walk(ways.get(p)); return; }
    if (picked === p) { picked = 0; mark(); return; }
    picked = 0;
    if (pick(p)) return;
    if (p && own()[p]) {
      Sound.nope();
      tell(own()[25] ? 'First bring back the stone in the middle' : 'This one can’t move with these dice');
    }
    mark();
  }
  function pick(p) {
    if (!state.steps.some((s) => s.from === p)) return false;
    picked = p;
    ways = L.reach(own(), other(), state.left, p);
    hinted = null;
    Sound.pick();
    tell();
    mark();
    return true;
  }

  function tell(text = '') {
    if (text) shell.say(text);
    else if (state.end) shell.say(two() ? `${nameOf(state.end)} wins!` : state.end === 1 ? 'You win!' : `The ${rival().name.toLowerCase()} wins. Undo or restart to try again`);
    else if (!two() && state.who !== 1) shell.say(`The ${rival().name.toLowerCase()} plays ${state.dice.join(' and ')}`);
    else if (!state.steps.length) return;
    else {
      const what = own()[25] ? 'bring your stone back in' : state.steps.some((s) => !s.to) ? 'bring stones home' : game.turns.length < 5 ? 'tap a stone, then where it goes' : 'your move';
      shell.say(two() ? `${nameOf(state.who)}: ${what === 'your move' ? 'move' : what}` : what[0].toUpperCase() + what.slice(1));
    }
  }

  function finish() {
    tell();
    if (!two() && state.end !== 1) { Sound.nope(); shell.announce($('status').textContent); return; }
    Sound.win();
    shell.buzz([20, 40, 60]);
    if (two()) { shell.announce($('status').textContent); return; }
    const { name } = rival();
    const left = L.pips(state.sides[-1]);
    const note = `${left} steps ahead${game.hints ? `, ${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : ''}`;
    later(1500, () => shell.finish(0, { note, say: `You beat the ${name.toLowerCase()}!${game.level < L.RIVALS.length ? ` Now try the ${L.RIVALS[game.level].name.toLowerCase()}.` : ' Nobody here plays better.'}` }));
  }
  const whose = (n) => (n % 2 ? -1 : 1) * L.replay(game.seed, [[]]).who;
  const turnsOf = (who) => game.turns.filter((turn, n) => whose(n) === who && turn.length).length;

  /** Takes back one step of this turn, or goes back to the last turn. The dice stay as they were. */
  function undo() {
    const n = game.turns.length - 1;
    if (!canUndo()) {
      if (!game.before) return;
      Sound.flip();
      begin(game.before);
      return;
    }
    run++;
    busy = false;
    plan = [];
    if (game.turns[n].length && (two() || whose(n) === 1)) game.turns[n].pop();
    else {
      do game.turns.pop(); while (game.turns.length > 1 && !(game.turns[game.turns.length - 1].length && (two() || whose(game.turns.length - 1) === 1)));
      game.turns[game.turns.length - 1].pop();
    }
    Sound.flip();
    after();
  }
  const canUndo = () => game.turns.some((turn, n) => turn.length && (two() || whose(n) === 1));
  /** The game that was going on can be brought back with undo. */
  function restart() {
    if (!canUndo()) return;
    Sound.flip();
    begin(fresh(game.level, { ...game, before: null }));
  }
  /** The first press shows a good step, the second one plays it. */
  function hint() {
    if (!mine() || asked === run) return;
    if (hinted) { const s = hinted; game.hints++; plan.shift(); walk([s]); return; }
    const show = () => {
      hinted = plan[0];
      picked = 0;
      mark();
      tell('Press Hint again to play this');
      shell.announce(`Hint: ${placeName(hinted.from)} to ${placeName(hinted.to)}. Press Hint again to play it.`);
    };
    if (plan.length && state.steps.some((s) => s.from === plan[0].from && s.die === plan[0].die)) { show(); return; }
    tell('Thinking…');
    asked = run;
    ask({ brain: true, ahead: 1 }, (result) => { asked = -1; if (!mine() || picked) return; plan = result.steps.slice(); show(); });
  }

  /* ---------- Showing ---------- */

  /** The middle of a stone, in stones along the board and across it. `p` is counted by its owner. */
  function spot(who, p, i, n) {
    const near = who > 0 ? 1 : -1; // the sun goes home below, the rain above
    const deep = (many, gap) => i * Math.min(gap, 3.3 / Math.max(1, many - 1));
    let u;
    let v = 0.55 + deep(n, 0.86);
    let side = near;
    if (p === 0) { u = 13.95; v = 0.55 + deep(15, 1); } else if (p === 25) { u = 6.5; side = -near; } else {
      const q = who > 0 ? p : 25 - p;
      side = q < 13 ? 1 : -1;
      u = q < 7 ? 13.5 - q : q < 13 ? 12.5 - q : q < 19 ? q - 12.5 : q - 11.5;
    }
    return [u, side > 0 ? SHORT - v : v];
  }
  /** Upright the board is turned, so that home is below. */
  const turned = ([u, v]) => (wide ? [u, v] : [SHORT - v, u]);
  const at = (el, spotted) => { const [x, y] = turned(spotted); el.style.transform = `translate(calc(var(--u) * ${(x - 0.5).toFixed(3)}), calc(var(--u) * ${(y - 0.5).toFixed(3)}))`; };

  function drawBoard() {
    // Points are long leaves; the svg is drawn lying down and turned with the board.
    let art = '<rect x="6" y="0" width="1" height="9.6" fill="var(--bar)"/><rect x="13" y="0" width=".4" height="9.6" fill="var(--frame)"/><rect x="13.4" y="0" width="1.1" height="9.6" fill="var(--bar)"/>';
    for (let q = 1; q < 25; q++) {
      const [u] = spot(1, q, 0, 1);
      const below = q < 13;
      const leaf = '<path d="M0 0C-.62-1-.6-2.9 0-4.35C.6-2.9 .62-1 0 0z"/><path d="M0-.2V-3.8M0-1l-.3-.35M0-1l.3-.35M0-1.9l-.3-.35M0-1.9l.3-.35M0-2.8l-.2-.3M0-2.8l.2-.3" fill="none" stroke="var(--vein)" stroke-width=".06" stroke-linecap="round"/>';
      art += `<g transform="translate(${u} ${below ? 9.6 : 0})${below ? '' : ' rotate(180)'}" fill="var(--leaf-${q % 2 ? 'a' : 'b'})">${leaf}</g>`;
    }
    $('art').setAttribute('viewBox', wide ? '0 0 14.5 9.6' : '0 0 9.6 14.5');
    $('art').innerHTML = wide ? art : `<g transform="translate(9.6 0) rotate(90)">${art}</g>`;
    places.forEach((el, p) => {
      const [u] = p === 25 ? [6.5] : spot(1, p, 0, 1);
      const [y, high] = p === 25 || p === 0 ? [p ? 0 : SHORT / 2, SHORT / 2] : p < 13 ? [SHORT - 4.5, 4.5] : [0, 4.5];
      const box = wide ? [u - 0.5, y, 1, high] : [SHORT - y - high, u - 0.5, high, 1];
      ['left', 'top', 'width', 'height'].forEach((k, i) => { el.style[k] = `calc(var(--u) * ${box[i]})`; });
    });
  }

  // A button for each point, 0 is home and 25 the bar, as the one to move counts them only when read out.
  let cursor = 13;
  const places = Array.from({ length: 26 }, (_, p) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.addEventListener('click', () => { if (dragged) { dragged = false; return; } focusAt(p); tap(mapped(p)); });
    $('board').insertBefore(el, $('dice'));
    return el;
  });
  /** From how the sun counts to how the one to move counts. Bar and home are shared, both halves work. */
  const mapped = (p) => (p === 0 || p === 25 || state.who > 0 ? p : 25 - p);
  function focusAt(p) { places[cursor].tabIndex = -1; cursor = p; places[p].tabIndex = 0; }

  function show() {
    // Stones that can stay do, the others go to the places that are left.
    for (const who of [1, -1]) {
      const all = [...$('stones').children].filter((el) => +el.dataset.who === who);
      while (all.length < 15) { const el = document.createElement('div'); el.className = 'stone'; el.dataset.who = who; el.dataset.p = -1; el.innerHTML = `<img src="${STONES[who]}" alt="" draggable="false">`; $('stones').append(el); all.push(el); }
      const free = [];
      const need = [];
      state.sides[who].forEach((n, p) => {
        const here = all.filter((el) => +el.dataset.p === p).sort((a, b) => a.dataset.i - b.dataset.i);
        free.push(...here.slice(n));
        for (let i = 0; i < n; i++) if (here[i]) set(here[i], who, p, i, n); else need.push([p, i, n]);
      });
      free.push(...all.filter((el) => +el.dataset.p < 0));
      need.forEach(([p, i, n], k) => { const el = free[k]; set(el, who, p, i, n); el.style.zIndex = 40; });
    }
    $('who').replaceChildren(...[1, -1].map((who) => {
      const el = document.createElement('span');
      const img = new Image();
      const text = document.createElement('div');
      const steps = document.createElement('small');
      img.src = STONES[who];
      img.alt = '';
      steps.textContent = `${L.pips(state.sides[who])} steps`;
      text.append(nameOf(who), steps);
      el.append(img, text);
      el.classList.toggle('busy', state.end ? state.end === who : state.who === who);
      return el;
    }));
    const left = state.left.slice();
    const dice = state.dice[0] === state.dice[1] ? [...state.dice, ...state.dice] : state.dice;
    $('dice').replaceChildren(...dice.map((d, i) => {
      const el = document.createElement('div');
      el.className = `die${state.who < 0 ? ' rain' : ''}`;
      const k = left.indexOf(d);
      if (k < 0) el.classList.add('used'); else left.splice(k, 1);
      el.innerHTML = `<svg viewBox="0 0 30 30">${PIPS[d].map((s) => `<circle cx="${7 + 8 * (s % 3)}" cy="${7 + 8 * Math.floor(s / 3)}" r="3"/>`).join('')}</svg>`;
      const [x, y] = turned([(state.who > 0 ? 10 : 3) + (i - (dice.length - 1) / 2) * 1.2, SHORT / 2]);
      el.style.left = `calc(var(--u) * ${x - 0.49})`;
      el.style.top = `calc(var(--u) * ${y - 0.49})`;
      return el;
    }));
    $('undo').disabled = !canUndo() && !game.before;
    $('restart').disabled = !canUndo();
    shell.setMoves(two() ? Math.ceil(game.turns.length / 2) : turnsOf(1));
    mark();
  }
  const PIPS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  function set(el, who, p, i, n) {
    el.dataset.p = p;
    el.dataset.i = i;
    el.dataset.top = +(i === n - 1);
    el.style.zIndex = i + 1;
    at(el, spot(who, p, i, n));
  }

  /** What can be tapped now. */
  function mark() {
    const now = mine();
    const can = new Set(now ? state.steps.map((s) => s.from) : []);
    for (const el of $('stones').children) {
      const top = +el.dataset.who === state.who && el.dataset.top === '1';
      el.classList.toggle('can', top && settings.dots && !picked && !hinted && can.has(+el.dataset.p));
      el.classList.toggle('picked', top && now && !!picked && +el.dataset.p === picked);
    }
    places.forEach((el, p) => {
      const q = mapped(p);
      const to = now && !!picked && ways.has(q);
      const count = (side, k) => state.sides[side][side > 0 ? k : k === 0 || k === 25 ? k : 25 - k];
      el.classList.toggle('to', to);
      el.classList.toggle('hint', now && !!hinted && (q === hinted.from || q === hinted.to));
      el.tabIndex = p === cursor ? 0 : -1;
      const what = [1, -1].filter((side) => count(side, p)).map((side) => `${count(side, p)} ${side > 0 ? 'sun' : 'rain'}`).join(', ');
      el.setAttribute('aria-label', `${placeName(q)}: ${what || 'empty'}${picked && q === picked ? ', chosen' : to ? ', possible' : can.has(q) ? ', can move' : ''}`);
    });
    $('hint').disabled = !now;
  }

  /* ---------- Dragging works too ---------- */

  let drag = null; // { id, x, y, el }
  let dragged = false;
  const placeAt = (e) => places.findIndex((el) => { const b = el.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom; });
  $('board').addEventListener('pointerdown', (e) => {
    dragged = false;
    const p = placeAt(e);
    drag = p < 0 || !mine() || !state.steps.some((s) => s.from === mapped(p)) ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, p: mapped(p), el: null };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.el) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
      if (!mine() || !pick(drag.p)) { drag = null; return; }
      drag.el = [...$('stones').children].find((el) => +el.dataset.who === state.who && +el.dataset.p === drag.p && el.dataset.top === '1');
      drag.el.classList.add('held');
      drag.el.style.zIndex = 50;
      dragged = true;
    }
    const b = $('board').getBoundingClientRect();
    const u = b.width / (wide ? LONG : SHORT);
    drag.el.style.transform = `translate(${e.clientX - b.left - u / 2}px, ${e.clientY - b.top - u / 2}px)`;
  });
  const drop = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { el } = drag;
    drag = null;
    if (!el) return;
    el.classList.remove('held');
    setTimeout(() => { dragged = false; }, 60); // a click can follow
    if (!mine() || !picked) return;
    const p = e.type === 'pointerup' ? placeAt(e) : -1;
    const q = p < 0 ? -1 : mapped(p);
    if (ways.has(q)) { plan = []; walk(ways.get(q)); } else { picked = 0; show(); }
  };
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    let way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way) {
      e.preventDefault();
      if (!wide) way = [way[1], -way[0]];
      // Columns along the board: six points, the bar, six points, home.
      const column = cursor === 0 ? 13 : cursor === 25 ? 6 : Math.floor(spot(1, cursor, 0, 1)[0]);
      const below = cursor === 0 || (cursor > 0 && cursor < 13);
      const to = Math.max(0, Math.min(13, column + way[0]));
      const low = way[1] ? way[1] > 0 : below;
      const p = to === 13 ? 0 : to === 6 ? 25 : low ? (to < 6 ? 12 - to : 13 - to) : to < 6 ? 13 + to : 12 + to;
      focusAt(p);
      places[p].focus({ preventScroll: true });
    } else if (e.key === 'Escape') { picked = 0; mark(); } else if (e.key === 'u') undo();
    else if (e.key === 'h') hint();
  });

  $('undo').addEventListener('click', undo);
  $('restart').addEventListener('click', restart);
  $('hint').addEventListener('click', hint);

  function relayout() {
    const box = $('stage').getBoundingClientRect();
    // Lying or upright, with the names above or beside: whatever makes the stones biggest.
    const size = (lying, side) => Math.min((box.width - 16 - (side ? 156 : 0)) / (lying ? LONG : SHORT), (box.height - 14 - (side ? 0 : 62)) / (lying ? SHORT : LONG), 66);
    const [u, lying, beside] = [[true, false], [false, false], [true, true], [false, true]].map(([l, side]) => [size(l, side), l, side]).reduce((a, b) => (b[0] > a[0] * 1.04 ? b : a));
    wide = lying;
    $('stage').classList.toggle('wide', wide);
    $('stage').style.flexDirection = beside ? 'row' : 'column';
    $('who').style.flexDirection = beside ? 'column' : 'row';
    $('stage').style.setProperty('--u', `${Math.floor(u * 2) / 2}px`);
    drawBoard();
    if (state) show();
  }

  const { saved } = shell;
  relayout();
  begin(saved && saved.turns ? saved : fresh(saved ? saved.level : 1));
  shell.applySettings();
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
