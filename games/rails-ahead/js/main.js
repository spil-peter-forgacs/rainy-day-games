/* Laying track against the clock. Pictures are in render.js; menus and scores live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const D = window.Draw;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const WHO = ['duckling', 'mouse', 'frog', 'cat'];

  let level = null;
  let s = null;
  let slot = 0;
  let helped = 0;
  let hinted = null;
  let cursor = null;
  let drag = null;
  let leaving = 0; // how far the train has gone into the last tunnel
  let last = 0;
  let count = 0;
  let puff = 0;
  let warned = false;

  const shell = window.createShell({
    store: 'rails-ahead-v1',
    unit: ['piece', 'pieces'],
    done: 'Home with',
    onLevel: (number) => start(number),
  });

  function start(number) {
    level = L.createLevel(number);
    s = L.begin(level);
    slot = 0; helped = 0; hinted = cursor = drag = null; leaving = 0; warned = false;
    const m = 44;
    $('board').setAttribute('viewBox', `${-m} ${-m} ${level.w * 100 + 2 * m} ${level.h * 100 + 2 * m}`);
    $('board').innerHTML = D.board(level);
    shell.enter(number);
    shell.save({ level: number });
    show();
    train();
    tell();
  }
  function tell(text) {
    if (text) { shell.say(text); return; }
    if (!s.going) { shell.say({ 1: 'Choose a piece, then tap where it goes', 2: 'The track has to pass by the duckling', 6: 'The old track can be of use', 9: 'What goes into one molehill comes out of the other' }[level.level] || 'The train waits for your first piece'); return; }
    if (s.time <= 0) { shell.say(`The train comes in ${Math.ceil(-s.time)}`); return; }
    shell.say(level.stops.length ? `${s.got.length} of ${level.stops.length} on board` : 'The train is coming!');
  }

  /* ---------- What is to be seen ---------- */

  function show(fresh = -1) {
    $('track').innerHTML = D.track(level, s, fresh);
    $('hand').innerHTML = s.hand.map((p, i) => `<button type="button" data-slot="${i}" class="${i === slot ? 'chosen' : ''}${hinted && hinted.slot === i ? ' hinted' : ''}" aria-pressed="${i === slot}" aria-label="${D.NAME[p]}">${D.icon(p)}</button>`).join('');
    $('soon').innerHTML = [0, 1].map((i) => D.icon(L.piece(level, L.HAND + s.used + i))).join('');
    $('away').classList.toggle('hinted', !!hinted && hinted.at === undefined);
    place('mark', hinted && hinted.at !== undefined ? hinted.at : null);
    place('cursor', cursor);
    shell.setMoves(s.used);
    const ready = !s.over && s.going && L.ready(level, s);
    $('fast').disabled = !!s.over || !s.going;
    $('fast').classList.toggle('ready', ready && !s.fast);
    $('fast').setAttribute('aria-pressed', String(s.fast));
    $('restart').disabled = !s.going;
    $('hint').disabled = !!s.over;
    $('away').disabled = !!s.over;
  }
  function place(id, at) {
    const el = $(id);
    el.setAttribute('visibility', at === null ? 'hidden' : 'visible');
    if (at !== null) { el.setAttribute('x', (at % level.w) * 100 + 4); el.setAttribute('y', Math.floor(at / level.w) * 100 + 4); }
  }
  function ghost(at) {
    const fine = at !== null && at >= 0 && !L.fixed(level, s, at) && !s.over;
    $('ghost').innerHTML = fine ? `<g transform="translate(${(at % level.w) * 100} ${Math.floor(at / level.w) * 100})">${D.PIECE[s.hand[slot]]}</g>` : '';
  }
  function train() {
    const t = Math.max(0, s.time) / level.pace + leaving;
    for (const car of $('train').children) {
      const i = +car.dataset.car;
      const p = D.along(level, s.way, t - 0.42 - i * 0.86 - (s.time <= 0 ? 0.3 : 0));
      car.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.a.toFixed(1)}) scale(.92)`);
      // Before the start, and in the tunnel at the end, there is nothing to be seen of it.
      const [x, y] = [p.x / 100, p.y / 100];
      car.setAttribute('visibility', x < -0.55 || y < -0.55 || x > level.w + 0.55 || y > level.h + 0.55 ? 'hidden' : 'visible');
    }
  }
  function smoke() {
    if (calm.matches) return;
    const p = D.along(level, s.way, s.time / level.pace - 0.2);
    $('smoke').insertAdjacentHTML('beforeend', `<circle cx="${p.x.toFixed(0)}" cy="${p.y.toFixed(0)}" r="10" fill="#fff" opacity=".75"><animate attributeName="r" to="30" dur="1s" fill="freeze"/><animate attributeName="opacity" to="0" dur="1s" fill="freeze"/></circle>`);
    const el = $('smoke').lastElementChild;
    for (const a of el.children) a.beginElement();
    setTimeout(() => el.remove(), 1000);
  }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Time ---------- */

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!s || !s.going || document.hidden || shell.dialogOpen()) return;
    if (s.over === 'won') { if (leaving < 3.2) { leaving += dt / 0.5; train(); } return; }
    if (s.over) return;
    const before = s.way.length;
    for (const e of L.pass(level, s, dt)) happen(e);
    if (s.time <= 0) { const n = Math.ceil(-s.time); if (n !== count) { count = n; if (n && n <= 3) Sound.tick(); tell(); } } else {
      train();
      puff += dt * (s.fast ? 3 : 1);
      if (puff > 0.9 && !s.over) { puff = 0; smoke(); }
      if (s.way.length !== before && !s.over) { Sound.tick(); if (hinted && hinted.at !== undefined && L.fixed(level, s, hinted.at)) { hinted = null; show(); } warn(); }
    }
  }
  /** One cell before the end of the track a whistle tells that it is high time. */
  function warn() {
    const here = s.way[s.way.length - 1];
    const next = here.out < 0 || s.over || ready() ? null : L.ahead(level, here.at, here.out);
    const gap = next && L.through(s.laid[next.at], next.d) < 0;
    if (gap && !warned) { Sound.toot(); tell('Quick, the next piece!'); }
    warned = gap;
  }
  const ready = () => L.ready(level, s);
  function happen(e) {
    if (e.type === 'start') { Sound.whistle(); tell(); warn(); }
    if (e.type === 'stop') {
      const el = document.querySelector(`[data-stop="${e.stop}"]`);
      el.remove();
      const n = s.got.length - 1;
      const seats = document.querySelector(`[data-car="${1 + (n % 2)}"] .seats`);
      seats.insertAdjacentHTML('beforeend', `<g transform="translate(0 ${level.stops.length > 2 ? (n < 2 ? -15 : 16) : 0}) scale(.55)">${D.FACES[e.stop % 4]}</g>`);
      Sound.plink(620 + n * 110, 0.25);
      shell.buzz(15);
      tell();
    }
    if (e.type === 'lost') {
      s.fast = false;
      Sound.nope(); Sound.toot(); shell.buzz(60);
      const n = level.stops.length - s.got.length;
      const text = e.why === 'left' ? `Home too early: ${n === 1 ? `the ${WHO[[0, 1, 2, 3].find((i) => i < level.stops.length && !s.got.includes(i))]} is` : `${n} are`} still waiting` : e.why === 'closed' ? 'Stop! The track does not fit there' : e.why === 'wall' ? 'Stop! There is no way on' : 'Stop! There is no track yet';
      tell(text);
      shell.announce(text);
      hinted = null;
      if (e.at !== undefined) hinted = { slot: -1, at: e.at };
      show();
    }
    if (e.type === 'won') {
      const mine = s;
      Sound.win();
      shell.buzz([20, 40, 60]);
      show();
      setTimeout(() => {
        if (s !== mine) return;
        shell.save({ level: level.level + 1 });
        shell.finish(level.target, { note: helped ? `${helped} ${helped === 1 ? 'hint' : 'hints'}` : '', say: s.used < level.target ? `The stationmaster took ${level.target}. You are better!` : s.used === level.target ? 'As few as the stationmaster.' : `The stationmaster did it with ${level.target}.` });
      }, 1700);
    }
  }

  /* ---------- Laying ---------- */

  function lay(at) {
    if (s.over) { start(level.level); return; }
    const piece = s.hand[slot];
    if (!L.lay(level, s, slot, at)) { Sound.nope(); return; }
    Sound.cork();
    shell.buzz(8);
    hinted = null;
    show(at);
    tell();
    shell.announce(`Laid a ${D.NAME[piece]}. Next: ${D.NAME[s.hand[slot]]}.`);
    if (ready()) tell('The track is ready. Full steam?');
  }
  function away() {
    if (s.over) return;
    L.drop(level, s, slot);
    Sound.drop();
    hinted = null;
    show();
    tell();
  }
  function choose(i) {
    if (i !== slot) Sound.pick();
    slot = i;
    // Not made anew here: the finger that drags a piece still holds its button.
    for (const b of $('hand').children) { b.classList.toggle('chosen', +b.dataset.slot === i); b.setAttribute('aria-pressed', String(+b.dataset.slot === i)); }
  }
  function cellAt(e) {
    const m = $('board').getScreenCTM();
    if (!m) return -1;
    const x = Math.floor((e.clientX - m.e) / m.a / 100);
    const y = Math.floor((e.clientY - m.f) / m.d / 100);
    return x < 0 || y < 0 || x >= level.w || y >= level.h ? -1 : y * level.w + x;
  }
  $('board').addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button) return;
    e.preventDefault();
    cursor = null;
    if (s.over) { if (s.over === 'lost') start(level.level); return; }
    drag = { on: true };
    ghost(cellAt(e));
    try { $('board').setPointerCapture(e.pointerId); } catch (err) { /* the finger is gone already */ }
  });
  $('hand').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!b || !e.isPrimary || e.button || s.over) return;
    choose(+b.dataset.slot);
    drag = { on: false };
  });
  window.addEventListener('pointermove', (e) => { if (drag) ghost(cellAt(e)); });
  window.addEventListener('pointerup', (e) => {
    if (!drag) return;
    drag = null;
    ghost(null);
    const at = cellAt(e);
    if (at >= 0) lay(at);
  });
  window.addEventListener('pointercancel', () => { drag = null; if (s) ghost(null); });
  $('hand').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !e.detail) choose(+b.dataset.slot); });
  $('away').addEventListener('click', away);
  $('restart').addEventListener('click', () => { Sound.drop(); start(level.level); });
  $('fast').addEventListener('click', () => { s.fast = !s.fast; if (s.fast) Sound.whistle(); show(); });
  $('hint').addEventListener('click', () => {
    const move = L.advise(level, s);
    if (!move) { tell(ready() ? 'The track is ready. Full steam!' : 'I see no way any more. Start again'); return; }
    helped++;
    hinted = move;
    slot = move.slot;
    Sound.pick();
    show();
    tell(move.at === undefined ? 'None of them fits. Put this one away' : 'This one goes there');
  });
  $('board').addEventListener('keydown', (e) => {
    const d = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key);
    if (d >= 0) {
      e.preventDefault();
      if (cursor === null) cursor = level.start.at;
      else { const [x, y] = [cursor % level.w + L.DIRS[d][0], Math.floor(cursor / level.w) + L.DIRS[d][1]]; if (x >= 0 && y >= 0 && x < level.w && y < level.h) cursor = y * level.w + x; }
      show();
      shell.announce(`Row ${Math.floor(cursor / level.w) + 1}, column ${cursor % level.w + 1}: ${level.rocks.includes(cursor) ? 'blocked' : level.holes.includes(cursor) ? 'molehill' : `${level.stops.includes(cursor) ? `${WHO[level.stops.indexOf(cursor)]}, ` : ''}${s.laid[cursor] ? D.NAME[s.laid[cursor]] : 'free'}`}`);
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor !== null) { e.preventDefault(); lay(cursor); } else if ('123'.includes(e.key)) choose(+e.key - 1);
    else if (e.key === '0') away();
  });

  window.Rails = { state: () => s, level: () => level, lay, choose, away, warp(t) { for (const e of L.pass(level, s, t)) happen(e); train(); } };
  start((shell.saved && shell.saved.level) || 1);
  requestAnimationFrame((now) => { last = now; frame(now); });
})();
