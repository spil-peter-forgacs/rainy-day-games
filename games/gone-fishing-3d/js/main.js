/* Casting, reeling, the game loop and the fish book. The lake is drawn in render.js; menus and scores live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const view = window.createView($('canvas'), $('stage'));
  if (!view) $('stage').innerHTML = '<p id="sorry">This game needs WebGL 2, which this browser does not have. Gone Fishing, the flat one, works everywhere.</p>';

  let level = null;
  let state = null;
  let look = 0;
  let aim = null; // { angle, power, hint, bad }
  let hints = 0;
  let fresh = []; // new in the book on this trip
  let sure = 0; // until when a second tap takes the line back
  let [clock, last, frame, spare] = [0, 0, 0, 0];

  const shell = window.createShell({
    store: 'gone-fishing-3d-v1',
    unit: ['cast', 'casts'],
    done: 'Home with',
    onLevel: (number) => start(number),
  });
  if (!view) return;
  const pictures = window.Fish.pictures(L.FISH.map((f) => f.id));
  const book = (shell.saved && shell.saved.book) || {}; // fish -> [how many, longest in cm]

  function start(number, saved) {
    level = L.createLevel(number);
    state = L.newGame(level);
    hints = 0;
    fresh = [];
    if (saved) { Object.assign(state, { got: saved.got, casts: saved.casts }); hints = saved.hints || 0; fresh = saved.fresh || []; saved.gone.forEach((i) => { if (state.fish[i]) state.fish[i].gone = 1; }); }
    aim = null;
    look = (L.advise(level, state) || { angle: 0 }).angle; // some wanted fish are in sight
    spare = 0;
    state.bait = L.kindOf(level.wanted[0].id).bait;
    view.setLevel(level);
    view.resize();
    shell.enter(number);
    shell.say(state.casts ? '' : number === 1 ? 'Pull down, then let go to cast' : { rain: 'It rains: some fish love that', evening: 'A quiet evening at the lake', night: 'Some fish come only at night', day: 'Look for the fish, then cast beside them' }[level.weather]);
    refresh();
    showGoal(!state.casts);
  }

  /** Shows the fish to bring home, each one drawn, until the player begins. */
  function showGoal(on) {
    $('goal').hidden = !on;
    if (on) $('goal').firstElementChild.replaceChildren(...L.missing(level, state).flatMap(({ id, n }) => Array.from({ length: n }, () => { const img = new Image(); img.src = pictures[id] || ''; img.alt = ''; return img; })));
  }

  function refresh() {
    shell.setMoves(state.casts);
    $('restart').disabled = !state.casts;
    $('hint').disabled = state.over;
    $('stage').dataset.phase = view.showing ? 'show' : state.phase;
    $('wanted').replaceChildren(...L.missing(level, state).map(({ id, n }) => {
      const all = level.wanted.find((e) => e.id === id).n;
      const li = document.createElement('li');
      const img = new Image();
      const b = document.createElement('b');
      img.src = pictures[id] || '';
      img.alt = L.kindOf(id).name;
      b.textContent = n ? `${all - n}/${all}` : '✓';
      li.classList.toggle('done', !n);
      li.append(img, b);
      return li;
    }));
    for (const button of $('baits').children) button.setAttribute('aria-pressed', button.dataset.bait === state.bait);
    if (state.phase === 'ready' && !state.over) shell.save({ level: level.number, got: state.got, casts: state.casts, hints, fresh, gone: state.fish.flatMap((f, i) => (f.gone ? [i] : [])), book });
    wake();
  }

  for (const { id, name } of L.BAITS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.bait = id;
    button.innerHTML = `${{
      worm: '<svg viewBox="0 0 40 30"><path d="M5 21q5-13 10-3t10-2 10-8" fill="none" stroke="#e58a8a" stroke-width="6" stroke-linecap="round"/><circle cx="35" cy="7" r="1.400" fill="#12323b"/></svg>',
      corn: '<svg viewBox="0 0 40 30"><g fill="#ffc021" stroke="#c98a10" stroke-width="1.500"><ellipse cx="13" cy="18" rx="7" ry="8"/><ellipse cx="27" cy="19" rx="7" ry="8"/><ellipse cx="20" cy="11" rx="7" ry="8"/></g></svg>',
      fly: '<svg viewBox="0 0 40 30"><ellipse cx="14" cy="9" rx="9" ry="5" fill="#bfe6f7" stroke="#5c89b0" transform="rotate(28 14 9)"/><ellipse cx="26" cy="9" rx="9" ry="5" fill="#bfe6f7" stroke="#5c89b0" transform="rotate(-28 26 9)"/><ellipse cx="20" cy="18" rx="5" ry="9" fill="#5a4a7a"/><circle cx="20" cy="8" r="3.500" fill="#e2504a"/></svg>',
    }[id]}${name}`;
    button.addEventListener('click', () => { state.bait = id; aim = null; Sound.pick(); shell.say(`${name}: ${L.FISH.filter((f) => f.bait === id && (book[f.id] || level.wanted.some((e) => e.id === f.id))).map((f) => f.name.toLowerCase()).join(', ') || 'who likes this?'}`); refresh(); });
    $('baits').append(button);
  }

  const baitOf = (id) => L.BAITS.find((b) => b.id === id).many;
  let calls = 0;
  /** A few big words over the water. */
  function call(text, kind = '') {
    const id = ++calls;
    $('call').textContent = text;
    $('call').className = kind;
    $('call').hidden = false;
    if (kind !== 'now') setTimeout(() => { if (id === calls) $('call').hidden = true; }, 1500);
  }
  function quiet() { calls++; $('call').hidden = true; }

  function throwLine() {
    const { angle, power } = aim;
    aim = null;
    L.cast(state, angle, power);
    showGoal(false);
    Sound.whoosh();
    shell.buzz(14);
    shell.say('');
    quiet();
    refresh();
  }

  function happen(e) {
    const at = [state.float.x, state.float.z];
    if (e.type === 'plop') { Sound.plink(420, 0.09); view.splash(...at, 5); shell.say('Wait until the float goes under'); }
    if (e.type === 'tangled') { Sound.nope(); view.ripple(...at); call('Caught in the plants'); shell.announce('The line caught in the plants.'); refresh(); }
    if (e.type === 'seen') shell.say('Somebody is coming…');
    if (e.type === 'nibble') { state.dip = 1; Sound.tick(); shell.buzz(8); view.ripple(...at, 0.8, 0.7); }
    if (e.type === 'bite') { Sound.pop(2); shell.buzz([60, 40, 60]); view.splash(...at, 6); call('Now!', 'now'); shell.say('Tap!'); shell.announce('A bite! Press now.'); }
    if (e.type === 'missed') { call('Too late'); shell.say('It got away. Wait for the next one'); shell.announce('Too late.'); }
    if (e.type === 'early') { Sound.nope(); call('Too early'); shell.say('Wait until the float goes right under'); shell.announce('Too early.'); refresh(); }
    if (e.type === 'back') { Sound.whoosh(); shell.say(''); refresh(); }
    if (e.type === 'hooked') { Sound.merge(4); shell.buzz(40); view.splash(...at, 12); call('Got it!'); shell.say('Hold to reel in, let go when it pulls'); refresh(); }
    if (e.type === 'run') { call('It pulls: let go!', 'warn'); shell.buzz([30, 30, 30]); view.splash(...at, 8); Sound.whoosh(); if (e.jump) view.jump(); shell.announce('It pulls: let go.'); }
    if (e.type === 'calm') { quiet(); shell.say('Now reel in'); shell.announce('Now reel in.'); }
    if (e.type === 'snap') { quiet(); call('The line broke'); Sound.nope(); shell.buzz([80, 40, 20]); shell.say(`The ${L.kindOf(e.id).name.toLowerCase()} was too strong. Let go while it pulls`); shell.announce('The line broke.'); refresh(); }
    if (e.type === 'landed') {
      const kind = L.kindOf(e.id);
      const old = book[e.id];
      book[e.id] = [(old ? old[0] : 0) + 1, Math.max(e.cm, old ? old[1] : 0)];
      if (!old) fresh.push(kind.name);
      quiet();
      Sound.pour(0.5, 0.2, 0.8);
      setTimeout(() => Sound.merge(6), 200);
      shell.buzz([20, 40, 60]);
      view.splash(state.float.x, state.float.z, 16);
      view.hold({ id: e.id, cm: e.cm });
      $('card').replaceChildren(Object.assign(document.createElement('strong'), { textContent: kind.name }), Object.assign(document.createElement('span'), { textContent: `${e.cm} cm${!old ? ', new in your book!' : e.cm > old[1] ? ', your longest one!' : e.need ? '' : ', back into the lake'}` }));
      shell.say('');
      shell.announce(`${kind.name}, ${e.cm} centimetres. ${L.missing(level, state).filter((m) => m.n).map((m) => `${m.n} ${L.kindOf(m.id).name}`).join(', ') || 'Nothing'} to go.`);
      refresh();
      const mine = state;
      setTimeout(() => { if (state === mine && view.showing) put(); }, e.over ? 2600 : 3600);
      if (e.over) shell.save({ level: level.number + 1, book, got: {}, casts: 0, gone: [] });
    }
  }
  /** Puts the fish in the bucket; the trip ends when that was the last one. */
  function put() {
    view.hold(null);
    refresh();
    if (!state.over) { shell.say(''); return; }
    Sound.win();
    const total = level.wanted.reduce((sum, e) => sum + e.n, 0);
    shell.finish(total, { note: hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : '', say: fresh.length ? `New in your book: ${fresh.join(', ')}!` : state.casts <= total ? 'A fish with every cast!' : 'All fish are in the bucket.' });
  }

  /** The first press shows where to cast, the second one does it; later it says what to do. */
  function hint() {
    if (state.over) return;
    showGoal(false);
    if (view.showing) { put(); return; }
    if (state.phase !== 'ready') { shell.say({ fly: 'Wait until the float goes under', wait: 'Wait until the float goes right under', bite: 'Tap now!', fight: 'Hold while it is calm, let go while it pulls' }[state.phase]); return; }
    const tip = L.advise(level, state);
    if (!tip) { shell.say('The fish are frightened. Wait a little'); return; }
    if (aim && aim.hint) { hints++; Object.assign(aim, tip); state.bait = tip.bait; throwLine(); return; }
    state.bait = tip.bait;
    look = tip.angle;
    aim = { angle: tip.angle, power: tip.power, hint: true };
    refresh();
    const { name } = L.kindOf(tip.id);
    const bait = baitOf(tip.bait);
    shell.say(`${name} like ${bait}. Hint again casts`);
    shell.announce(`Hint: ${name} like ${bait}. Press Hint again to cast beside one.`);
  }

  /* ---------- Loop ---------- */

  const resting = () => document.hidden || shell.dialogOpen() || $('book').open;
  function wake() { if (!frame && level) { last = 0; frame = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016;
    last = now;
    frame = 0;
    const stop = resting();
    if (!stop) {
      clock += dt;
      if (state.dip) state.dip = Math.max(0, state.dip - dt * 3);
      if (keys.turn) { look = clampLook(look + keys.turn * dt * 0.9); if (aim) setAim(look, aim.power); }
      if (!state.over && !view.showing) {
        const events = [];
        for (spare += dt; spare >= L.STEP; spare -= L.STEP) L.step(level, state, events);
        if (aim && aim.hint && !(Math.floor(clock * 2) === Math.floor((clock - dt) * 2))) { const tip = L.advise(level, state); if (tip && tip.bait === state.bait) Object.assign(aim, { angle: tip.angle, power: tip.power }); }
        events.forEach(happen);
      }
      const fight = state.phase === 'fight';
      $('tension').hidden = !fight;
      if (fight) {
        $('tension').style.setProperty('--t', Math.min(1, state.tension));
        $('tension').classList.toggle('high', state.tension > 0.7);
        const d = `${Math.round(Math.hypot(state.float.x, state.float.z))} m`;
        if ($('far').textContent !== d) { $('far').textContent = d; if (state.hold) Sound.tick(); }
      }
    }
    view.draw(state, { aim, look, clock, dt });
    if (!stop) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- Input ---------- */

  const clampLook = (a) => Math.max(-L.SIDE, Math.min(L.SIDE, a));
  const blocked = ([x, z]) => level.lilies.concat(level.reeds).some(([p, q, r]) => Math.hypot(p - x, q - z) < r * 0.85);
  function setAim(angle, power) { look = clampLook(angle); aim = { angle: look, power, bad: blocked(L.landing(look, power)) }; }
  function press() {
    if (view.showing) { if (view.shown > 0.6) put(); return true; }
    if (state.phase === 'bite' || state.phase === 'wait') {
      if (state.phase === 'wait' && state.hook < 0 && clock > sure) { sure = clock + 2.5; shell.say('Nobody yet. Tap again to take the line back'); return true; }
      const events = [];
      L.strike(state, events);
      events.forEach(happen);
      sure = 0;
      return true;
    }
    return state.phase === 'fly';
  }

  let pull = null; // { id, x, y, look, way }
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over && !view.showing || e.target.closest('button, a')) return;
    e.preventDefault();
    const done = press();
    if (state.phase === 'fight') { state.hold = true; pull = { id: e.pointerId, way: 'reel' }; return; }
    if (done) return;
    showGoal(false);
    pull = { id: e.pointerId, x: e.clientX, y: e.clientY, look, way: '' };
  });
  window.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.id || pull.way === 'reel' || state.phase !== 'ready') return;
    const [dx, dy] = [e.clientX - pull.x, e.clientY - pull.y];
    if (!pull.way) {
      if (Math.hypot(dx, dy) < 8) return;
      pull.way = Math.abs(dx) > Math.abs(dy) * 1.2 || dy < 0 ? 'turn' : 'cast';
      aim = null;
    }
    if (pull.way === 'turn') {
      look = clampLook(pull.look - dx * 0.005);
      if (dy > 40 && Math.abs(dy) > Math.abs(dx)) Object.assign(pull, { way: 'cast', x: e.clientX, y: e.clientY, look });
      return;
    }
    const far = (dy - 12) / Math.min(290, $('stage').clientHeight * 0.42);
    if (far <= 0) { aim = null; return; }
    const power = Math.min(1, far);
    if (!aim || Math.floor(aim.power * 10) !== Math.floor(power * 10)) Sound.tick();
    setAim(pull.look - dx * 0.0025, power);
  });
  const release = (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const { way } = pull;
    pull = null;
    state.hold = false;
    if (way === 'cast' && aim && !aim.hint && state.phase === 'ready') { if (e.type === 'pointerup') throwLine(); else aim = null; }
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // Left and right turn, up and down set how far, space casts, strikes and reels; 1, 2 and 3 change the bait.
  const keys = { turn: 0 };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || $('book').open || (state.over && !view.showing)) return;
    if (e.key === 'h') { hint(); return; }
    if (e.key === 'b') { openBook(); return; }
    if (['1', '2', '3'].includes(e.key) && state.phase === 'ready') { $('baits').children[e.key - 1].click(); return; }
    if (e.key === 'Escape') { aim = null; return; }
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.target.closest('button, a')) return;
      e.preventDefault();
      if (e.repeat) return;
      const done = press();
      if (state.phase === 'fight') state.hold = true;
      else if (!done && state.phase === 'ready') { if (aim) { hints += aim.hint ? 1 : 0; throwLine(); } else setAim(look, 0.4); }
      return;
    }
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const more = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (turn) { e.preventDefault(); keys.turn = turn; }
    if (more && state.phase === 'ready') { e.preventDefault(); setAim(look, Math.max(0, Math.min(1, (aim ? aim.power : 0.4) + more * 0.04))); shell.announce(`${Math.round(Math.hypot(...L.landing(0, aim.power)))} metres`); }
  });
  document.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) keys.turn = 0; if (e.key === ' ' || e.key === 'Enter') state.hold = false; });

  /* ---------- The fish book ---------- */

  const HOME = { lilies: 'near lilies', reeds: 'near reeds', open: 'in open water' };
  function openBook() {
    state.hold = false;
    const have = L.FISH.filter((f) => book[f.id]).length;
    $('book-count').textContent = have === L.FISH.length ? 'All of them! The book is full.' : `${have} of ${L.FISH.length} found so far`;
    $('shelf').replaceChildren(...L.FISH.map((f) => {
      const li = document.createElement('li');
      const img = new Image();
      const name = document.createElement('strong');
      const small = document.createElement('small');
      const mine = book[f.id];
      img.src = pictures[f.id] || '';
      img.alt = '';
      name.textContent = mine ? f.name : '?';
      small.textContent = mine ? `${mine[1]} cm, caught ${mine[0]}. Likes ${baitOf(f.bait)}, lives ${HOME[f.home]}` : f.rare ? 'A rare guest' : f.when ? { rain: 'Only in the rain', evening: 'Only in the evening', night: 'Only at night' }[f.when] : f.from > shell.progress.unlocked ? `From level ${f.from}` : `Likes ${baitOf(f.bait)}`;
      li.classList.toggle('unknown', !mine);
      li.append(img, name, small);
      return li;
    }));
    $('book').showModal();
  }
  $('open-book').addEventListener('click', openBook);
  $('book').addEventListener('click', (e) => { if (e.target === $('book') || e.target.closest('.close')) $('book').close(); });

  $('restart').addEventListener('click', () => { Sound.drop(); quiet(); start(level.number); });
  $('hint').addEventListener('click', hint);
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); else state.hold = false; });

  const { saved } = shell;
  start(saved ? saved.level : shell.progress.unlocked, saved && saved.gone ? saved : null);
  shell.applySettings();
  const relayout = () => { view.resize(); wake(); };
  new ResizeObserver(relayout).observe($('stage'));
  window.addEventListener('resize', relayout);
})();
