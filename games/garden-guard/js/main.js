/* The shelf with plants, planting, and the clock. Drawing is in render.js; menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);

  let garden = null;
  let state = null;
  let chosen = null; // the plant on the shelf that is taken
  let looked = -1; // tile of the plant one looks at
  let hinted = null;
  let helped = 0;
  let fast = false;
  let paused = false;
  let rest = 0; // seconds not yet played
  let drag = false;
  let sounded = {};

  const view = window.createRenderer($('canvas'), frame);
  const shell = window.createShell({
    store: 'garden-guard-v1',
    unit: ['point', 'points'],
    done: 'Safe with',
    higher: true,
    renewed: { mark: 'maze', levels: () => true },
    onLevel: (number) => start(number),
  });

  $('shelf').append(...L.KINDS.map((kind) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.kind = kind;
    const picture = document.createElement('canvas');
    window.createRenderer.icon(picture, kind);
    const cost = document.createElement('b');
    cost.textContent = L.price(kind, 0);
    b.append(picture, cost);
    b.setAttribute('aria-label', `${L.PLANTS[kind].name}, ${L.price(kind, 0)} seeds. ${L.PLANTS[kind].about}`);
    return b;
  }));

  function start(number, saved) {
    garden = L.createLevel(number);
    state = saved && saved.state ? saved.state : L.newGame(garden);
    helped = saved && saved.helped ? saved.helped : 0;
    chosen = null;
    looked = -1;
    hinted = null;
    paused = false;
    rest = 0;
    view.setGarden(garden, state);
    shell.enter(number);
    layout();
    save();
    refresh();
    tell();
  }
  function save() { if (!state.running && !state.over) shell.save({ level: garden.level, state, helped }); }
  function tell(text) {
    const first = garden.level === 1 && !state.wave;
    shell.say(text || (state.over || state.running ? '' : first ? (state.plants.length ? 'The arrows show their way. Make it long!' : 'Take a hedge and draw a wall') : state.wave ? `Round ${state.wave + 1}: ${who(state.wave)}` : `They like your cabbages: ${who(0)}`));
  }
  /** What comes in a round, in words. */
  function who(w) {
    const names = { snail: ['snail', 'snails'], ladybird: ['ladybird', 'ladybirds'], butterfly: ['butterfly', 'butterflies'], stout: ['snail in a helmet', 'snails in helmets'], mole: ['big mole', 'big moles'] };
    const kinds = ['snail', 'ladybird', 'butterfly', 'stout', 'mole'].map((k) => [k, garden.waves[w].filter((v) => v.kind === k).length]).filter(([, n]) => n);
    kinds.sort((a, b) => (b[0] === 'mole') - (a[0] === 'mole') || b[1] - a[1]);
    return kinds.slice(0, 2).map(([k, n]) => `${n} ${names[k][n === 1 ? 0 : 1]}`).join(', ') + (kinds.length > 2 ? '…' : '');
  }
  function refresh() {
    shell.setMoves(L.score(state));
    $('seeds').textContent = Math.floor(state.seeds);
    $('cabbages').textContent = state.cabbages;
    $('round').textContent = `${Math.min(garden.waves.length, state.wave + 1)}/${garden.waves.length}`;
    for (const b of $('shelf').children) {
      const poor = state.seeds < L.price(b.dataset.kind, 0);
      b.classList.toggle('poor', poor);
      b.classList.toggle('chosen', chosen === b.dataset.kind);
      b.classList.toggle('hint', !!hinted && hinted.kind === b.dataset.kind);
      b.setAttribute('aria-pressed', String(chosen === b.dataset.kind));
    }
    $('send').disabled = state.running || state.over;
    $('restart').disabled = !state.plants.length && !state.wave;
    $('hint').disabled = state.over;
    $('fast').setAttribute('aria-pressed', String(fast));
    card();
  }
  /** What one can do with a plant that stands there already. */
  function card() {
    const p = looked >= 0 && state.plants.find((q) => q.c === looked);
    $('card').hidden = !p || state.over;
    if (!p) return;
    const k = L.PLANTS[p.kind];
    const cost = p.size < L.sizes(p.kind) ? L.price(p.kind, p.size + 1) : 0;
    $('card-name').textContent = `${k.name}${p.size ? `, ${['', 'big', 'biggest'][p.size]}` : ''}`;
    $('grow').hidden = p.size >= L.sizes(p.kind);
    $('grow').disabled = state.seeds < cost;
    $('grow').textContent = `Grow  ${cost}`;
    $('dig').textContent = `Dig up  +${L.back(state, p)}`;
    const [x, y, unit] = view.place(looked);
    const area = $('canvas').getBoundingClientRect();
    const box = $('card').getBoundingClientRect();
    const above = y - unit * 0.6 - box.height > 0;
    $('card').style.left = `${Math.max(4, Math.min(area.width - box.width - 4, x - box.width / 2))}px`;
    $('card').style.top = `${above ? y - unit * 0.6 - box.height : y + unit * 0.6}px`;
  }
  function ghost(c = -1) {
    if (looked >= 0) { const p = state.plants.find((q) => q.c === looked); view.setGhost(p ? { kind: p.kind, size: p.size, c: looked, ok: true, only: true } : null); return; }
    if (hinted && hinted.kind) { view.setGhost({ kind: hinted.kind, c: hinted.c, ok: true, fresh: true }); return; }
    view.setGhost(chosen ? { kind: chosen, c, ok: c >= 0 && L.free(garden, state, c, chosen), fresh: true } : null);
  }

  /* ---------- Time ---------- */

  function frame(dt) {
    if (!state || state.over) return false;
    if (!state.running || paused || document.hidden || shell.dialogOpen()) return false;
    rest += dt * (fast ? 2.5 : 1);
    const events = [];
    while (rest >= L.STEP && !state.over) { rest -= L.STEP; L.step(garden, state, events); }
    for (const e of events) happen(e);
    if (events.length) refresh();
    return true;
  }
  /** Not more than one sound of a kind in a short time. */
  function once(name, play, gap = 90) { const now = performance.now(); if (now - (sounded[name] || 0) > gap) { sounded[name] = now; play(); } }
  function happen(e) {
    if (e.type === 'daisy') { view.kick(e.x, e.y); once('daisy', () => Sound.tick(), 160); }
    if (e.type === 'sprinkler') { view.kick(e.x, e.y); view.ring(e.x, e.y, e.reach, 'rgba(120,200,245,.8)'); }
    if (e.type === 'thistle') { view.kick(e.x, e.y); once('thistle', () => Sound.plink(720, 0.1), 160); }
    if (e.type === 'pumpkin') { view.kick(e.x, e.y); once('pumpkin', () => Sound.whoosh(), 200); }
    if (e.type === 'splash') { view.burst(e.x, e.y, ['#f7922e', '#e87a1e', '#ffd034'], 10, 2); view.ring(e.x, e.y, e.r, '#f7922e'); once('splash', () => Sound.drop(), 160); }
    if (e.type === 'home') { view.burst(e.x, e.y, ['#fff', '#ff86bf', '#ffd034', '#8fe06a'], e.kind === 'mole' ? 26 : 9); view.word(e.x, e.y, `+${e.gives}`); once('home', () => Sound.pop(e.kind === 'mole' ? 8 : 2), 70); }
    if (e.type === 'eaten') { view.word(e.x, e.y, `−${e.n}`, '#ff8a8d'); view.burst(e.x, e.y, ['#79c267', '#4f9f4d'], 10); Sound.nope(); shell.buzz(50); shell.announce(`${state.cabbages} cabbages left`); }
    if (e.type === 'lost') { shell.say('The cabbages are gone. Restart to try again'); Sound.drop(); looked = -1; ghost(); }
    if (e.type === 'round' && !state.won) {
      Sound.merge(6);
      for (const p of state.plants) if (p.kind === 'sunflower') { view.word(p.x, p.y, `+${8 * [1, 2, 3.5][p.size]}`); view.burst(p.x, p.y, ['#ffc021', '#fff'], 6); }
      tell(`+${e.gives} seeds. Next: ${who(state.wave)}`);
      save();
    }
    if (e.type === 'won') {
      const mine = state;
      looked = -1;
      ghost();
      Sound.win();
      shell.buzz([20, 40, 60]);
      shell.save({ level: garden.level + 1 });
      for (let i = 0; i < 6; i++) setTimeout(() => { if (state === mine) view.burst(1 + Math.random() * 6, 2 + Math.random() * 8, ['#ff86bf', '#ffd034', '#fff', '#6fb8ff'], 14, 2); }, i * 170);
      const n = state.cabbages;
      setTimeout(() => { if (state === mine) shell.finish(garden.target, { note: helped ? `${helped} ${helped === 1 ? 'hint' : 'hints'}` : '', say: `${n === L.CABBAGES ? 'Not one cabbage is missing!' : `${n} of ${L.CABBAGES} cabbages are left.`} The robot gardener got ${garden.target}.` }); }, 1500);
    }
  }

  /* ---------- Planting ---------- */

  function put(kind, c) {
    if (!L.plant(garden, state, kind, c)) return false;
    Sound.cork();
    shell.buzz(10);
    view.burst((c % L.COLS) + 0.5, Math.floor(c / L.COLS) + 0.8, ['#a9774c', '#8a5a33'], 7, 1);
    shell.announce(`${L.PLANTS[kind].name} planted. ${Math.floor(state.seeds)} seeds left.`);
    if (state.seeds < L.price(kind, 0)) chosen = null;
    return true;
  }
  function changed() { save(); refresh(); tell(); view.wake(); }
  function refuse(c) { Sound.nope(); tell({ closed: 'That would close the way. Leave them a gap', gate: 'Not in front of the gate', visitor: 'Somebody is just walking there', taken: 'There is no room' }[L.trouble(garden, state, c, chosen || 'hedge')]); }
  function tap(c) {
    hinted = null;
    if (c < 0) { looked = -1; ghost(); refresh(); return; }
    const p = state.plants.find((q) => q.c === c);
    if (p && !(chosen && L.free(garden, state, c, chosen))) { looked = looked === c ? -1 : c; chosen = null; Sound.tick(); ghost(); refresh(); return; }
    if (looked >= 0) { looked = -1; ghost(); refresh(); if (!chosen) return; }
    if (!chosen) {
      if (L.free(garden, state, c)) { $('shelf').classList.remove('look'); $('shelf').getBoundingClientRect(); $('shelf').classList.add('look'); shell.say('First take a plant from the shelf'); }
      return;
    }
    if (!L.free(garden, state, c, chosen)) { refuse(c); return; }
    if (state.seeds < L.price(chosen, 0)) { Sound.nope(); shell.say('Not enough seeds'); return; }
    put(chosen, c);
    ghost();
    changed();
  }
  function choose(kind) {
    hinted = null;
    looked = -1;
    if (state.seeds < L.price(kind, 0)) { chosen = null; Sound.nope(); shell.say(`${L.PLANTS[kind].name}: ${L.PLANTS[kind].about.toLowerCase()}. ${L.price(kind, 0)} seeds`); ghost(); refresh(); return; }
    chosen = chosen === kind ? null : kind;
    Sound.pick();
    if (chosen) shell.say(`${L.PLANTS[kind].name}: ${L.PLANTS[kind].about.toLowerCase()}`); else tell();
    ghost();
    refresh();
  }

  /* ---------- Input: tap a plant and a place, or drag it there ---------- */

  const tileOf = (e) => { const r = $('canvas').getBoundingClientRect(); return view.tileAt(e.clientX - r.left, e.clientY - r.top); };
  $('shelf').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || !e.isPrimary || state.over) return;
    drag = { kind: b.dataset.kind, x: e.clientX, y: e.clientY, on: false };
  });
  $('shelf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !state.over && !(drag && drag.on)) choose(b.dataset.kind); drag = null; });
  window.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return;
    if (drag && !drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 12) { if (state.seeds < L.price(drag.kind, 0)) { drag = null; return; } drag.on = true; chosen = drag.kind; looked = -1; hinted = null; refresh(); }
    if (chosen && (drag || e.target === $('canvas'))) ghost(tileOf(e));
  });
  window.addEventListener('pointerup', (e) => {
    if (!drag || !drag.on) return;
    const c = tileOf(e);
    if (c >= 0 && L.free(garden, state, c, drag.kind)) { put(drag.kind, c); changed(); } else if (c >= 0) refuse(c);
    chosen = null;
    ghost();
    refresh();
    setTimeout(() => { drag = null; }, 0);
  });
  window.addEventListener('pointercancel', () => { drag = null; });
  // With a hedge in hand one draws whole walls.
  let wall = null; // { last, some }
  $('canvas').addEventListener('pointerdown', (e) => { if (e.isPrimary && chosen === 'hedge' && !state.over) wall = { last: tileOf(e), first: true, some: false }; });
  window.addEventListener('pointermove', (e) => {
    if (!wall || !e.isPrimary || chosen !== 'hedge') return;
    const c = tileOf(e);
    if (c === wall.last || c < 0) return;
    for (const k of wall.first ? [wall.last, c] : [c]) if (chosen && L.free(garden, state, k, 'hedge') && put('hedge', k)) wall.some = true;
    wall.first = false;
    wall.last = c;
    ghost(c);
    refresh();
  });
  window.addEventListener('pointerup', () => { if (wall && wall.some) changed(); if (wall && !wall.some) wall = null; });
  window.addEventListener('pointercancel', () => { if (wall && wall.some) changed(); wall = null; });
  $('canvas').addEventListener('click', (e) => { const drawn = wall && wall.some; wall = null; if (drawn) { ghost(); return; } if (!state.over) tap(tileOf(e)); });
  $('grow').addEventListener('click', () => { if (L.grow(state, looked)) { Sound.merge(5); const c = looked; view.burst((c % L.COLS) + 0.5, Math.floor(c / L.COLS) + 0.5, ['#8fe06a', '#ffd034', '#fff'], 12); ghost(); changed(); } });
  $('dig').addEventListener('click', () => { if (L.dig(state, looked)) { Sound.drop(); looked = -1; ghost(); changed(); } });

  function send() {
    if (!L.send(garden, state)) return;
    hinted = null;
    Sound.toot();
    paused = false;
    ghost();
    refresh();
    shell.say('');
    view.wake();
  }
  function hint() {
    if (state.over) return;
    if (hinted) {
      const h = hinted;
      hinted = null;
      helped++;
      if (h.send) { send(); return; }
      if (h.kind) put(h.kind, h.c); else { L.grow(state, h.grow); Sound.merge(5); }
      looked = -1;
      ghost();
      changed();
      return;
    }
    const act = L.advise(garden, state);
    chosen = null;
    looked = -1;
    if (!act) { if (state.running) shell.say('Nothing to do now, save your seeds'); else { hinted = { send: true }; shell.say('Good like this. Press Hint again to start'); } refresh(); ghost(); return; }
    hinted = act;
    if (act.grow !== undefined) { looked = act.grow; ghost(); shell.say('Let this one grow? Press Hint again'); } else { ghost(); shell.say(`${L.PLANTS[act.kind].name} here? Press Hint again`); }
    refresh();
  }
  function restart() { Sound.drop(); start(garden.level, { level: garden.level }); }

  $('send').addEventListener('click', send);
  $('hint').addEventListener('click', hint);
  $('restart').addEventListener('click', restart);
  $('fast').addEventListener('click', () => { fast = !fast; Sound.tick(); refresh(); });
  let cursor = -1;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen()) return;
    const key = e.key.toLowerCase();
    const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
    if (way) {
      e.preventDefault();
      if (cursor < 0) cursor = L.COLS * 5 + 4;
      const [x, y] = [(cursor % L.COLS) + way[0], Math.floor(cursor / L.COLS) + way[1]];
      if (x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS) return;
      cursor = y * L.COLS + x;
      looked = -1;
      if (chosen) ghost(cursor); else view.setGhost({ kind: 'daisy', c: cursor, ok: L.free(garden, state, cursor, 'daisy'), only: true });
      const p = state.plants.find((q) => q.c === cursor);
      shell.announce(`${'abcdefgh'[x]}${y + 1}: ${p ? L.PLANTS[p.kind].name : ['lawn', '', 'no room'][garden.cells[cursor]]}`);
    } else if (key >= '1' && key <= '6') choose(L.KINDS[key - 1]); else if ((key === 'enter' || key === ' ') && cursor >= 0 && document.activeElement === document.body) { e.preventDefault(); tap(cursor); } else if (key === 'n') send(); else if (key === 'h') hint(); else if (key === 'f') $('fast').click(); else if (key === 'escape') { chosen = null; looked = -1; ghost(); refresh(); }
  });
  document.addEventListener('visibilitychange', () => view.wake());
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => view.wake());

  function layout() { view.layout($('field').getBoundingClientRect()); card(); }
  new ResizeObserver(layout).observe($('field'));
  const { saved } = shell;
  shell.applySettings();
  start(saved ? saved.level : 1, saved);
  window.Game = { state: () => state, garden: () => garden, load: (n, s) => { start(n, { state: s }); }, run: () => { state.running = true; view.wake(); } };
})();
